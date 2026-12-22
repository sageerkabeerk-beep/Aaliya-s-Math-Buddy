import { useEffect, useRef, useState } from 'react';
import {
  Archive,
  Award,
  BookOpenCheck,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Globe,
  Hand,
  HelpCircle,
  ImagePlus,
  Lock,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Play,
  RotateCcw,
  Send,
  Sliders,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/appwrite.ts';
import {
  invokeTauri,
  isTauriDesktop,
  listenTauriEvent,
  loadDesktopPreferences,
  loadLessonRecoverySnapshot,
  matchesKeyboardShortcut,
  saveDesktopPreferences,
  saveLessonRecoverySnapshot,
  type DesktopPreferences,
} from '../lib/desktop-bridge.ts';
import { collectSubjects, getSubjectLanguage } from '../lib/subjects.ts';
import {
  cleanTextForSpeech,
  DEFAULT_VOICE_SPEED,
  pickPreferredBrowserVoice,
  resolveVoiceModel,
  resolveVoiceSpeed,
  splitSpeechSegments,
  VOICE_MODEL_OPTIONS,
  VOICE_SPEED_OPTIONS,
  type VoiceSpeedId,
} from '../lib/voice-models.ts';
import {
  GENERATED_IMAGES,
  LESSON_STEPS,
  type AiConfig,
  type ArchivedChatRow,
  type ChapterExamResultSummary,
  type ChatMessageRow,
  type DoubtMeta,
  type LessonMasteryMeta,
  type PausedLessonSnapshot,
  type QuestionModeStatus,
  type StudentProgressRow,
  type TextbookChapter,
} from '../types.ts';
import { Classroom3D, type TeacherExpression } from './Classroom3D.tsx';
import { VisualDemoPanel } from './VisualDemoPanel.tsx';
import { ScratchpadCanvas } from './ScratchpadCanvas.tsx';
import { QuickStudyKit } from './QuickStudyKit.tsx';
import { ArchiveChatsModal, NewChatChapterModal } from './ChatArchiveModal.tsx';
import { QuestionModePanel } from './QuestionModePanel.tsx';
import { DesktopClassroomControlsModal } from './DesktopClassroomControlsModal.tsx';
import { FloatingMeeraWidget } from './FloatingMeeraWidget.tsx';
import { ChapterExamPanel } from './ChapterExamPanel.tsx';
import { TeacherBlackboardModal } from './TeacherBlackboardModal.tsx';

const VOICE_PREF_KEY = 'mathbuddy_voice_model_id_v3';
const VOICE_SPEED_PREF_KEY = 'mathbuddy_voice_speed_v1';
const ML_VOICE_PREF_KEY = 'mathbuddy_ml_voice_enabled';

interface ClassroomViewProps {
  chapters: TextbookChapter[];
  activeChapter: TextbookChapter;
  onSelectChapter: (ch: TextbookChapter) => void;
  aiConfig: AiConfig | null;
  progress: StudentProgressRow[];
  onProgressUpdated: () => void;
  studentName: string;
  reducedMotion: boolean;
  onToggleReducedMotion: () => void;
  onGoToPractice: (chapterId: string) => void;
}

const QUICK_COMMANDS = [
  {
    label: 'Start lesson',
    text: 'Greet me warmly in English, briefly introduce what this chapter is about, tell me what lesson we are going to learn today, and guide me into Step 1.',
    ml: false,
  },
  { label: 'Explain again', text: 'Teacher, please explain this again in a simpler way.', ml: false },
  { label: 'Easy example', text: 'Please give me an easy real-life Indian example.', ml: false },
  { label: 'Show on blackboard', text: 'Show me step by step on the blackboard.', ml: false },
  { label: 'Explain in Malayalam', text: 'Can you briefly explain this concept in Malayalam?', ml: true },
  { label: 'Another question', text: 'Give me one practice question without telling the answer.', ml: false },
];

export function ClassroomView({
  chapters,
  activeChapter,
  onSelectChapter,
  aiConfig,
  progress,
  onProgressUpdated,
  studentName,
  reducedMotion,
  onToggleReducedMotion,
  onGoToPractice,
}: ClassroomViewProps) {
  const teacherName = aiConfig?.teacherName ?? 'Meera Teacher';
  const avatarStyle = aiConfig?.avatarStyle ?? 'classic_teal';
  const malayalamAllowed = aiConfig?.malayalamAssistEnabled ?? true;
  const subjectLang = getSubjectLanguage(activeChapter.subject);
  const isLanguageImmersion = Boolean(subjectLang);
  const lessonTtsLang = subjectLang?.ttsCode ?? 'en-IN';
  const lessonSpeechRecLang = subjectLang?.speechRecCode ?? 'en-IN';
  const activeQuickCommands = subjectLang ? subjectLang.quickCommands : QUICK_COMMANDS;

  const chProgress = progress.find((p) => p.chapterId === activeChapter.id);
  const isChapterMastered = (chapterId: string) => {
    const p = progress.find((item) => item.chapterId === chapterId);
    if (!p) return false;
    return p.status === 'completed' && (p.accuracyPct >= 80 || p.completionPct >= 100);
  };
  const subjectChaptersSorted = chapters
    .filter((c) => c.subject.toLowerCase() === activeChapter.subject.toLowerCase())
    .sort((a, b) => a.chapterNumber - b.chapterNumber);
  const currentChapterIdx = subjectChaptersSorted.findIndex((c) => c.id === activeChapter.id);
  const nextSubjectChapter =
    currentChapterIdx >= 0 && currentChapterIdx + 1 < subjectChaptersSorted.length
      ? subjectChaptersSorted[currentChapterIdx + 1]!
      : null;
  const priorUnmasteredChapter =
    currentChapterIdx > 0
      ? subjectChaptersSorted.slice(0, currentChapterIdx).find((c) => !isChapterMastered(c.id)) ??
        null
      : null;

  const [activeStep, setActiveStep] = useState<number>(chProgress?.currentStep || 1);
  const [highestUnlockedStep, setHighestUnlockedStep] = useState<number>(
    Math.max(1, chProgress?.currentStep || 1),
  );
  const [verifiedSteps, setVerifiedSteps] = useState<number[]>([]);
  const [masteryGateNote, setMasteryGateNote] = useState<string>('');
  const [advancingStep, setAdvancingStep] = useState<boolean>(false);
  const [examModeOpen, setExamModeOpen] = useState<boolean>(false);
  const [examRetestTopics, setExamRetestTopics] = useState<string[]>([]);
  const [remedialTopics, setRemedialTopics] = useState<string[]>([]);
  const [latestExamSummary, setLatestExamSummary] = useState<ChapterExamResultSummary | null>(null);
  const currentChapterMastered =
    isChapterMastered(activeChapter.id) || Boolean(latestExamSummary?.passed);

  const [messages, setMessages] = useState<ChatMessageRow[]>([]);
  const [pendingHistory, setPendingHistory] = useState<ChatMessageRow[]>([]);
  const [startChoicePending, setStartChoicePending] = useState<boolean>(true);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(true);
  const [startingFresh, setStartingFresh] = useState<boolean>(false);
  const [input, setInput] = useState('');
  const [loadingChat, setLoadingChat] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showMalayalam, setShowMalayalam] = useState(false);
  const [expression, setExpression] = useState<TeacherExpression>('welcoming');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [loadingVoice, setLoadingVoice] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [voiceNote, setVoiceNote] = useState('');
  const [voiceSource, setVoiceSource] = useState<'idle' | 'gemini' | 'browser'>('idle');
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(VOICE_PREF_KEY);
      if (saved && VOICE_MODEL_OPTIONS.some((v) => v.id === saved)) {
        if (saved === 'lite:Kore') return 'studio:Kore';
        if (saved === 'lite:Zephyr') return 'studio:Zephyr';
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    const configured = resolveVoiceModel(aiConfig?.voiceName).id;
    // Upgrade legacy lite:Kore / lite:Zephyr defaults to expressive Gemini HD Voice Design
    if (configured === 'lite:Kore') return 'studio:Kore';
    if (configured === 'lite:Zephyr') return 'studio:Zephyr';
    return configured;
  });
  const [malayalamVoiceover, setMalayalamVoiceover] = useState<boolean>(() => {
    try {
      return localStorage.getItem(ML_VOICE_PREF_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [voiceSpeed, setVoiceSpeed] = useState<VoiceSpeedId>(() => {
    try {
      const raw = Number(localStorage.getItem(VOICE_SPEED_PREF_KEY));
      if (Number.isFinite(raw) && raw > 0) return resolveVoiceSpeed(raw).value;
    } catch {
      // ignore storage errors
    }
    return DEFAULT_VOICE_SPEED;
  });
  const [listening, setListening] = useState(false);
  const [micNote, setMicNote] = useState('');
  const [blackboardLines, setBlackboardLines] = useState<string[]>([
    `Ch. ${activeChapter.chapterNumber}: ${activeChapter.title}`,
    `Pages ${activeChapter.startPage}–${activeChapter.endPage}`,
    ...(activeChapter.learningObjectives.slice(0, 2)),
  ]);
  const [boardFullscreenOpen, setBoardFullscreenOpen] = useState(false);
  const [autoOpenBoardOnWrite, setAutoOpenBoardOnWrite] = useState(true);
  const [boardWriteCycle, setBoardWriteCycle] = useState(0);
  const [isTeacherWriting, setIsTeacherWriting] = useState(false);
  const writingTimerRef = useRef<number | null>(null);
  const [activeTab, setActiveTab] = useState<'visual' | 'scratchpad' | 'studykit'>('visual');
  const [attachedPhoto, setAttachedPhoto] = useState<{
    base64: string;
    mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
    previewUrl: string;
    name: string;
  } | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  // Archive, Clear Chat & New Chat (chapter re-study) state
  const [newChatModalOpen, setNewChatModalOpen] = useState(false);
  const [archiveModalOpen, setArchiveModalOpen] = useState(false);
  const [archives, setArchives] = useState<ArchivedChatRow[]>([]);
  const [loadingArchives, setLoadingArchives] = useState(false);
  const [archivingChat, setArchivingChat] = useState(false);
  const [archiveError, setArchiveError] = useState('');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearingChat, setClearingChat] = useState(false);
  const [restartingChapter, setRestartingChapter] = useState(false);

  // Smart Raise Hand, Voice Interruption & Dedicated Question Mode state
  const [questionModeActive, setQuestionModeActive] = useState(false);
  const [questionStatus, setQuestionStatus] = useState<QuestionModeStatus>('waiting_permission');
  const [pausedLesson, setPausedLesson] = useState<PausedLessonSnapshot | null>(null);
  const [recognizedSpeech, setRecognizedSpeech] = useState('');
  const [interimSpeech, setInterimSpeech] = useState('');
  const [manualQuestion, setManualQuestion] = useState('');
  const [micPermissionError, setMicPermissionError] = useState('');
  const [micLevel, setMicLevel] = useState(0);
  const [teacherSpeechUiLevel, setTeacherSpeechUiLevel] = useState(0);
  const [previousDoubts, setPreviousDoubts] = useState<string[]>([]);
  const [doubtAttemptCount, setDoubtAttemptCount] = useState(0);
  const [lastDoubtAnswer, setLastDoubtAnswer] = useState('');
  const [lastDoubtConcept, setLastDoubtConcept] = useState('');
  const [handsFreeInterrupt, setHandsFreeInterrupt] = useState(false);
  const [desktopControlsOpen, setDesktopControlsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [desktopPrefs, setDesktopPrefs] = useState<DesktopPreferences>(() => loadDesktopPreferences());

  // Real-time audio playback & AnalyserNode lip-sync refs
  const [audioBlocked, setAudioBlocked] = useState(false);
  const speechLevelRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const scheduledSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const htmlAudioRef = useRef<HTMLAudioElement | null>(null);
  const htmlAudioUrlRef = useRef<string | null>(null);
  const rafMeterRef = useRef<number>(0);
  const speakTokenRef = useRef<number>(0);
  const streamAbortRef = useRef<AbortController | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const stickToBottomRef = useRef<boolean>(true);
  const clientTtsCacheRef = useRef<Map<string, string>>(new Map());
  const clientPcmCacheRef = useRef<Map<string, { pcmBase64: string; sampleRate: number }>>(new Map());
  const pendingSpeakRef = useRef<{ text: string; lang: string; ml?: string } | null>(null);
  const voiceEnabledRef = useRef<boolean>(voiceEnabled);
  voiceEnabledRef.current = voiceEnabled;
  const selectedVoiceIdRef = useRef<string>(selectedVoiceId);
  selectedVoiceIdRef.current = selectedVoiceId;
  const voiceSpeedRef = useRef<VoiceSpeedId>(voiceSpeed);
  voiceSpeedRef.current = voiceSpeed;
  const isSpeakingRef = useRef<boolean>(isSpeaking);
  isSpeakingRef.current = isSpeaking;
  const lastSpokeEndedAtRef = useRef<number>(0);
  const questionModeActiveRef = useRef<boolean>(questionModeActive);
  questionModeActiveRef.current = questionModeActive;
  const questionStartedAtRef = useRef<number>(0);
  const doubtLoggedRef = useRef<boolean>(false);
  const activeSpeechInfoRef = useRef<{
    fullText: string;
    lang: string;
    ml?: string;
    chunks: string[];
    currentChunkIndex: number;
    startedAtMs: number;
    estimatedDurationMs: number;
  }>({
    fullText: '',
    lang: 'en-IN',
    ml: undefined,
    chunks: [],
    currentChunkIndex: 0,
    startedAtMs: 0,
    estimatedDurationMs: 0,
  });
  const micStreamRef = useRef<MediaStream | null>(null);
  const micRafRef = useRef<number>(0);
  const micVoiceHoldMsRef = useRef<number>(0);
  const questionRecRef = useRef<{ stop: () => void } | null>(null);

  // Sync default voice model if user has no local override yet
  useEffect(() => {
    try {
      if (!localStorage.getItem(VOICE_PREF_KEY) && aiConfig?.voiceName) {
        const next = resolveVoiceModel(aiConfig.voiceName).id;
        setSelectedVoiceId(next === 'lite:Kore' ? 'studio:Kore' : next);
      }
    } catch {
      if (aiConfig?.voiceName) {
        const next = resolveVoiceModel(aiConfig.voiceName).id;
        setSelectedVoiceId(next === 'lite:Kore' ? 'studio:Kore' : next);
      }
    }
  }, [aiConfig?.voiceName]);

  const handleVoiceChange = (nextId: string) => {
    setSelectedVoiceId(nextId);
    setVoiceNote('');
    try {
      localStorage.setItem(VOICE_PREF_KEY, nextId);
    } catch {
      // ignore storage errors
    }
  };

  const handleVoiceSpeedChange = (nextSpeed: VoiceSpeedId) => {
    setVoiceSpeed(nextSpeed);
    voiceSpeedRef.current = nextSpeed;
    try {
      localStorage.setItem(VOICE_SPEED_PREF_KEY, String(nextSpeed));
    } catch {
      // ignore storage errors
    }
    if (isSpeakingRef.current && activeSpeechInfoRef.current.fullText && voiceEnabledRef.current) {
      const info = activeSpeechInfoRef.current;
      void speakText(info.fullText, info.lang || lessonTtsLang, info.ml, true);
    }
  };

  const handleToggleMalayalamVoiceover = () => {
    setMalayalamVoiceover((prev) => {
      const next = !prev;
      if (next) setShowMalayalam(true);
      try {
        localStorage.setItem(ML_VOICE_PREF_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const stopSpeaking = () => {
    speakTokenRef.current += 1;
    cancelAnimationFrame(rafMeterRef.current);
    speechLevelRef.current = 0;
    lastSpokeEndedAtRef.current = Date.now();
    if (ttsAbortRef.current) {
      try {
        ttsAbortRef.current.abort();
      } catch {
        // ignore
      }
      ttsAbortRef.current = null;
    }
    if (scheduledSourcesRef.current.length > 0) {
      for (const s of scheduledSourcesRef.current) {
        try {
          s.stop();
          s.disconnect();
        } catch {
          // already stopped
        }
      }
      scheduledSourcesRef.current = [];
    }
    if (activeSourceRef.current) {
      try {
        activeSourceRef.current.stop();
        activeSourceRef.current.disconnect();
      } catch {
        // already stopped
      }
      activeSourceRef.current = null;
    }
    if (htmlAudioRef.current) {
      try {
        htmlAudioRef.current.pause();
        htmlAudioRef.current.src = '';
      } catch {
        // ignore
      }
      htmlAudioRef.current = null;
    }
    if (htmlAudioUrlRef.current) {
      try {
        URL.revokeObjectURL(htmlAudioUrlRef.current);
      } catch {
        // ignore
      }
      htmlAudioUrlRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setLoadingVoice(false);
  };

  // Synchronously prime AudioContext inside a user gesture so async TTS fetches never lose unlock permission
  const primeAudio = () => {
    if (typeof window === 'undefined') return;
    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextCtor && !audioCtxRef.current) {
      try {
        audioCtxRef.current = new AudioContextCtor();
      } catch {
        return;
      }
    }
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    try {
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // ignore
    }
  };

  // Pre-load browser speech voices and unlock Web Audio on first user interaction
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if ('speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }
    const unlockAudio = (e: Event) => {
      primeAudio();
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest('[data-audio-unlock], [aria-label="Toggle spoken voice"]')) {
        return;
      }
      if (pendingSpeakRef.current && voiceEnabledRef.current) {
        const queued = pendingSpeakRef.current;
        pendingSpeakRef.current = null;
        setAudioBlocked(false);
        void speakText(queued.text, queued.lang, queued.ml, true);
      }
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
      if (writingTimerRef.current !== null) {
        window.clearTimeout(writingTimerRef.current);
        writingTimerRef.current = null;
      }
      stopSpeaking();
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clearWritingTimer = () => {
    if (writingTimerRef.current !== null) {
      window.clearTimeout(writingTimerRef.current);
      writingTimerRef.current = null;
    }
  };

  const scrollChatToBottom = (force = false) => {
    const el = chatScrollRef.current;
    if (!el) return;
    if (!force && !stickToBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  };

  useEffect(() => {
    if (!stickToBottomRef.current) return;
    const raf = requestAnimationFrame(() => scrollChatToBottom(false));
    const timer = window.setTimeout(() => scrollChatToBottom(false), 60);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [messages, loadingChat, showMalayalam]);

  useEffect(() => {
    stopSpeaking();
    stopQuestionListening();
    streamAbortRef.current?.abort();
    stickToBottomRef.current = true;
    // Auto-activate teacher voice whenever a class/chapter starts
    setVoiceEnabled(true);
    voiceEnabledRef.current = true;
    setAudioBlocked(false);
    pendingSpeakRef.current = null;
    setQuestionModeActive(false);
    setPausedLesson(null);
    setConfirmClearOpen(false);
    setExamModeOpen(false);
    setExamRetestTopics([]);
    setRemedialTopics([]);
    setLatestExamSummary(null);
    clearWritingTimer();
    setIsTeacherWriting(false);
    setBoardFullscreenOpen(false);

    const p = progress.find((item) => item.chapterId === activeChapter.id);
    const recovered = loadLessonRecoverySnapshot(activeChapter.id);
    const initialStep = recovered?.lessonStep || p?.currentStep || 1;
    setActiveStep(initialStep);
    setHighestUnlockedStep(Math.max(1, p?.currentStep || initialStep || 1));
    setVerifiedSteps([]);
    setMasteryGateNote('');
    setAdvancingStep(false);
    setMessages([]);
    setPendingHistory([]);
    setStartChoicePending(true);
    setLoadingHistory(true);
    setStartingFresh(false);
    setBlackboardLines(
      recovered?.blackboardLines?.length
        ? recovered.blackboardLines
        : [
            `Ch. ${activeChapter.chapterNumber}: ${activeChapter.title}`,
            `Pages ${activeChapter.startPage}–${activeChapter.endPage}`,
            ...(activeChapter.workedExamples[0]?.steps.slice(0, 3) ??
              activeChapter.learningObjectives.slice(0, 2)),
          ],
    );
    setExpression('welcoming');
    setErrorMsg('');

    let cancelled = false;
    const controller = new AbortController();
    streamAbortRef.current = controller;

    (async () => {
      try {
        const res = await authFetch(`/api/chat/${activeChapter.id}`, {
          signal: controller.signal,
        });
        if (cancelled) return;
        const data = res.ok ? await res.json() : { messages: [] };
        if (cancelled) return;

        const loaded: ChatMessageRow[] = Array.isArray(data.messages) ? data.messages : [];
        setPendingHistory(loaded);
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError' || cancelled) return;
        setPendingHistory([]);
      } finally {
        if (!cancelled) setLoadingHistory(false);
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChapter.id]);

  useEffect(() => {
    if (chProgress?.currentStep) {
      setHighestUnlockedStep((prev) => Math.max(prev, chProgress.currentStep));
    }
  }, [chProgress?.currentStep]);

  const handleStartFromBeginning = async () => {
    primeAudio();
    stopSpeaking();
    streamAbortRef.current?.abort();
    const controller = new AbortController();
    streamAbortRef.current = controller;

    setStartingFresh(true);
    setErrorMsg('');
    setActiveStep(1);
    setHighestUnlockedStep(1);
    setVerifiedSteps([]);
    setMasteryGateNote('');
    setExamModeOpen(false);
    setExamRetestTopics([]);
    setRemedialTopics([]);
    setLatestExamSummary(null);
    clearWritingTimer();
    setIsTeacherWriting(false);
    setBoardFullscreenOpen(false);
    setMessages([]);
    setPendingHistory([]);
    setStartChoicePending(false);
    stickToBottomRef.current = true;
    saveLessonRecoverySnapshot(null);
    setBlackboardLines([
      `Ch. ${activeChapter.chapterNumber}: ${activeChapter.title}`,
      `Pages ${activeChapter.startPage}–${activeChapter.endPage}`,
      ...(activeChapter.workedExamples[0]?.steps.slice(0, 3) ?? activeChapter.learningObjectives.slice(0, 2)),
    ]);

    try {
      await authFetch(`/api/chat/${activeChapter.id}`, {
        method: 'DELETE',
        signal: controller.signal,
      });
      onProgressUpdated();
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        setStartingFresh(false);
        return;
      }
    } finally {
      setStartingFresh(false);
    }

    const chapterOverview = activeChapter.summary;
    const lessonGoals = activeChapter.learningObjectives.slice(0, 3).join('; ');
    const openingPrompt = subjectLang
      ? `Greet ${studentName} warmly ENTIRELY in ${subjectLang.englishName} (${subjectLang.nativeName}, ${subjectLang.scriptName} script), starting with "${subjectLang.greeting}". Briefly explain in ${subjectLang.englishName} what ${activeChapter.subject} Chapter ${activeChapter.chapterNumber}: "${activeChapter.title}" (Pages ${activeChapter.startPage}–${activeChapter.endPage}) is about (${chapterOverview}), brief ${studentName} on today's lesson (${lessonGoals || 'Step 1'}), write 3 crisp overview points on the blackboard in ${subjectLang.englishName}, and ask one friendly warm-up question in ${subjectLang.englishName}. Do NOT speak English.`
      : `Greet ${studentName} warmly in English, briefly explain what ${activeChapter.subject} Chapter ${activeChapter.chapterNumber}: "${activeChapter.title}" (Pages ${activeChapter.startPage}–${activeChapter.endPage}) is about (${chapterOverview}), brief ${studentName} on the lesson you are going to take today (${lessonGoals || 'Step 1: Introduction and core concept'}), write 3 crisp overview points on the blackboard, and ask one friendly warm-up question to begin!`;
    await streamTutorTurn({
      chapter: activeChapter,
      message: openingPrompt,
      forceMalayalam: false,
      lessonStep: 1,
      isAutoStart: true,
      signal: controller.signal,
    });
  };

  const handleContinueWhereLeftOff = async () => {
    primeAudio();
    stopSpeaking();
    streamAbortRef.current?.abort();
    const controller = new AbortController();
    streamAbortRef.current = controller;

    const savedStep = chProgress?.currentStep || 1;
    const stepLabel = LESSON_STEPS.find((s) => s.step === savedStep)?.label ?? 'Lesson';
    setActiveStep(savedStep);
    setHighestUnlockedStep((prev) => Math.max(prev, savedStep));
    setMasteryGateNote('');
    setStartChoicePending(false);
    stickToBottomRef.current = true;

    if (pendingHistory.length > 0) {
      setMessages(pendingHistory);
      const lastAssistant = [...pendingHistory].reverse().find((m) => m.role === 'assistant');
      if (lastAssistant?.blackboardSteps?.length) {
        setBlackboardLines(lastAssistant.blackboardSteps);
      }
      requestAnimationFrame(() => scrollChatToBottom(true));
      if (voiceEnabledRef.current) {
        const chapterBrief = activeChapter.summary ? ` ${activeChapter.summary}` : '';
        const welcomeBack = subjectLang
          ? subjectLang.welcomeBack(studentName, activeChapter.chapterNumber, activeChapter.title, savedStep, stepLabel)
          : `Hello ${studentName}! Welcome back to Chapter ${activeChapter.chapterNumber}: ${activeChapter.title}.${chapterBrief} Today we are continuing Step ${savedStep}, ${stepLabel}.`;
        void speakText(welcomeBack, lessonTtsLang, undefined);
      }
      return;
    }

    const continuePrompt = subjectLang
      ? `Greet ${studentName} warmly ENTIRELY in ${subjectLang.englishName} (${subjectLang.nativeName}, ${subjectLang.scriptName} script), briefly remind them what ${activeChapter.subject} Chapter ${activeChapter.chapterNumber}: "${activeChapter.title}" is about (${activeChapter.summary}), brief them on today's lesson at Step ${savedStep} of 10 (${stepLabel}), and start teaching in ${subjectLang.englishName} with a simple example and one question! Do NOT speak English.`
      : `Greet ${studentName} warmly in English, briefly remind them what ${activeChapter.subject} Chapter ${activeChapter.chapterNumber}: "${activeChapter.title}" is about (${activeChapter.summary}), brief them on today's lesson at Step ${savedStep} of 10 (${stepLabel}), and start teaching with a simple Indian example and one question!`;
    await streamTutorTurn({
      chapter: activeChapter,
      message: continuePrompt,
      forceMalayalam: false,
      lessonStep: savedStep,
      isAutoStart: true,
      signal: controller.signal,
    });
  };

  const waitForBrowserVoices = (): Promise<SpeechSynthesisVoice[]> =>
    new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        resolve([]);
        return;
      }
      const existing = window.speechSynthesis.getVoices();
      if (existing.length > 0) {
        resolve(existing);
        return;
      }
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.speechSynthesis.removeEventListener?.('voiceschanged', done);
        resolve(window.speechSynthesis.getVoices());
      };
      window.speechSynthesis.addEventListener?.('voiceschanged', done);
      setTimeout(done, 450);
    });

  const splitIntoSpeechChunks = (text: string, maxLen = 170): string[] => {
    const sentences = text.match(/[^.!?।]+[.!?।]*/g) ?? [text];
    const chunks: string[] = [];
    let current = '';
    for (const raw of sentences) {
      const s = raw.trim();
      if (!s) continue;
      if (current && `${current} ${s}`.length > maxLen) {
        chunks.push(current);
        current = s;
      } else {
        current = current ? `${current} ${s}` : s;
      }
    }
    if (current) chunks.push(current);
    return chunks.length > 0 ? chunks : [text];
  };

  const speakWithBrowserFallback = async (
    text: string,
    lang: string,
    token: number,
  ): Promise<void> => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || speakTokenRef.current !== token) {
      return;
    }
    const voices = await waitForBrowserVoices();
    if (speakTokenRef.current !== token) return;

    const synth = window.speechSynthesis;
    const voiceModel = resolveVoiceModel(selectedVoiceIdRef.current);
    const preferred = pickPreferredBrowserVoice(voices, lang, voiceModel.gender);
    const speakable = cleanTextForSpeech(text, lang);
    if (!speakable) return;

    if (preferred) {
      setVoiceNote((prev) =>
        prev && /quota|device|unavailable/i.test(prev)
          ? `Using device voice: ${preferred.name}`
          : prev,
      );
    }

    // Chromium drops utterances when cancel() and speak() happen in the same tick
    const wasActive = synth.speaking || synth.pending;
    synth.cancel();
    if (wasActive) {
      await new Promise<void>((r) => setTimeout(r, 55));
      if (speakTokenRef.current !== token) return;
    }
    try {
      synth.resume();
    } catch {
      // ignore
    }

    const chunks = splitIntoSpeechChunks(speakable, 150);
    let pulseTimer = 0;
    const stopPulse = () => {
      window.clearInterval(pulseTimer);
      pulseTimer = 0;
      speechLevelRef.current = 0;
    };
    const startPulse = () => {
      if (pulseTimer) return;
      let phase = 0;
      pulseTimer = window.setInterval(() => {
        if (speakTokenRef.current !== token) {
          stopPulse();
          return;
        }
        phase += 0.7;
        speechLevelRef.current = 0.28 + Math.abs(Math.sin(phase)) * 0.42;
      }, 90);
    };

    try {
      for (let idx = 0; idx < chunks.length; idx++) {
        const chunk = chunks[idx]!;
        if (speakTokenRef.current !== token) break;
        activeSpeechInfoRef.current.currentChunkIndex = idx;
        await new Promise<void>((resolve) => {
          const utter = new SpeechSynthesisUtterance(chunk);
          utter.lang = preferred?.lang || lang;
          const targetBrowserRate = Math.max(0.65, Math.min(1.3, voiceSpeedRef.current));
          utter.rate = targetBrowserRate;
          utter.pitch = voiceModel.gender === 'female' ? 1.01 : 0.98;
          if (preferred) utter.voice = preferred;

          let finished = false;
          const finish = () => {
            if (finished) return;
            finished = true;
            window.clearTimeout(safetyTimer);
            resolve();
          };
          // Guard against Chrome silently hanging without firing onend (scale timeout by slower playback speed)
          const safetyTimer = window.setTimeout(
            finish,
            Math.max(7000, Math.round((chunk.length * 240) / targetBrowserRate)),
          );

          utter.onstart = () => {
            if (speakTokenRef.current !== token) return;
            setIsSpeaking(true);
            setAudioBlocked(false);
            startPulse();
          };
          utter.onboundary = () => {
            if (speakTokenRef.current === token) {
              speechLevelRef.current = 0.65;
            }
          };
          utter.onend = () => finish();
          utter.onerror = (evt) => {
            if (speakTokenRef.current === token && evt.error === 'not-allowed') {
              setAudioBlocked(true);
              pendingSpeakRef.current = { text, lang };
            }
            finish();
          };
          synth.speak(utter);
        });
      }
    } finally {
      stopPulse();
      if (speakTokenRef.current === token) setIsSpeaking(false);
    }
  };

  const base64ToWavBytes = (base64: string): Uint8Array => {
    const binary = window.atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  };

  const playWavWithLipSync = async (
    base64: string,
    token: number,
    metaForRetry: { text: string; lang: string; ml?: string },
  ): Promise<void> => {
    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!audioCtxRef.current && AudioContextCtor) {
      try {
        audioCtxRef.current = new AudioContextCtor();
      } catch {
        // fallback below
      }
    }
    const ctx = audioCtxRef.current;

    if (ctx && ctx.state === 'suspended') {
      await Promise.race([
        ctx.resume().catch(() => {}),
        new Promise<void>((resolve) => setTimeout(resolve, 300)),
      ]);
    }
    if (speakTokenRef.current !== token) return;

    const bytes = base64ToWavBytes(base64);

    if (ctx && ctx.state === 'running') {
      try {
        const audioBuffer = await ctx.decodeAudioData(bytes.slice().buffer);
        if (speakTokenRef.current !== token) return;

        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.playbackRate.value = resolveVoiceSpeed(voiceSpeedRef.current).audioPlaybackRate;

        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = 0.65;
        const dataArray = new Uint8Array(analyser.frequencyBinCount);

        source.connect(analyser);
        analyser.connect(ctx.destination);
        activeSourceRef.current = source;

        setAudioBlocked(false);
        setIsSpeaking(true);

        const updateMeter = () => {
          if (speakTokenRef.current !== token) {
            speechLevelRef.current = 0;
            return;
          }
          analyser.getByteTimeDomainData(dataArray);
          let sumSq = 0;
          for (let i = 0; i < dataArray.length; i++) {
            const norm = (dataArray[i]! - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / dataArray.length);
          speechLevelRef.current = Math.min(1, rms * 3.8);
          rafMeterRef.current = requestAnimationFrame(updateMeter);
        };
        updateMeter();

        await new Promise<void>((resolve) => {
          source.onended = () => {
            cancelAnimationFrame(rafMeterRef.current);
            speechLevelRef.current = 0;
            if (activeSourceRef.current === source) activeSourceRef.current = null;
            if (speakTokenRef.current === token) setIsSpeaking(false);
            resolve();
          };
          source.start(0);
        });
        return;
      } catch {
        // Fall through to Blob HTMLAudioElement playback
      }
    }

    // Reliable Blob URL playback (much more dependable than huge data: URIs)
    const blobUrl = URL.createObjectURL(new Blob([bytes.buffer as ArrayBuffer], { type: 'audio/wav' }));
    htmlAudioUrlRef.current = blobUrl;
    const el = new Audio(blobUrl);
    el.playbackRate = resolveVoiceSpeed(voiceSpeedRef.current).audioPlaybackRate;
    htmlAudioRef.current = el;
    let pulseTimer = 0;
    const cleanup = () => {
      window.clearInterval(pulseTimer);
      speechLevelRef.current = 0;
      if (htmlAudioRef.current === el) htmlAudioRef.current = null;
      if (htmlAudioUrlRef.current === blobUrl) {
        try {
          URL.revokeObjectURL(blobUrl);
        } catch {
          // ignore
        }
        htmlAudioUrlRef.current = null;
      }
    };
    try {
      await el.play();
      if (speakTokenRef.current !== token) {
        el.pause();
        cleanup();
        return;
      }
      setAudioBlocked(false);
      setIsSpeaking(true);
      let phase = 0;
      pulseTimer = window.setInterval(() => {
        phase += 0.65;
        speechLevelRef.current = 0.25 + Math.abs(Math.sin(phase)) * 0.45;
      }, 90);
      await new Promise<void>((resolve) => {
        el.onended = () => {
          cleanup();
          if (speakTokenRef.current === token) setIsSpeaking(false);
          resolve();
        };
        el.onerror = () => {
          cleanup();
          if (speakTokenRef.current === token) setIsSpeaking(false);
          resolve();
        };
      });
    } catch {
      cleanup();
      if (speakTokenRef.current === token) {
        setIsSpeaking(false);
        setAudioBlocked(true);
        pendingSpeakRef.current = metaForRetry;
      }
    }
  };

  type SharedAudioTimeline = {
    nextStartTime: number;
    started: boolean;
    playbackRate: number;
    analyser: AnalyserNode | null;
    dataArray: Uint8Array<ArrayBuffer> | null;
    meterRunning: boolean;
    lastSource: AudioBufferSourceNode | null;
  };

  const createAudioTimeline = (
    playbackRate = resolveVoiceSpeed(voiceSpeedRef.current).audioPlaybackRate,
  ): SharedAudioTimeline => ({
    nextStartTime: 0,
    started: false,
    playbackRate,
    analyser: null,
    dataArray: null,
    meterRunning: false,
    lastSource: null,
  });

  const ensureTimelineMeter = (ctx: AudioContext, timeline: SharedAudioTimeline, token: number) => {
    if (!timeline.analyser) {
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.65;
      timeline.dataArray = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      analyser.connect(ctx.destination);
      timeline.analyser = analyser;
    }
    if (!timeline.meterRunning && timeline.analyser && timeline.dataArray) {
      timeline.meterRunning = true;
      const node = timeline.analyser;
      const buf = timeline.dataArray;
      const tick = () => {
        if (speakTokenRef.current !== token) {
          speechLevelRef.current = 0;
          return;
        }
        node.getByteTimeDomainData(buf);
        let sumSq = 0;
        for (let i = 0; i < buf.length; i++) {
          const norm = (buf[i]! - 128) / 128;
          sumSq += norm * norm;
        }
        speechLevelRef.current = Math.min(1, Math.sqrt(sumSq / buf.length) * 3.8);
        rafMeterRef.current = requestAnimationFrame(tick);
      };
      tick();
    }
    return timeline.analyser;
  };

  const waitForAudioTimelineTail = async (
    timeline: SharedAudioTimeline,
    token: number,
  ): Promise<void> => {
    const ctx = audioCtxRef.current;
    const tailSource = timeline.lastSource;
    if (tailSource && ctx && speakTokenRef.current === token) {
      const remainingMs = Math.max(0, (timeline.nextStartTime - ctx.currentTime) * 1000);
      await new Promise<void>((resolve) => {
        const t = window.setTimeout(resolve, remainingMs + 60);
        const prev = tailSource.onended;
        tailSource.onended = (ev) => {
          if (typeof prev === 'function') prev.call(tailSource, ev);
          window.clearTimeout(t);
          resolve();
        };
      });
    }
    cancelAnimationFrame(rafMeterRef.current);
    speechLevelRef.current = 0;
    if (timeline.analyser) {
      try {
        timeline.analyser.disconnect();
      } catch {
        // ignore
      }
      timeline.analyser = null;
    }
    timeline.meterRunning = false;
    if (speakTokenRef.current === token) {
      setIsSpeaking(false);
    }
  };

  const playPcmBase64Gapless = async (
    pcmBase64: string,
    sampleRate: number,
    token: number,
    metaForRetry: { text: string; lang: string; ml?: string },
    timeline?: SharedAudioTimeline,
    waitForTail = true,
  ): Promise<boolean> => {
    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!audioCtxRef.current && AudioContextCtor) {
      try {
        audioCtxRef.current = new AudioContextCtor();
      } catch {
        return false;
      }
    }
    const ctx = audioCtxRef.current;
    if (!ctx) return false;

    if (ctx.state === 'suspended') {
      await Promise.race([
        ctx.resume().catch(() => {}),
        new Promise<void>((r) => setTimeout(r, 250)),
      ]);
    }
    if (speakTokenRef.current !== token) return true;
    if (ctx.state !== 'running') {
      setAudioBlocked(true);
      pendingSpeakRef.current = metaForRetry;
      return false;
    }

    const bytes = base64ToWavBytes(pcmBase64);
    const sampleCount = Math.floor(bytes.byteLength / 2);
    if (sampleCount <= 0) return true;

    const audioBuffer = ctx.createBuffer(1, sampleCount, sampleRate);
    const channel = audioBuffer.getChannelData(0);
    const view = new DataView(bytes.buffer, bytes.byteOffset, sampleCount * 2);
    for (let i = 0; i < sampleCount; i++) {
      channel[i] = view.getInt16(i * 2, true) / 32768;
    }

    const tl = timeline ?? createAudioTimeline();
    const node = ensureTimelineMeter(ctx, tl, token);
    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.playbackRate.value = tl.playbackRate;
    source.connect(node);

    const startAt =
      tl.started && tl.nextStartTime > ctx.currentTime + 0.015
        ? tl.nextStartTime
        : ctx.currentTime + 0.03;

    tl.started = true;
    tl.nextStartTime = startAt + audioBuffer.duration / tl.playbackRate;
    tl.lastSource = source;
    scheduledSourcesRef.current.push(source);
    source.onended = () => {
      scheduledSourcesRef.current = scheduledSourcesRef.current.filter((s) => s !== source);
    };

    setAudioBlocked(false);
    setIsSpeaking(true);
    source.start(startAt);

    if (waitForTail) {
      await waitForAudioTimelineTail(tl, token);
    }
    return true;
  };

  // Progressive low-latency SSE raw PCM streaming player with generous jitter buffer & gapless segment pipelining
  const streamGeminiPcm = async (
    cleaned: string,
    lang: string,
    modelId: string,
    cacheKey: string,
    token: number,
    optionalMl?: string,
    sharedTimeline?: SharedAudioTimeline,
    waitForTail = true,
  ): Promise<'played' | 'blocked' | 'rate_limited' | 'server_fallback' | 'fallback'> => {
    const abortCtrl = new AbortController();
    ttsAbortRef.current = abortCtrl;

    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!audioCtxRef.current && AudioContextCtor) {
      try {
        audioCtxRef.current = new AudioContextCtor();
      } catch {
        // ignore
      }
    }
    const ctx = audioCtxRef.current;
    const speedOpt = resolveVoiceSpeed(voiceSpeedRef.current);

    const res = await authFetch('/api/tts/stream', {
      method: 'POST',
      signal: abortCtrl.signal,
      body: JSON.stringify({
        text: cleaned,
        language: lang,
        voiceId: modelId,
        speed: speedOpt.value,
        subjectLanguageClass: isLanguageImmersion,
      }),
    });

    const ct = res.headers.get('content-type') || '';
    if (!res.ok || !res.body || !ct.includes('text/event-stream')) {
      return 'fallback';
    }

    const tl = sharedTimeline ?? createAudioTimeline();
    let sampleRate = 24000;
    let receivedAnyAudio = false;
    let carryByte: number | null = null;
    let blockedByAutoplay = false;
    const pendingParts: Uint8Array[] = [];
    let pendingByteLen = 0;
    const collectedBytes: Uint8Array[] = [];
    let totalCollectedLen = 0;

    const flushPendingPcm = async (force = false) => {
      if (speakTokenRef.current !== token) return;
      // 300ms pre-buffer on cold start, 250ms frames during steady playback, or faster 120ms if feeding an already-playing timeline
      const bytesPerSec = sampleRate * 2;
      const initialTarget = tl.started ? Math.round(bytesPerSec * 0.14) : Math.round(bytesPerSec * 0.30);
      const steadyTarget = Math.round(bytesPerSec * 0.25);
      const minBytes = tl.started ? steadyTarget : initialTarget;
      if (!force && pendingByteLen < minBytes) return;
      if (pendingByteLen === 0 && carryByte === null) return;

      const combined = new Uint8Array(pendingByteLen + (carryByte !== null ? 1 : 0));
      let writeOffset = 0;
      if (carryByte !== null) {
        combined[0] = carryByte;
        writeOffset = 1;
        carryByte = null;
      }
      for (const part of pendingParts) {
        combined.set(part, writeOffset);
        writeOffset += part.byteLength;
      }
      pendingParts.length = 0;
      pendingByteLen = 0;

      let aligned = combined;
      if (aligned.byteLength % 2 === 1) {
        carryByte = aligned[aligned.byteLength - 1]!;
        aligned = aligned.subarray(0, aligned.byteLength - 1);
      }
      const sampleCount = Math.floor(aligned.byteLength / 2);
      if (sampleCount <= 0) return;

      if (!ctx) {
        blockedByAutoplay = true;
        return;
      }
      if (ctx.state === 'suspended' && !blockedByAutoplay) {
        await Promise.race([
          ctx.resume().catch(() => {}),
          new Promise<void>((r) => setTimeout(r, 160)),
        ]);
      }
      if (speakTokenRef.current !== token) return;
      if (ctx.state !== 'running') {
        blockedByAutoplay = true;
        return;
      }

      const audioBuffer = ctx.createBuffer(1, sampleCount, sampleRate);
      const channel = audioBuffer.getChannelData(0);
      const view = new DataView(aligned.buffer, aligned.byteOffset, sampleCount * 2);
      for (let i = 0; i < sampleCount; i++) {
        channel[i] = view.getInt16(i * 2, true) / 32768;
      }

      // Smooth 3ms edge fade-in only on initial start or genuine underrun recovery
      const isFreshOrUnderrun = !tl.started || tl.nextStartTime <= ctx.currentTime + 0.01;
      if (isFreshOrUnderrun) {
        const fadeSamples = Math.min(Math.round(sampleRate * 0.003), sampleCount);
        for (let i = 0; i < fadeSamples; i++) {
          channel[i] = channel[i]! * (i / fadeSamples);
        }
      }

      const node = ensureTimelineMeter(ctx, tl, token);
      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.playbackRate.value = tl.playbackRate;
      source.connect(node);

      const startAt = isFreshOrUnderrun
        ? ctx.currentTime + (tl.started ? 0.05 : 0.075)
        : tl.nextStartTime;
      tl.started = true;
      source.start(startAt);
      tl.nextStartTime = startAt + audioBuffer.duration / tl.playbackRate;
      tl.lastSource = source;
      scheduledSourcesRef.current.push(source);
      source.onended = () => {
        scheduledSourcesRef.current = scheduledSourcesRef.current.filter((s) => s !== source);
      };

      setLoadingVoice(false);
      setAudioBlocked(false);
      setVoiceNote('');
      setVoiceSource('gemini');
      setIsSpeaking(true);
    };

    const enqueuePcmBytes = async (chunkBytes: Uint8Array) => {
      if (speakTokenRef.current !== token || chunkBytes.byteLength === 0) return;
      collectedBytes.push(chunkBytes);
      totalCollectedLen += chunkBytes.byteLength;
      pendingParts.push(chunkBytes);
      pendingByteLen += chunkBytes.byteLength;
      await flushPendingPcm(false);
    };

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let sseBuf = '';
    let shouldFallback = false;
    let fallbackRateLimited = false;

    while (true) {
      if (speakTokenRef.current !== token) {
        try {
          await reader.cancel();
        } catch {
          // ignore
        }
        break;
      }
      const { value, done } = await reader.read();
      if (done) break;
      sseBuf += decoder.decode(value, { stream: true });

      const frames = sseBuf.split(/\r?\n\r?\n/);
      sseBuf = frames.pop() ?? '';

      for (const frame of frames) {
        let eventName = 'message';
        let dataLine = '';
        for (const line of frame.split(/\r?\n/)) {
          if (line.startsWith('event:')) eventName = line.slice(6).trim();
          else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
        }
        if (!dataLine) continue;
        let payload: Record<string, unknown>;
        try {
          payload = JSON.parse(dataLine) as Record<string, unknown>;
        } catch {
          continue;
        }
        if (eventName === 'start') {
          if (typeof payload.sampleRate === 'number' && payload.sampleRate > 0) {
            sampleRate = payload.sampleRate;
          }
          setVoiceSource('gemini');
          setVoiceNote('');
        } else if (eventName === 'audio' && typeof payload.data === 'string') {
          receivedAnyAudio = true;
          await enqueuePcmBytes(base64ToWavBytes(payload.data));
        } else if (eventName === 'fallback') {
          shouldFallback = true;
          fallbackRateLimited = Boolean(payload.rateLimited);
          if (typeof payload.notice === 'string' && payload.notice) {
            setVoiceNote(payload.notice);
          }
        }
      }
    }

    if (receivedAnyAudio && !shouldFallback) {
      await flushPendingPcm(true);
    }

    if (ttsAbortRef.current === abortCtrl) ttsAbortRef.current = null;

    if (!receivedAnyAudio || shouldFallback) {
      setLoadingVoice(false);
      if (waitForTail && !tl.started) {
        cancelAnimationFrame(rafMeterRef.current);
        speechLevelRef.current = 0;
      }
      if (fallbackRateLimited) return 'rate_limited';
      return shouldFallback ? 'server_fallback' : 'fallback';
    }

    // Cache full PCM for instant replay on "Speak aloud"
    if (totalCollectedLen > 0 && totalCollectedLen < 3_200_000) {
      const mergedAll = new Uint8Array(totalCollectedLen);
      let offset = 0;
      for (const c of collectedBytes) {
        mergedAll.set(c, offset);
        offset += c.byteLength;
      }
      let bin = '';
      for (let i = 0; i < mergedAll.length; i += 0x8000) {
        bin += String.fromCharCode(...mergedAll.subarray(i, i + 0x8000));
      }
      if (clientPcmCacheRef.current.size >= 60) {
        const oldest = clientPcmCacheRef.current.keys().next().value;
        if (oldest) clientPcmCacheRef.current.delete(oldest);
      }
      clientPcmCacheRef.current.set(cacheKey, {
        pcmBase64: window.btoa(bin),
        sampleRate,
      });
    }

    if (blockedByAutoplay) {
      setLoadingVoice(false);
      setIsSpeaking(false);
      setAudioBlocked(true);
      pendingSpeakRef.current = { text: cleaned, lang, ml: optionalMl };
      return 'blocked';
    }

    if (waitForTail) {
      await waitForAudioTimelineTail(tl, token);
    }
    return 'played';
  };

  const speakOnce = async (
    text: string,
    lang: string,
    token: number,
    optionalMl?: string,
  ): Promise<void> => {
    const cleaned = text.trim();
    if (!cleaned || speakTokenRef.current !== token) return;
    const speakableFull = cleanTextForSpeech(cleaned, lang, 3600) || cleaned;
    const chunks = splitIntoSpeechChunks(speakableFull, 150);
    const speedOpt = resolveVoiceSpeed(voiceSpeedRef.current);
    activeSpeechInfoRef.current = {
      fullText: cleaned,
      lang,
      ml: optionalMl,
      chunks,
      currentChunkIndex: 0,
      startedAtMs: Date.now(),
      estimatedDurationMs: Math.max(2500, Math.round((speakableFull.length * 60) / speedOpt.value)),
    };
    const model = resolveVoiceModel(selectedVoiceIdRef.current);

    if (model.engine === 'browser') {
      setVoiceSource('browser');
      await speakWithBrowserFallback(cleaned, lang, token);
      return;
    }

    const segments = splitSpeechSegments(speakableFull, 240, 380);
    const sharedTimeline = createAudioTimeline(speedOpt.audioPlaybackRate);
    let skipSpeakFallback = false;

    for (let idx = 0; idx < segments.length; idx++) {
      if (speakTokenRef.current !== token) return;
      const segText = segments[idx]!;
      const segCacheKey = `${model.id}|${lang}|${speedOpt.value}|${segText}`;
      const isLast = idx === segments.length - 1;

      // 1. Instant client-side PCM cache hit (<10ms) — schedules seamlessly onto sharedTimeline
      const cachedPcm = clientPcmCacheRef.current.get(segCacheKey);
      if (cachedPcm) {
        setVoiceNote('');
        setVoiceSource('gemini');
        const played = await playPcmBase64Gapless(
          cachedPcm.pcmBase64,
          cachedPcm.sampleRate,
          token,
          { text: cleaned, lang, ml: optionalMl },
          sharedTimeline,
          false,
        );
        if (!played || speakTokenRef.current !== token) {
          if (sharedTimeline.started) await waitForAudioTimelineTail(sharedTimeline, token);
          return;
        }
        if (isLast) {
          await waitForAudioTimelineTail(sharedTimeline, token);
          return;
        }
        continue;
      }

      // 2. Primary path: pipelined live Gemini streaming PCM (prefetch next segment while current plays!)
      if (!sharedTimeline.started) setLoadingVoice(true);
      let outcome: 'played' | 'blocked' | 'rate_limited' | 'server_fallback' | 'fallback' = 'fallback';
      try {
        outcome = await streamGeminiPcm(
          segText,
          lang,
          model.id,
          segCacheKey,
          token,
          optionalMl,
          sharedTimeline,
          false,
        );
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError' || speakTokenRef.current !== token) {
          setLoadingVoice(false);
          if (sharedTimeline.started) await waitForAudioTimelineTail(sharedTimeline, token);
          return;
        }
      }

      if (speakTokenRef.current !== token) return;
      if (outcome === 'blocked') {
        if (sharedTimeline.started) await waitForAudioTimelineTail(sharedTimeline, token);
        return;
      }

      if (outcome === 'played') {
        if (isLast) {
          await waitForAudioTimelineTail(sharedTimeline, token);
          return;
        }
        continue;
      }

      skipSpeakFallback = outcome === 'rate_limited' || outcome === 'server_fallback';

      // Wait for any previously buffered WebAudio segments to finish before fallback takes over
      if (sharedTimeline.started) {
        await waitForAudioTimelineTail(sharedTimeline, token);
        if (speakTokenRef.current !== token) return;
      }

      const remainingText = segments.slice(idx).join(' ');

      // 3. Secondary Gemini path: WAV via /api/tts/speak (only on SSE transport failure)
      if (!skipSpeakFallback) {
        const wavCacheKey = `${model.id}|${lang}|${speedOpt.value}|${remainingText}`;
        const clientCached = clientTtsCacheRef.current.get(wavCacheKey);
        if (clientCached) {
          setVoiceNote('');
          setVoiceSource('gemini');
          await playWavWithLipSync(clientCached, token, {
            text: cleaned,
            lang,
            ml: optionalMl,
          });
          return;
        }

        const abortCtrl = new AbortController();
        ttsAbortRef.current = abortCtrl;
        const timeoutId = window.setTimeout(() => abortCtrl.abort(), 9000);
        try {
          const wavRes = await authFetch('/api/tts/speak', {
            method: 'POST',
            signal: abortCtrl.signal,
            body: JSON.stringify({
              text: remainingText,
              language: lang,
              voiceId: model.id,
              speed: speedOpt.value,
              subjectLanguageClass: isLanguageImmersion,
            }),
          });
          window.clearTimeout(timeoutId);
          if (ttsAbortRef.current === abortCtrl) ttsAbortRef.current = null;
          if (wavRes.ok && speakTokenRef.current === token) {
            const wavData = await wavRes.json();
            if (typeof wavData.audioBase64 === 'string' && wavData.audioBase64) {
              if (clientTtsCacheRef.current.size >= 36) {
                const oldest = clientTtsCacheRef.current.keys().next().value;
                if (oldest) clientTtsCacheRef.current.delete(oldest);
              }
              clientTtsCacheRef.current.set(wavCacheKey, wavData.audioBase64);
              setLoadingVoice(false);
              setVoiceNote('');
              setVoiceSource('gemini');
              await playWavWithLipSync(wavData.audioBase64, token, {
                text: cleaned,
                lang,
                ml: optionalMl,
              });
              return;
            }
            if (typeof wavData.notice === 'string' && wavData.notice) {
              setVoiceNote(wavData.notice);
            }
          }
        } catch (err) {
          window.clearTimeout(timeoutId);
          if (ttsAbortRef.current === abortCtrl) ttsAbortRef.current = null;
          if (speakTokenRef.current !== token) {
            setLoadingVoice(false);
            return;
          }
          if ((err as { name?: string })?.name !== 'AbortError') {
            // Fall through to browser speech fallback
          }
        }
      }

      if (speakTokenRef.current !== token) return;
      setLoadingVoice(false);
      setVoiceSource('browser');
      await speakWithBrowserFallback(remainingText, lang, token);
      return;
    }

    if (sharedTimeline.started) {
      await waitForAudioTimelineTail(sharedTimeline, token);
    }
  };

  const speakText = async (
    text: string,
    lang: string = lessonTtsLang,
    optionalMalayalamText?: string,
    bypassMute = false,
  ) => {
    if (!voiceEnabledRef.current && !bypassMute) return;
    if (bypassMute) primeAudio();
    stopSpeaking();
    const token = speakTokenRef.current;

    await speakOnce(text, lang, token, optionalMalayalamText);

    if (
      lang.toLowerCase().startsWith('en') &&
      !isLanguageImmersion &&
      malayalamAllowed &&
      malayalamVoiceover &&
      optionalMalayalamText?.trim() &&
      speakTokenRef.current === token
    ) {
      await speakOnce(optionalMalayalamText, 'ml-IN', token);
    }
  };

  const handlePreviewVoice = () => {
    primeAudio();
    setAudioBlocked(false);
    pendingSpeakRef.current = null;
    if (subjectLang) {
      void speakText(subjectLang.sampleVoice(studentName, teacherName), lessonTtsLang, undefined, true);
      return;
    }
    const sample =
      malayalamVoiceover && malayalamAllowed
        ? `Hello ${studentName}! I am ${teacherName}. Let's enjoy learning ${activeChapter.subject} together step by step.`
        : `Hello ${studentName}! I am ${teacherName}, your ${activeChapter.subject} teacher. Let's learn today's lesson together step by step.`;
    const mlSample =
      malayalamVoiceover && malayalamAllowed
        ? `നമസ്കാരം ${studentName}! നമുക്ക് ഇത് വളരെ എളുപ്പത്തിൽ ഒരുമിച്ച് പഠിക്കാം.`
        : undefined;
    void speakText(sample, 'en-IN', mlSample, true);
  };

  // Sync speaker output device (HTMLAudioElement setSinkId where supported by desktop Chromium/WebView2)
  useEffect(() => {
    const el = htmlAudioRef.current as (HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }) | null;
    if (el?.setSinkId && desktopPrefs.speakerDeviceId) {
      el.setSinkId(desktopPrefs.speakerDeviceId).catch(() => {});
    }
  }, [desktopPrefs.speakerDeviceId]);

  // Smooth live meter sampling for Question Mode waveform when teacher speaks
  useEffect(() => {
    if (!questionModeActive || (!isSpeaking && questionStatus !== 'answering' && questionStatus !== 'acknowledging')) {
      setTeacherSpeechUiLevel(0);
      return;
    }
    const timer = window.setInterval(() => {
      setTeacherSpeechUiLevel(speechLevelRef.current);
    }, 60);
    return () => window.clearInterval(timer);
  }, [questionModeActive, isSpeaking, questionStatus]);

  // Desktop Fullscreen listener
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const updateDesktopPrefs = (next: DesktopPreferences) => {
    setDesktopPrefs(next);
    saveDesktopPreferences(next);
  };

  const toggleFullscreen = () => {
    if (isTauriDesktop()) {
      void invokeTauri('toggle_fullscreen');
    }
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const stopMicStream = () => {
    cancelAnimationFrame(micRafRef.current);
    micRafRef.current = 0;
    micVoiceHoldMsRef.current = 0;
    setMicLevel(0);
    if (micStreamRef.current) {
      for (const track of micStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      micStreamRef.current = null;
    }
  };

  const stopQuestionListening = () => {
    if (questionRecRef.current) {
      try {
        questionRecRef.current.stop();
      } catch {
        // ignore
      }
      questionRecRef.current = null;
    }
    if (!handsFreeInterrupt) {
      stopMicStream();
    }
  };

  const startMicMonitor = async (enableHandsFreeBargeIn: boolean) => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicPermissionError('Microphone access is not available in this browser.');
      return false;
    }
    try {
      stopMicStream();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          ...(desktopPrefs.micDeviceId ? { deviceId: { ideal: desktopPrefs.micDeviceId } } : {}),
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      micStreamRef.current = stream;
      setMicPermissionError('');

      const AudioContextCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current && AudioContextCtor) {
        audioCtxRef.current = new AudioContextCtor();
      }
      const ctx = audioCtxRef.current;
      if (!ctx) return true;
      if (ctx.state === 'suspended') await ctx.resume().catch(() => {});

      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.7;
      src.connect(analyser); // Never connect mic source to ctx.destination (prevents feedback loop)
      const buf = new Uint8Array(analyser.frequencyBinCount);
      let lastTick = performance.now();

      const tick = (now: number) => {
        if (!micStreamRef.current) return;
        const dt = Math.max(0, now - lastTick);
        lastTick = now;
        analyser.getByteTimeDomainData(buf);
        let sumSq = 0;
        for (let i = 0; i < buf.length; i++) {
          const norm = (buf[i]! - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.min(1, Math.sqrt(sumSq / buf.length) * 3.5);
        setMicLevel(rms);

        // Echo-safe hands-free voice interruption (only when explicitly enabled by user)
        if (
          enableHandsFreeBargeIn &&
          !questionModeActiveRef.current &&
          Date.now() - lastSpokeEndedAtRef.current > 320
        ) {
          // Require stronger near-field energy while teacher audio is active to ignore room echo
          const threshold = isSpeakingRef.current ? 0.24 : 0.14;
          if (rms >= threshold) {
            micVoiceHoldMsRef.current += dt;
            if (micVoiceHoldMsRef.current >= 280) {
              micVoiceHoldMsRef.current = 0;
              void handleRaiseHand();
              return;
            }
          } else {
            micVoiceHoldMsRef.current = Math.max(0, micVoiceHoldMsRef.current - dt * 1.5);
          }
        }
        micRafRef.current = requestAnimationFrame(tick);
      };
      micRafRef.current = requestAnimationFrame(tick);
      return true;
    } catch {
      setMicPermissionError(
        'Microphone permission was denied or blocked. You can still type your question below.',
      );
      return false;
    }
  };

  useEffect(() => {
    return () => {
      stopMicStream();
      if (questionRecRef.current) {
        try {
          questionRecRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const handleToggleHandsFreeInterrupt = async () => {
    if (handsFreeInterrupt) {
      setHandsFreeInterrupt(false);
      if (!questionModeActive) stopMicStream();
      return;
    }
    const ok = await startMicMonitor(true);
    if (ok) {
      setHandsFreeInterrupt(true);
    }
  };

  const buildPausedSnapshot = (): PausedLessonSnapshot => {
    const info = activeSpeechInfoRef.current;
    const chunks = info.chunks.length > 0 ? info.chunks : [];
    let pausedIdx = info.currentChunkIndex;
    if (chunks.length > 1 && info.estimatedDurationMs > 0 && info.startedAtMs > 0) {
      const elapsedRatio = Math.min(
        0.95,
        Math.max(0, (Date.now() - info.startedAtMs) / info.estimatedDurationMs),
      );
      const timeIdx = Math.floor(elapsedRatio * chunks.length);
      pausedIdx = Math.max(pausedIdx, timeIdx);
    }
    pausedIdx = Math.min(Math.max(0, pausedIdx), Math.max(0, chunks.length - 1));
    const remainingSpeechText = chunks.slice(pausedIdx).join(' ').trim();
    const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
    const lastText = lastAssistant?.messageEn || info.fullText || '';
    const questionMatch = lastText.match(/[^.!?\n]+\?$/);
    const unfinishedQuestion = questionMatch ? questionMatch[0].trim() : '';

    return {
      grade: 'Grade 5',
      subject: activeChapter.subject || 'Mathematics',
      chapterId: activeChapter.id,
      chapterNumber: activeChapter.chapterNumber,
      chapterTitle: activeChapter.title,
      topic: LESSON_STEPS.find((s) => s.step === activeStep)?.label ?? activeChapter.title,
      lessonStep: activeStep,
      learningObjective: activeChapter.learningObjectives[0] ?? activeChapter.summary,
      currentExplanation: lastText,
      spokenChunks: chunks,
      pausedChunkIndex: pausedIdx,
      remainingSpeechText,
      blackboardLines: [...blackboardLines],
      unfinishedQuestion,
      progressPct: chProgress?.completionPct ?? Math.round((activeStep / 10) * 100),
    };
  };

  const startQuestionListening = async () => {
    // Ensure teacher stops speaking completely BEFORE mic listens (no self-triggering)
    stopSpeaking();
    setMicPermissionError('');
    setInterimSpeech('');
    setQuestionStatus('listening');

    const SpeechRec =
      (window as unknown as Record<string, new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: (e: {
          results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
        }) => void;
        onerror: (e: { error?: string }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      }>)['SpeechRecognition'] ||
      (window as unknown as Record<string, new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: (e: {
          results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
        }) => void;
        onerror: (e: { error?: string }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      }>)['webkitSpeechRecognition'];

    const micOk = await startMicMonitor(false);
    if (!micOk) {
      setQuestionStatus('completed');
      return;
    }

    if (!SpeechRec) {
      setMicPermissionError(
        'Voice-to-text is not supported in this browser. Type your question below.',
      );
      setQuestionStatus('completed');
      return;
    }

    try {
      if (questionRecRef.current) {
        questionRecRef.current.stop();
        questionRecRef.current = null;
      }
      const rec = new SpeechRec();
      rec.lang = subjectLang ? lessonSpeechRecLang : showMalayalam ? 'ml-IN' : 'en-IN';
      rec.interimResults = true;
      rec.continuous = false;

      let submitted = false;
      rec.onresult = (event) => {
        let finalStr = '';
        let interimStr = '';
        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res?.[0]?.transcript ?? '';
          if (res?.isFinal) finalStr += text;
          else interimStr += text;
        }
        if (interimStr) setInterimSpeech(interimStr.trim());
        if (finalStr.trim() && !submitted) {
          const clean = finalStr.trim();
          // Ignore short background cough/noise pops (< 2 chars)
          if (clean.length < 2) return;
          submitted = true;
          setRecognizedSpeech(clean);
          setInterimSpeech('');
          try {
            rec.stop();
          } catch {
            // ignore
          }
          void submitQuestionTurn(clean, 'doubt');
        }
      };
      rec.onerror = (evt) => {
        if (evt?.error === 'not-allowed' || evt?.error === 'service-not-allowed') {
          setMicPermissionError(
            'Microphone access was denied. Allow mic access or type your question below.',
          );
        } else if (evt?.error && evt.error !== 'no-speech' && evt.error !== 'aborted') {
          setMicPermissionError('Could not hear clearly. Try Speak again or type your question below.');
        }
        setQuestionStatus((prev) => (prev === 'listening' ? 'completed' : prev));
      };
      rec.onend = () => {
        questionRecRef.current = null;
        if (!submitted) {
          setQuestionStatus((prev) => (prev === 'listening' ? 'completed' : prev));
        }
      };
      questionRecRef.current = rec;
      rec.start();
    } catch {
      setMicPermissionError('Unable to start speech recognition. Please type your question below.');
      setQuestionStatus('completed');
    }
  };

  const handleRaiseHand = async () => {
    primeAudio();
    setStartChoicePending(false);
    const snapshot = buildPausedSnapshot();
    stopSpeaking();
    streamAbortRef.current?.abort();

    setPausedLesson(snapshot);
    saveLessonRecoverySnapshot(snapshot);
    setQuestionModeActive(true);
    setBoardFullscreenOpen(false);
    clearWritingTimer();
    setIsTeacherWriting(false);
    setQuestionStatus('acknowledging');
    setRecognizedSpeech('');
    setInterimSpeech('');
    setMicPermissionError('');
    setPreviousDoubts([]);
    setDoubtAttemptCount(0);
    setLastDoubtAnswer('');
    setLastDoubtConcept(snapshot.topic);
    questionStartedAtRef.current = Date.now();
    doubtLoggedRef.current = false;
    setExpression('encouraging');

    const ackLine = subjectLang
      ? subjectLang.raiseHandAck(studentName)
      : `Yes, ${studentName}! I am listening. What would you like to ask?`;
    if (voiceEnabledRef.current) {
      await speakText(ackLine, lessonTtsLang, undefined, true);
    }
    if (questionModeActiveRef.current) {
      await startQuestionListening();
    }
  };

  const submitQuestionTurn = async (
    questionText: string,
    intentHint: 'doubt' | 'repeat' | 'example' | 'homework' | 'confirm_understood' | 'resume' = 'doubt',
    forceMalayalam = false,
  ) => {
    const clean = questionText.trim();
    if (!clean || loadingChat) return;
    stopQuestionListening();
    setManualQuestion('');
    setRecognizedSpeech(clean);
    setQuestionStatus('processing');

    const nextAttempt = doubtAttemptCount + 1;
    const nextDoubts = [...previousDoubts, clean].slice(-10);
    setDoubtAttemptCount(nextAttempt);
    setPreviousDoubts(nextDoubts);
    stickToBottomRef.current = true;

    const replyData = await streamTutorTurn({
      chapter: activeChapter,
      message: clean,
      forceMalayalam,
      lessonStep: pausedLesson?.lessonStep ?? activeStep,
      questionMode: {
        active: true,
        pausedExplanation: pausedLesson?.currentExplanation ?? '',
        pausedTopic: pausedLesson?.topic ?? activeChapter.title,
        pausedStep: pausedLesson?.lessonStep ?? activeStep,
        previousDoubts: nextDoubts,
        attemptCount: nextAttempt,
        intentHint,
      },
      onSpeechStart: () => {
        if (questionModeActiveRef.current) setQuestionStatus('answering');
      },
      onSpeechEnd: () => {
        if (questionModeActiveRef.current) {
          setQuestionStatus(
            intentHint === 'confirm_understood' ? 'ready_to_resume' : 'completed',
          );
        }
      },
    });

    if (replyData) {
      const fullAns = replyData.followUpQuestion
        ? `${replyData.replyEn}\n\n${replyData.followUpQuestion}`
        : replyData.replyEn;
      setLastDoubtAnswer(fullAns);
      if (replyData.doubtMeta?.confusedConcept) {
        setLastDoubtConcept(replyData.doubtMeta.confusedConcept);
      }
      if (!voiceEnabledRef.current && questionModeActiveRef.current) {
        setQuestionStatus(
          replyData.doubtMeta?.suggestedCheck === 'ready_to_resume' ||
            intentHint === 'confirm_understood'
            ? 'ready_to_resume'
            : 'completed',
        );
      }
    } else if (questionModeActiveRef.current) {
      setQuestionStatus('completed');
    }
  };

  const logDoubtResolution = (understood: boolean) => {
    if (doubtLoggedRef.current || previousDoubts.length === 0) return;
    doubtLoggedRef.current = true;
    const secs = questionStartedAtRef.current
      ? Math.max(1, Math.round((Date.now() - questionStartedAtRef.current) / 1000))
      : 0;
    void authFetch('/api/analytics/doubt', {
      method: 'POST',
      body: JSON.stringify({
        chapterId: activeChapter.id,
        concept: lastDoubtConcept || pausedLesson?.topic || activeChapter.title,
        resolutionSeconds: secs,
        understood,
        repeatCount: Math.max(1, doubtAttemptCount),
      }),
    }).catch(() => {});
  };

  const handleRepeatExplanation = () => {
    primeAudio();
    const toRepeat =
      lastDoubtAnswer ||
      pausedLesson?.currentExplanation ||
      `We are learning Chapter ${activeChapter.chapterNumber}: ${activeChapter.title}.`;
    setQuestionStatus('answering');
    void speakText(toRepeat, lessonTtsLang, undefined, true).then(() => {
      if (questionModeActiveRef.current) setQuestionStatus('completed');
    });
  };

  const handleEndQuestion = () => {
    stopQuestionListening();
    stopSpeaking();
    logDoubtResolution(true);
    setQuestionStatus('ready_to_resume');
    if (voiceEnabledRef.current) {
      void speakText(
        subjectLang ? subjectLang.readyToResume : 'Are you ready to continue our lesson?',
        lessonTtsLang,
        undefined,
      );
    }
  };

  const handleResumeLesson = () => {
    primeAudio();
    stopQuestionListening();
    stopSpeaking();
    logDoubtResolution(true);

    const snapshot = pausedLesson;
    setQuestionModeActive(false);
    setPausedLesson(null);
    saveLessonRecoverySnapshot(null);
    setExpression('pointing');

    if (snapshot) {
      setActiveStep(snapshot.lessonStep);
      if (snapshot.blackboardLines.length > 0) {
        setBlackboardLines(snapshot.blackboardLines);
      }
      if (voiceEnabledRef.current) {
        const resumeLine = subjectLang
          ? subjectLang.resumeLine(
              studentName,
              snapshot.lessonStep,
              snapshot.unfinishedQuestion || snapshot.topic,
              snapshot.remainingSpeechText || '',
            )
          : snapshot.remainingSpeechText
            ? `Great! Let's continue right from where we paused. ${snapshot.remainingSpeechText}`
            : `Welcome back, ${studentName}! Continuing Step ${snapshot.lessonStep}: ${snapshot.unfinishedQuestion || snapshot.topic}.`;
        void speakText(resumeLine, lessonTtsLang, undefined, true);
      }
    }
  };

  // Global keyboard shortcuts (Ctrl+Shift+H Raise Hand, Ctrl+Shift+M Toggle Floating Meera, Ctrl+Shift+L Fullscreen)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (matchesKeyboardShortcut(e, desktopPrefs.shortcuts.raiseHand)) {
        e.preventDefault();
        if (!startChoicePending && !questionModeActive) void handleRaiseHand();
      } else if (matchesKeyboardShortcut(e, desktopPrefs.shortcuts.toggleAssistant)) {
        e.preventDefault();
        updateDesktopPrefs({
          ...desktopPrefs,
          floatingAssistantVisible: !desktopPrefs.floatingAssistantVisible,
        });
      } else if (matchesKeyboardShortcut(e, desktopPrefs.shortcuts.toggleClassroom)) {
        e.preventDefault();
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    let unlistenRaise: (() => void) | null = null;
    void listenTauriEvent('desktop-raise-hand', () => {
      if (!questionModeActiveRef.current) void handleRaiseHand();
    }).then((fn) => {
      unlistenRaise = fn;
    });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      unlistenRaise?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [desktopPrefs, startChoicePending, questionModeActive]);

  // Archive / Clear Chat / New Chat (select chapter to re-study) handlers
  const loadArchives = async () => {
    setLoadingArchives(true);
    setArchiveError('');
    try {
      const res = await authFetch('/api/chat/archives');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load archived chats.');
      setArchives(Array.isArray(data.archives) ? data.archives : []);
    } catch (err) {
      setArchiveError(err instanceof Error ? err.message : 'Unable to load archives.');
    } finally {
      setLoadingArchives(false);
    }
  };

  const handleOpenArchiveModal = () => {
    setArchiveModalOpen(true);
    void loadArchives();
  };

  const handleArchiveCurrentChat = async () => {
    setArchivingChat(true);
    setArchiveError('');
    try {
      const res = await authFetch(`/api/chat/${activeChapter.id}/archive`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not archive chat.');
      if (data.archived) {
        setArchives((prev) => [data.archived, ...prev]);
      }
      stopSpeaking();
      setMessages([]);
      setPendingHistory([]);
      setStartChoicePending(true);
      setQuestionModeActive(false);
      setPausedLesson(null);
    } catch (err) {
      setArchiveError(err instanceof Error ? err.message : 'Archive failed.');
    } finally {
      setArchivingChat(false);
    }
  };

  const handleRestoreArchive = async (arch: ArchivedChatRow) => {
    setArchiveError('');
    try {
      const res = await authFetch(`/api/chat/archives/${arch.id}/restore`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not restore archived chat.');
      setArchiveModalOpen(false);
      const targetChapter = chapters.find((c) => c.id === data.chapterId);
      if (targetChapter && targetChapter.id !== activeChapter.id) {
        onSelectChapter(targetChapter);
      } else {
        setMessages(Array.isArray(data.messages) ? data.messages : arch.messages);
        setActiveStep(Number(data.step || arch.step || 1));
        setStartChoicePending(false);
        setQuestionModeActive(false);
        requestAnimationFrame(() => scrollChatToBottom(true));
      }
    } catch (err) {
      setArchiveError(err instanceof Error ? err.message : 'Could not restore archive.');
    }
  };

  const handleDeleteArchive = async (archiveId: string) => {
    setArchiveError('');
    try {
      const res = await authFetch(`/api/chat/archives/${archiveId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setArchives((prev) => prev.filter((a) => a.id !== archiveId));
      }
    } catch {
      setArchiveError('Unable to delete archive right now.');
    }
  };

  const handleConfirmClearChat = async () => {
    setClearingChat(true);
    setConfirmClearOpen(false);
    stopSpeaking();
    stopQuestionListening();
    streamAbortRef.current?.abort();
    try {
      await authFetch(`/api/chat/${activeChapter.id}?resetStep=false`, {
        method: 'DELETE',
      });
    } catch {
      // clear UI even if network hiccups
    } finally {
      setClearingChat(false);
    }
    setMessages([]);
    setPendingHistory([]);
    setQuestionModeActive(false);
    setPausedLesson(null);
    saveLessonRecoverySnapshot(null);
    setStartChoicePending(true);
  };

  const handleSelectChapterToRestudy = async (chapter: TextbookChapter) => {
    setRestartingChapter(true);
    setNewChatModalOpen(false);
    primeAudio();
    stopSpeaking();
    stopQuestionListening();
    streamAbortRef.current?.abort();

    try {
      await authFetch(`/api/chat/${chapter.id}`, { method: 'DELETE' });
      onProgressUpdated();
    } catch {
      // continue smoothly
    } finally {
      setRestartingChapter(false);
    }

    if (chapter.id !== activeChapter.id) {
      onSelectChapter(chapter);
      return;
    }

    // Re-studying current chapter directly from Step 1
    setActiveStep(1);
    setHighestUnlockedStep(1);
    setVerifiedSteps([]);
    setMasteryGateNote('');
    setMessages([]);
    setPendingHistory([]);
    setStartChoicePending(false);
    setQuestionModeActive(false);
    setPausedLesson(null);
    saveLessonRecoverySnapshot(null);
    stickToBottomRef.current = true;
    setBlackboardLines([
      `Ch. ${chapter.chapterNumber}: ${chapter.title}`,
      `Pages ${chapter.startPage}–${chapter.endPage}`,
      ...(chapter.workedExamples[0]?.steps.slice(0, 3) ?? chapter.learningObjectives.slice(0, 2)),
    ]);

    const restartLang = getSubjectLanguage(chapter.subject);
    const lessonGoals = chapter.learningObjectives.slice(0, 3).join('; ');
    const openingPrompt = restartLang
      ? `Greet ${studentName} warmly ENTIRELY in ${restartLang.englishName} (${restartLang.nativeName}, ${restartLang.scriptName} script) to re-study ${chapter.subject} Chapter ${chapter.chapterNumber}: "${chapter.title}" (Pages ${chapter.startPage}–${chapter.endPage}). Briefly introduce what this chapter covers (${chapter.summary}), brief ${studentName} on today's Step 1 lesson (${lessonGoals || 'core concepts'}), write 3 crisp overview points on the blackboard in ${restartLang.englishName}, and ask one friendly warm-up question in ${restartLang.englishName}. Do NOT speak English.`
      : `Greet ${studentName} warmly in English to re-study ${chapter.subject} Chapter ${chapter.chapterNumber}: "${chapter.title}" (Pages ${chapter.startPage}–${chapter.endPage}), briefly introduce what this chapter covers (${chapter.summary}), brief ${studentName} on today's Step 1 lesson (${lessonGoals || 'core concepts and Indian examples'}), write 3 crisp overview points on the blackboard, and ask one friendly warm-up question!`;
    await streamTutorTurn({
      chapter,
      message: openingPrompt,
      forceMalayalam: false,
      lessonStep: 1,
      isAutoStart: true,
    });
  };

  const streamTutorTurn = async (params: {
    chapter: TextbookChapter;
    message: string;
    forceMalayalam: boolean;
    lessonStep: number;
    isAutoStart?: boolean;
    checkUnderstanding?: boolean;
    doubtSession?: boolean;
    remedialTopics?: string[];
    questionMode?: {
      active: boolean;
      pausedExplanation?: string;
      pausedTopic?: string;
      pausedStep?: number;
      previousDoubts?: string[];
      attemptCount?: number;
      intentHint?: 'doubt' | 'repeat' | 'example' | 'homework' | 'confirm_understood' | 'resume';
    };
    onSpeechStart?: () => void;
    onSpeechEnd?: () => void;
    photo?: { base64: string; mimeType: 'image/png' | 'image/jpeg' | 'image/webp'; name: string } | null;
    signal?: AbortSignal;
  }): Promise<{
    replyEn: string;
    replyMl?: string;
    blackboardSteps?: string[];
    followUpQuestion?: string;
    expression?: string;
    doubtMeta?: DoubtMeta;
    lessonMastery?: LessonMasteryMeta;
  } | null> => {
    const {
      chapter,
      message,
      forceMalayalam,
      lessonStep,
      isAutoStart = false,
      checkUnderstanding = false,
      doubtSession = false,
      remedialTopics: activeRemedialTopics,
      questionMode,
      onSpeechStart,
      onSpeechEnd,
      photo = null,
      signal,
    } = params;

    setErrorMsg('');
    setLoadingChat(true);
    setExpression(isAutoStart ? 'welcoming' : 'explaining');
    let wroteNewBoardContent = false;
    if (!questionMode?.active && !examModeOpen) {
      clearWritingTimer();
      setIsTeacherWriting(true);
      if (
        autoOpenBoardOnWrite &&
        (/blackboard|board|write step/i.test(message) || lessonStep === 4)
      ) {
        setBoardFullscreenOpen(true);
      }
    }

    const streamId = `stream-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const placeholderTurn: ChatMessageRow = {
      id: streamId,
      role: 'assistant',
      messageEn: '',
      messageMl: '',
      blackboardSteps: [],
    };
    if (isAutoStart) {
      setMessages([placeholderTurn]);
    } else {
      const userTurn: ChatMessageRow = {
        role: 'user',
        messageEn: photo ? `[Photo: ${photo.name}]\n${message}` : message,
        messageMl: '',
        blackboardSteps: [],
      };
      setMessages((prev) => [...prev, userTurn, placeholderTurn]);
    }

    let resolvedResult: {
      replyEn: string;
      replyMl?: string;
      blackboardSteps?: string[];
      followUpQuestion?: string;
      expression?: string;
      doubtMeta?: DoubtMeta;
      lessonMastery?: LessonMasteryMeta;
    } | null = null;

    const applyFinalReply = (data: {
      replyEn?: string;
      replyMl?: string;
      blackboardSteps?: string[];
      followUpQuestion?: string;
      expression?: string;
      doubtMeta?: DoubtMeta;
      lessonMastery?: LessonMasteryMeta;
    }) => {
      const replyEn = data.replyEn ?? '';
      const fullReply = data.followUpQuestion ? `${replyEn}\n\n${data.followUpQuestion}` : replyEn;
      resolvedResult = {
        replyEn,
        replyMl: data.replyMl,
        blackboardSteps: data.blackboardSteps,
        followUpQuestion: data.followUpQuestion,
        expression: data.expression,
        doubtMeta: data.doubtMeta,
        lessonMastery: data.lessonMastery,
      };
      setMessages((prev) =>
        prev.map((m) =>
          m.id === streamId
            ? {
                ...m,
                messageEn: fullReply,
                messageMl: data.replyMl ?? '',
                blackboardSteps: Array.isArray(data.blackboardSteps) ? data.blackboardSteps : [],
              }
            : m,
        ),
      );
      if (Array.isArray(data.blackboardSteps) && data.blackboardSteps.length > 0) {
        wroteNewBoardContent = true;
        setBlackboardLines(data.blackboardSteps);
        setActiveTab('scratchpad');
        setBoardWriteCycle((c) => c + 1);
        clearWritingTimer();
        setIsTeacherWriting(true);
        writingTimerRef.current = window.setTimeout(() => {
          setIsTeacherWriting(false);
          writingTimerRef.current = null;
        }, 2400);
        if (autoOpenBoardOnWrite && !questionMode?.active && !examModeOpen) {
          setBoardFullscreenOpen(true);
        }
      }
      const targetChapterLang = getSubjectLanguage(chapter.subject);
      if (data.replyMl && !targetChapterLang) setShowMalayalam(true);
      setExpression((data.expression as TeacherExpression) || 'pointing');
      if (!isAutoStart && data.lessonMastery?.understood && data.lessonMastery?.readyForNextStep) {
        setVerifiedSteps((prev) => (prev.includes(lessonStep) ? prev : [...prev, lessonStep]));
        const nextUnlock = Math.min(10, lessonStep + 1);
        setHighestUnlockedStep((prev) => Math.max(prev, nextUnlock));
        if (lessonStep < 10) {
          setMasteryGateNote(
            `${teacherName} verified you understand Step ${lessonStep}! You can start Step ${nextUnlock} whenever you are ready.`,
          );
        } else {
          setMasteryGateNote(`${teacherName} confirmed you mastered all 10 steps of this chapter!`);
        }
      } else if (!isAutoStart && checkUnderstanding && data.lessonMastery && !data.lessonMastery.understood) {
        setMasteryGateNote(
          data.lessonMastery.feedbackNote ||
            `Answer ${teacherName}'s quick check question first before starting the next lesson.`,
        );
      }
      if (fullReply && voiceEnabledRef.current) {
        onSpeechStart?.();
        void speakText(
          fullReply,
          targetChapterLang ? targetChapterLang.ttsCode : 'en-IN',
          targetChapterLang ? undefined : data.replyMl,
        ).finally(() => {
          onSpeechEnd?.();
        });
      }
    };

    try {
      const res = await authFetch('/api/tutor/chat/stream', {
        method: 'POST',
        signal,
        body: JSON.stringify({
          chapterId: chapter.id,
          message,
          requestMalayalam: forceMalayalam,
          lessonStep,
          isAutoStart,
          ...(checkUnderstanding ? { checkUnderstanding: true } : {}),
          ...(doubtSession ? { doubtSession: true } : {}),
          ...(activeRemedialTopics && activeRemedialTopics.length > 0
            ? { remedialTopics: activeRemedialTopics }
            : {}),
          ...(questionMode ? { questionMode } : {}),
          ...(photo
            ? { imageBase64: photo.base64, imageMimeType: photo.mimeType }
            : {}),
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !res.body || !contentType.includes('text/event-stream')) {
        const fallbackRes = await authFetch('/api/tutor/chat', {
          method: 'POST',
          signal,
          body: JSON.stringify({
            chapterId: chapter.id,
            message,
            requestMalayalam: forceMalayalam,
            lessonStep,
            isAutoStart,
            ...(checkUnderstanding ? { checkUnderstanding: true } : {}),
            ...(doubtSession ? { doubtSession: true } : {}),
            ...(activeRemedialTopics && activeRemedialTopics.length > 0
              ? { remedialTopics: activeRemedialTopics }
              : {}),
            ...(questionMode ? { questionMode } : {}),
            ...(photo
              ? { imageBase64: photo.base64, imageMimeType: photo.mimeType }
              : {}),
          }),
        });
        const data = await fallbackRes.json();
        if (!fallbackRes.ok) {
          throw new Error(data.error || 'Could not reach your teacher right now.');
        }
        applyFinalReply(data);
        return resolvedResult;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let streamedText = '';
      let receivedDone = false;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';

        for (const frame of frames) {
          const lines = frame.split('\n');
          let eventName = 'message';
          let dataLine = '';
          for (const line of lines) {
            if (line.startsWith('event:')) eventName = line.slice(6).trim();
            else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
          }
          if (!dataLine) continue;
          const payload = JSON.parse(dataLine);
          if (eventName === 'token' && typeof payload.text === 'string') {
            streamedText += payload.text;
            const snapshot = streamedText;
            setMessages((prev) =>
              prev.map((m) => (m.id === streamId ? { ...m, messageEn: snapshot } : m)),
            );
          } else if (eventName === 'done') {
            receivedDone = true;
            applyFinalReply(payload);
          } else if (eventName === 'error') {
            throw new Error(payload.error || 'Stream interrupted.');
          }
        }
      }

      if (!receivedDone && streamedText.trim()) {
        applyFinalReply({ replyEn: streamedText.trim() });
      }
      return resolvedResult;
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return null;
      if (isAutoStart) {
        const chLang = getSubjectLanguage(chapter.subject);
        const fallbackIntro = chLang
          ? chLang.fallbackIntro(
              studentName,
              chapter.chapterNumber,
              chapter.title,
              chapter.startPage,
              chapter.endPage,
              chapter.summary,
            )
          : (() => {
              const prevCh = chapters
                .filter((c) => c.subject.toLowerCase() === chapter.subject.toLowerCase() && c.chapterNumber < chapter.chapterNumber)
                .sort((a, b) => b.chapterNumber - a.chapterNumber)[0];
              const connectionLine = prevCh
                ? ` Building on what we learned in Chapter ${prevCh.chapterNumber} (${prevCh.title}), let us take the next step forward.`
                : '';
              const lessonBrief = chapter.learningObjectives[0]
                ? `In today's lesson, we will start with ${chapter.learningObjectives[0].toLowerCase()}.`
                : `Today we will explore Step ${lessonStep} together step by step.`;
              return `Hello ${studentName}! Welcome to our ${chapter.subject || 'Mathematics'} class on Chapter ${chapter.chapterNumber}: ${chapter.title} (Pages ${chapter.startPage}–${chapter.endPage}).${connectionLine} ${chapter.summary} ${lessonBrief} Are you ready to begin?`;
            })();
        applyFinalReply({
          replyEn: fallbackIntro,
          replyMl: '',
          blackboardSteps: chapter.learningObjectives.slice(0, 3),
          expression: 'welcoming',
        });
        return resolvedResult;
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== streamId || m.messageEn.length > 0));
        setErrorMsg(err instanceof Error ? err.message : 'Unable to send message.');
        setExpression('encouraging');
        return null;
      }
    } finally {
      setLoadingChat(false);
      if (!wroteNewBoardContent) {
        clearWritingTimer();
        setIsTeacherWriting(false);
      }
    }
  };

  const handlePhotoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setErrorMsg('Please attach a PNG, JPG, or WebP photo.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setErrorMsg('Please choose a photo smaller than 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] ?? '' : '';
      if (!base64) return;
      setErrorMsg('');
      setAttachedPhoto({
        base64,
        mimeType: file.type as 'image/png' | 'image/jpeg' | 'image/webp',
        previewUrl: dataUrl,
        name: file.name,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSend = async (customText?: string, forceMalayalam = false) => {
    const raw = (customText ?? input).trim();
    const photo = attachedPhoto;
    const text =
      raw ||
      (photo
        ? subjectLang
          ? `Please read and explain the ${activeChapter.subject} page in this photo step by step ENTIRELY in ${subjectLang.englishName} (${subjectLang.scriptName} script).`
          : 'Please help me read and solve the maths problem in this photo step by step.'
        : '');
    if (!text || loadingChat) return;
    setInput('');
    setAttachedPhoto(null);
    setStartChoicePending(false);
    stickToBottomRef.current = true;
    primeAudio();
    await streamTutorTurn({
      chapter: activeChapter,
      message: text,
      forceMalayalam,
      lessonStep: activeStep,
      doubtSession: activeStep === 6,
      ...(remedialTopics.length > 0 ? { remedialTopics } : {}),
      photo,
    });
  };

  const handleStartDoubtSession = async () => {
    if (loadingChat || startChoicePending) return;
    setExamModeOpen(false);
    setMasteryGateNote('');
    stickToBottomRef.current = true;
    primeAudio();
    await streamTutorTurn({
      chapter: activeChapter,
      message: subjectLang
        ? `Let us hold a doubt-clearing discussion on Chapter ${activeChapter.chapterNumber}: "${activeChapter.title}" ENTIRELY in ${subjectLang.englishName} (${subjectLang.scriptName} script). Ask me: "Before we move forward, let's discuss today's lesson. Do you have any doubts or questions?" in ${subjectLang.englishName} and invite me to share anything unclear.`
        : `Teacher, please start our dedicated doubt-clearing session on Chapter ${activeChapter.chapterNumber}: "${activeChapter.title}". Ask me: "Before we move forward, let's discuss today's lesson. Do you have any doubts or questions?" and invite me to ask anything unclear.`,
      forceMalayalam: false,
      lessonStep: Math.max(activeStep, 6),
      doubtSession: true,
    });
  };

  const handleOpenChapterExam = (weakTopics: string[] = []) => {
    primeAudio();
    stopSpeaking();
    stopQuestionListening();
    setQuestionModeActive(false);
    setBoardFullscreenOpen(false);
    clearWritingTimer();
    setIsTeacherWriting(false);
    setStartChoicePending(false);
    setExamRetestTopics(weakTopics);
    setExamModeOpen(true);
  };

  const handleStartRemedialFromExam = async (weakAreas: string[]) => {
    const cleanTopics = weakAreas.length > 0 ? weakAreas : [activeChapter.title];
    setExamModeOpen(false);
    setRemedialTopics(cleanTopics);
    setActiveStep(8);
    setMasteryGateNote(
      `${teacherName} is re-teaching weak topics (${cleanTopics.join(', ')}) before your retest to reach 80%+.`,
    );
    stickToBottomRef.current = true;
    primeAudio();
    await streamTutorTurn({
      chapter: activeChapter,
      message: subjectLang
        ? `I scored below 80% on the chapter exam in these concepts: ${cleanTopics.join(', ')}. Please gently re-teach ONLY these concepts in ${subjectLang.englishName} (${subjectLang.scriptName} script) with a brand new simple explanation, a relatable real-life example, and one practice question before my retest.`
        : `Teacher, I scored below 80% on the chapter examination and need help on: ${cleanTopics.join(', ')}. Please gently re-teach these weak concepts step by step using simpler language, a fresh real-life example, and one practice question before my retest.`,
      forceMalayalam: false,
      lessonStep: 8,
      remedialTopics: cleanTopics,
    });
  };

  const handleRequestUnderstandingCheck = async () => {
    if (loadingChat || startChoicePending) return;
    const stepLabel = LESSON_STEPS.find((s) => s.step === activeStep)?.label ?? `Step ${activeStep}`;
    setMasteryGateNote('');
    stickToBottomRef.current = true;
    primeAudio();
    await streamTutorTurn({
      chapter: activeChapter,
      message: subjectLang
        ? `I think I understood Step ${activeStep} (${stepLabel}). Please ask me one quick check question in ${subjectLang.englishName} (${subjectLang.scriptName} script) before we start Step ${Math.min(10, activeStep + 1)}.`
        : `Teacher, I think I understood Step ${activeStep} (${stepLabel}). Please ask me one quick check question to make sure before we start Step ${Math.min(10, activeStep + 1)}.`,
      forceMalayalam: false,
      lessonStep: activeStep,
      checkUnderstanding: true,
    });
  };

  const handleAdvanceToNextLesson = async () => {
    if (loadingChat || advancingStep || startChoicePending || activeStep >= 10) return;
    const nextStep = activeStep + 1;
    const canAdvance = verifiedSteps.includes(activeStep) || activeStep < highestUnlockedStep;
    if (!canAdvance) {
      await handleRequestUnderstandingCheck();
      return;
    }

    setAdvancingStep(true);
    setErrorMsg('');
    setMasteryGateNote('');
    try {
      const res = await authFetch('/api/progress/step', {
        method: 'POST',
        body: JSON.stringify({
          chapterId: activeChapter.id,
          stepIndex: nextStep,
          durationMinutes: 3,
          teacherVerified: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMasteryGateNote(
          data.error || `Let's verify Step ${activeStep} with ${teacherName} before starting Step ${nextStep}.`,
        );
        return;
      }

      setHighestUnlockedStep((prev) => Math.max(prev, nextStep));
      setActiveStep(nextStep);
      setExpression(nextStep >= 8 ? 'celebrating' : 'pointing');
      onProgressUpdated();

      if (nextStep === 9) {
        setMasteryGateNote(
          `Great job reaching Step 9! Take the Formal Chapter Examination and score 80%+ to master this chapter.`,
        );
      }

      const nextLabel = LESSON_STEPS.find((s) => s.step === nextStep)?.label ?? `Step ${nextStep}`;
      stickToBottomRef.current = true;
      primeAudio();
      await streamTutorTurn({
        chapter: activeChapter,
        message:
          nextStep === 6
            ? subjectLang
              ? `We completed the lesson steps for Chapter ${activeChapter.chapterNumber}. Open Step 6 (Doubt Clearing) ENTIRELY in ${subjectLang.englishName} (${subjectLang.scriptName} script) by asking: "Before we move forward, let's discuss today's lesson. Do you have any doubts or questions?"`
              : `We have finished teaching the core concepts. Please open Step 6 (Doubt Clearing) naturally like a real teacher by asking: "Before we move forward, let's discuss today's lesson. Do you have any doubts or questions?"`
            : subjectLang
              ? `Congratulate ${studentName} warmly ENTIRELY in ${subjectLang.englishName} (${subjectLang.scriptName} script) on mastering Step ${activeStep}, briefly introduce Step ${nextStep} (${nextLabel}) of Chapter ${activeChapter.chapterNumber}: "${activeChapter.title}", write 3 crisp points on the blackboard in ${subjectLang.englishName}, and begin teaching Step ${nextStep} in ${subjectLang.englishName} with a friendly question. Do NOT speak English.`
              : `Greet ${studentName} warmly on mastering Step ${activeStep}, briefly introduce Step ${nextStep} (${nextLabel}) of Chapter ${activeChapter.chapterNumber}: "${activeChapter.title}", write 3 crisp points on the blackboard, and begin teaching Step ${nextStep} with a friendly question.`,
        forceMalayalam: false,
        lessonStep: nextStep,
        isAutoStart: true,
        doubtSession: nextStep === 6,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not start the next lesson step.');
    } finally {
      setAdvancingStep(false);
    }
  };

  const handleStepComplete = async (stepIndex: number) => {
    if (stepIndex <= highestUnlockedStep) {
      setActiveStep(stepIndex);
      setMasteryGateNote('');
      setExpression(stepIndex >= 8 ? 'celebrating' : 'pointing');
      return;
    }

    const currentLabel = LESSON_STEPS.find((s) => s.step === activeStep)?.label ?? `Step ${activeStep}`;
    if (stepIndex === activeStep + 1 && (verifiedSteps.includes(activeStep) || activeStep < highestUnlockedStep)) {
      await handleAdvanceToNextLesson();
      return;
    }

    setMasteryGateNote(
      `${teacherName} needs to make sure you fully understand Step ${activeStep} (${currentLabel}) before unlocking Step ${stepIndex}.`,
    );
    if (!startChoicePending && !loadingChat && stepIndex === highestUnlockedStep + 1) {
      await handleRequestUnderstandingCheck();
    }
  };

  const toggleVoiceInput = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const SpeechRec =
      (window as unknown as Record<string, new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      }>)['SpeechRecognition'] ||
      (window as unknown as Record<string, new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      }>)['webkitSpeechRecognition'];

    if (!SpeechRec) {
      setMicNote('Voice input is not supported in this browser. Please type your question below.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = lessonSpeechRecLang;
    rec.interimResults = false;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? '';
      if (transcript) {
        setInput(transcript);
        setMicNote('Voice captured (not recorded or stored). Press Send to ask your teacher.');
      }
    };
    rec.onerror = () => {
      setMicNote('Microphone permission denied or unavailable.');
      setListening(false);
    };
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    setMicNote(
      subjectLang
        ? subjectLang.listeningNote
        : 'Listening in English (audio is processed live and never stored)...',
    );
    rec.start();
  };

  const coreSubjects = ['Mathematics', 'Science', 'Malayalam'];
  const quickSwitchSubjects = Array.from(
    new Set([
      ...coreSubjects,
      ...collectSubjects(chapters),
    ]),
  );

  const handleQuickSwitchSubject = (nextSubject: string) => {
    const subjectChapters = chapters.filter(
      (c) => c.subject.toLowerCase() === nextSubject.toLowerCase(),
    );
    if (subjectChapters.length === 0) return;
    // Prefer the most recently accessed chapter in that subject, otherwise Chapter 1
    const withProgress = subjectChapters
      .map((ch) => ({
        ch,
        prog: progress.find((p) => p.chapterId === ch.id),
      }))
      .filter((item) => item.prog);
    withProgress.sort((a, b) =>
      String(b.prog?.lastAccessedAt ?? '').localeCompare(String(a.prog?.lastAccessedAt ?? '')),
    );
    const target = withProgress[0]?.ch ?? subjectChapters[0]!;
    if (target.id !== activeChapter.id) {
      onSelectChapter(target);
    }
  };

  return (
    <div className="space-y-2.5">
      {/* Quick-switch subject dropdown bar right above the classroom view */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29]">
        <div className="flex flex-wrap items-center gap-2.5">
          <label
            htmlFor="classroom-subject-switch"
            className="text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
          >
            Subject
          </label>
          <select
            id="classroom-subject-switch"
            value={activeChapter.subject}
            onChange={(e) => handleQuickSwitchSubject(e.target.value)}
            aria-label="Quick-switch subject"
            className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-teal-600/40 dark:border-teal-500/40 bg-teal-50/70 dark:bg-teal-950/30 text-teal-900 dark:text-teal-200 focus:outline-none focus:ring-2 focus:ring-teal-500/40 cursor-pointer"
          >
            {quickSwitchSubjects.map((subj) => {
              const count = chapters.filter(
                (c) => c.subject.toLowerCase() === subj.toLowerCase(),
              ).length;
              const sLang = getSubjectLanguage(subj);
              return (
                <option key={subj} value={subj} disabled={count === 0}>
                  {sLang ? `${subj} (${sLang.nativeName})` : subj}
                  {count > 0 ? ` (${count})` : ' — No chapters yet'}
                </option>
              );
            })}
          </select>
        </div>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          {subjectLang
            ? `${subjectLang.nativeName} immersion mode · Full lesson in ${subjectLang.englishName}`
            : 'Switch instantly between subjects & language classes'}
        </span>
      </div>

      {/* Compact chapter selector & workspace bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
        <div className="min-w-0 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h1 className="font-display text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-50 truncate">
            {activeChapter.subject} · Ch. {activeChapter.chapterNumber}: {activeChapter.title}
          </h1>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
            Pages {activeChapter.startPage}–{activeChapter.endPage}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={activeChapter.id}
            onChange={(e) => {
              const found = chapters.find((c) => c.id === e.target.value);
              if (found) onSelectChapter(found);
            }}
            aria-label="Choose chapter"
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#151E29] text-slate-900 dark:text-slate-100 max-w-[230px]"
          >
            {chapters
              .filter((c) => c.subject.toLowerCase() === activeChapter.subject.toLowerCase())
              .map((c) => (
                <option key={c.id} value={c.id}>
                  Ch. {c.chapterNumber}: {c.title}
                </option>
              ))}
          </select>
          <button
            type="button"
            onClick={() => setDesktopControlsOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Sliders className="w-3.5 h-3.5" />
            Audio &amp; Shortcuts
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen classroom' : 'Enter fullscreen classroom'}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          </button>
          <button
            type="button"
            onClick={onToggleReducedMotion}
            className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {reducedMotion || desktopPrefs.lowPerfGraphics ? 'Motion: Reduced' : 'Motion: Standard'}
          </button>
          <button
            type="button"
            onClick={() => handleOpenChapterExam(remedialTopics)}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-teal-600 text-teal-800 dark:text-teal-200 hover:bg-teal-50 dark:hover:bg-teal-950/40 whitespace-nowrap"
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            Chapter Exam (80%)
          </button>
          <button
            type="button"
            onClick={() => onGoToPractice(activeChapter.id)}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 whitespace-nowrap"
          >
            Chapter Quiz
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 80% Chapter Completion Rule Notice when opening a later chapter early */}
      {priorUnmasteredChapter && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg border border-amber-200 dark:border-amber-800/80 bg-amber-50/80 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200">
          <span>
            {teacherName}&apos;s Mastery Rule: Pass Ch. {priorUnmasteredChapter.chapterNumber} ({priorUnmasteredChapter.title}) with 80%+ on the Chapter Exam to master it before advancing.
          </span>
          <button
            type="button"
            onClick={() => onSelectChapter(priorUnmasteredChapter)}
            className="px-2.5 py-1 rounded-md bg-amber-700 text-white font-semibold hover:bg-amber-800 whitespace-nowrap text-[11px]"
          >
            Finish Ch. {priorUnmasteredChapter.chapterNumber}
          </button>
        </div>
      )}

      {/* Compact 10-step methodology strip with teacher-verified lesson gate */}
      <div className="space-y-1">
        <div className="overflow-x-auto pb-0.5">
          <div className="flex items-center justify-between gap-2 min-w-max">
            <div className="flex items-center gap-1">
              {LESSON_STEPS.map((s) => {
                const unlocked = s.step <= highestUnlockedStep;
                const done = s.step < highestUnlockedStep || verifiedSteps.includes(s.step);
                const current = activeStep === s.step;
                return (
                  <button
                    key={s.step}
                    type="button"
                    onClick={() => void handleStepComplete(s.step)}
                    title={
                      unlocked
                        ? `Go to Step ${s.step}: ${s.label}`
                        : `Locked — answer ${teacherName}'s understanding check to unlock Step ${s.step}`
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                      current
                        ? 'bg-teal-700 text-white'
                        : done
                          ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800'
                          : unlocked
                            ? 'bg-white dark:bg-[#151E29] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-teal-500'
                            : 'bg-slate-100/80 dark:bg-slate-900/60 text-slate-400 dark:text-slate-500 border border-slate-200/80 dark:border-slate-800 cursor-not-allowed'
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : !unlocked ? (
                      <Lock className="w-3 h-3 opacity-70" />
                    ) : null}
                    <span>{s.step}. {s.label}</span>
                  </button>
                );
              })}
            </div>
            {!startChoicePending && (
              activeStep < 9 ? (
                verifiedSteps.includes(activeStep) || activeStep < highestUnlockedStep ? (
                  <button
                    type="button"
                    disabled={loadingChat || advancingStep}
                    onClick={() => void handleAdvanceToNextLesson()}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-md text-[11px] font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap shadow-sm"
                  >
                    <span>{advancingStep ? 'Starting...' : `Start Step ${activeStep + 1}`}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={loadingChat || advancingStep}
                    onClick={() => void handleRequestUnderstandingCheck()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium border border-teal-600 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 disabled:opacity-50 whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Check &amp; Next Lesson</span>
                  </button>
                )
              ) : currentChapterMastered ? (
                nextSubjectChapter ? (
                  <button
                    type="button"
                    onClick={() => onSelectChapter(nextSubjectChapter)}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-md text-[11px] font-semibold bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap shadow-sm"
                  >
                    <Award className="w-3.5 h-3.5" />
                    <span>Next Chapter: Ch. {nextSubjectChapter.chapterNumber}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 whitespace-nowrap">
                    <Award className="w-3.5 h-3.5" />
                    Chapter Mastered (80%+)
                  </span>
                )
              ) : (
                <button
                  type="button"
                  onClick={() => handleOpenChapterExam(remedialTopics)}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-md text-[11px] font-semibold bg-teal-700 text-white hover:bg-teal-800 whitespace-nowrap shadow-sm"
                >
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  <span>{remedialTopics.length > 0 ? 'Take Weak-Topic Retest (80%)' : 'Take Chapter Exam (80% Pass)'}</span>
                </button>
              )
            )}
          </div>
        </div>
        {masteryGateNote && (
          <div className="flex items-center justify-between gap-2 px-3 py-1 rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-[11px] text-amber-900 dark:text-amber-200">
            <span>{masteryGateNote}</span>
            <button
              type="button"
              onClick={() => setMasteryGateNote('')}
              aria-label="Dismiss lesson check notice"
              className="p-0.5 rounded hover:bg-amber-100 dark:hover:bg-amber-900/40"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>

      {/* Single-view studio: Classroom Board + Visual Example (Left) | AI Teacher Chat (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch lg:h-[calc(100vh-176px)] lg:min-h-[540px] lg:max-h-[820px]">
        <div className="lg:col-span-7 flex flex-col gap-2.5 min-h-0">
          {/* Top-left: 3D Classroom & Blackboard */}
          <Classroom3D
            teacherName={teacherName}
            avatarStyle={avatarStyle}
            subject={activeChapter.subject}
            chapterNumber={activeChapter.chapterNumber}
            chapterTitle={`Ch. ${activeChapter.chapterNumber}: ${activeChapter.title}`}
            blackboardLines={blackboardLines}
            expression={expression}
            isSpeaking={isSpeaking}
            isWriting={isTeacherWriting}
            visualMode={activeChapter.visualMode}
            reducedMotion={reducedMotion || desktopPrefs.lowPerfGraphics}
            speechLevelRef={speechLevelRef}
            onExpandBoard={() => setBoardFullscreenOpen(true)}
            containerClassName="relative w-full h-[260px] sm:h-[300px] lg:h-auto lg:flex-[50] lg:min-h-[240px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#EFE9DF]"
          />

          {/* Bottom-left: Interactive Visual Example & Student Blackboard (always visible, scrolls internally) */}
          <div className="flex flex-col lg:flex-[50] lg:min-h-0 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 shrink-0">
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 overflow-x-auto max-w-full">
                <button
                  type="button"
                  onClick={() => setActiveTab('visual')}
                  className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'visual'
                      ? 'bg-white dark:bg-[#151E29] text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Visual Demo
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('scratchpad')}
                  className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'scratchpad'
                      ? 'bg-white dark:bg-[#151E29] text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Blackboard
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('studykit')}
                  className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'studykit'
                      ? 'bg-white dark:bg-[#151E29] text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Study Kit
                </button>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setBoardFullscreenOpen(true)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-teal-700/30 bg-teal-700/10 text-teal-800 dark:text-teal-200 hover:bg-teal-700/20"
                >
                  <Maximize2 className="w-3 h-3" />
                  Full Screen Board
                </button>
                <span className="hidden xl:inline text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {activeTab === 'studykit'
                    ? `Ch. ${activeChapter.chapterNumber} quick study`
                    : `Ch. ${activeChapter.chapterNumber} visual aid`}
                </span>
              </div>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-2.5">
              {activeTab === 'visual' ? (
                <VisualDemoPanel
                  subject={activeChapter.subject}
                  visualMode={activeChapter.visualMode}
                  chapterTitle={activeChapter.title}
                  chapterNumber={activeChapter.chapterNumber}
                  summary={activeChapter.summary}
                  learningObjectives={activeChapter.learningObjectives}
                  keyDefinitions={activeChapter.keyDefinitions}
                  workedExamples={activeChapter.workedExamples}
                  reducedMotion={reducedMotion}
                />
              ) : activeTab === 'scratchpad' ? (
                <ScratchpadCanvas
                  teacherName={teacherName}
                  subject={activeChapter.subject}
                  chapterNumber={activeChapter.chapterNumber}
                  chapterTitle={`Ch. ${activeChapter.chapterNumber}: ${activeChapter.title}`}
                  visualMode={activeChapter.visualMode}
                  workedExamples={activeChapter.workedExamples}
                  keyDefinitions={activeChapter.keyDefinitions}
                  latestTeacherNote={[...messages].reverse().find((m) => m.role === 'assistant')?.messageEn?.trim() || undefined}
                  teacherLines={blackboardLines}
                  isWriting={isTeacherWriting}
                  onExpandFullscreen={() => setBoardFullscreenOpen(true)}
                  onAskAboutDiagram={(prompt) => {
                    void handleSend(prompt);
                  }}
                />
              ) : (
                <QuickStudyKit
                  chapter={activeChapter}
                  compact
                  onAskTeacher={(prompt) => setInput(prompt)}
                />
              )}
            </div>
          </div>
        </div>

        {/* Right column: Bilingual Voice-Enabled AI Teacher */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] flex flex-col h-[560px] lg:h-full lg:min-h-0">
          <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={GENERATED_IMAGES.teacherAvatar}
                alt={teacherName}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
              <div className="min-w-0">
                <div className="font-display font-semibold text-sm truncate">{teacherName}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {subjectLang
                    ? `${subjectLang.nativeName} · Full ${subjectLang.englishName} lesson`
                    : `English-first · ${malayalamAllowed ? 'Malayalam help ready' : 'English only'}`}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {subjectLang ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200 whitespace-nowrap">
                  <Globe className="w-3.5 h-3.5" />
                  {subjectLang.nativeName}
                </span>
              ) : (
                malayalamAllowed && (
                  <button
                    type="button"
                    onClick={() => setShowMalayalam((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap ${
                      showMalayalam
                        ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    മലയാളം
                  </button>
                )
              )}
              <button
                type="button"
                onClick={() => {
                  if (voiceEnabled) stopSpeaking();
                  setVoiceEnabled((v) => !v);
                }}
                aria-label="Toggle spoken voice"
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Voice model selector & optional Malayalam voiceover controls */}
          <div className="px-3.5 py-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 space-y-1.5 shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="voice-model-select" className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                Voice
              </label>
              <select
                id="voice-model-select"
                value={selectedVoiceId}
                onChange={(e) => handleVoiceChange(e.target.value)}
                aria-label="Choose teacher voice model"
                className="flex-1 min-w-[140px] px-2.5 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A] text-slate-800 dark:text-slate-100"
              >
                {VOICE_MODEL_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
              {isSpeaking || loadingVoice ? (
                <button
                  type="button"
                  onClick={stopSpeaking}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 whitespace-nowrap"
                >
                  <Square className="w-3 h-3" />
                  Stop
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handlePreviewVoice}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151E29] text-slate-700 dark:text-slate-200 hover:border-teal-600 whitespace-nowrap"
                >
                  <Volume2 className="w-3 h-3" />
                  Test
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Pace
                </span>
                <div
                  role="group"
                  aria-label="Adjust teacher speaking speed"
                  className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800/80"
                >
                  {VOICE_SPEED_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleVoiceSpeedChange(opt.value)}
                      title={opt.label}
                      className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors ${
                        voiceSpeed === opt.value
                          ? 'bg-white dark:bg-[#151E29] text-teal-800 dark:text-teal-200 shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {opt.shortLabel}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {resolveVoiceSpeed(voiceSpeed).label}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              {subjectLang ? (
                <span className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
                  Speaking &amp; teaching in {subjectLang.englishName} ({subjectLang.nativeName})
                </span>
              ) : malayalamAllowed ? (
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={malayalamVoiceover}
                    onChange={handleToggleMalayalamVoiceover}
                    className="rounded border-slate-300 accent-teal-700"
                  />
                  Optional Malayalam voiceover (auto-read after English)
                </label>
              ) : (
                <span className="text-[11px] text-slate-400">English voiceover active</span>
              )}
              {(loadingVoice || isSpeaking || voiceSource !== 'idle') && (
                <span
                  className={`text-[11px] ${
                    voiceSource === 'browser'
                      ? 'text-amber-700 dark:text-amber-300'
                      : 'text-teal-700 dark:text-teal-300'
                  }`}
                >
                  {loadingVoice
                    ? subjectLang
                      ? `Preparing ${subjectLang.englishName} voice...`
                      : 'Preparing Gemini Indian voice...'
                    : isSpeaking
                      ? voiceSource === 'gemini'
                        ? 'Speaking · Gemini Voice'
                        : 'Speaking · Device Voice'
                      : voiceSource === 'gemini'
                        ? 'Gemini Voice ready'
                        : 'Device Voice'}
                </span>
              )}
            </div>
            {audioBlocked && (
              <button
                type="button"
                data-audio-unlock="true"
                onClick={() => {
                  const queued = pendingSpeakRef.current;
                  pendingSpeakRef.current = null;
                  setAudioBlocked(false);
                  if (queued) {
                    void speakText(queued.text, queued.lang, queued.ml, true);
                  } else {
                    handlePreviewVoice();
                  }
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 transition-colors"
              >
                <Volume2 className="w-3.5 h-3.5" />
                Tap to enable {teacherName}&apos;s voice
              </button>
            )}
            {voiceNote && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300 leading-snug">
                {voiceNote}
              </p>
            )}
          </div>

          {/* Chat Management Bar: New Chat (select chapter to re-study), Archive, Clear Chat */}
          <div className="px-3.5 py-1.5 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-[#151E29] flex flex-wrap items-center justify-between gap-1.5 shrink-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setNewChatModalOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-600 whitespace-nowrap"
              >
                <BookOpenCheck className="w-3 h-3 text-teal-700 dark:text-teal-400" />
                New Chat
              </button>
              <button
                type="button"
                onClick={handleOpenArchiveModal}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-600 whitespace-nowrap"
              >
                <Archive className="w-3 h-3 text-teal-700 dark:text-teal-400" />
                Archive
              </button>
              {!confirmClearOpen ? (
                <button
                  type="button"
                  disabled={clearingChat}
                  onClick={() => setConfirmClearOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-red-400 hover:text-red-700 dark:hover:text-red-300 whitespace-nowrap"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear Chat
                </button>
              ) : (
                <div className="inline-flex items-center gap-1 text-[11px]">
                  <span className="text-slate-600 dark:text-slate-300">Clear messages?</span>
                  <button
                    type="button"
                    disabled={clearingChat}
                    onClick={() => void handleConfirmClearChat()}
                    className="px-2 py-0.5 rounded bg-red-600 text-white font-semibold hover:bg-red-700 whitespace-nowrap"
                  >
                    {clearingChat ? 'Clearing...' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearOpen(false)}
                    className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 whitespace-nowrap"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>

            {!startChoicePending && !questionModeActive && !examModeOpen && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleStartDoubtSession()}
                  disabled={loadingChat}
                  title="Open dedicated doubt-clearing session with your teacher"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-teal-600/60 text-teal-800 dark:text-teal-200 hover:bg-teal-50 dark:hover:bg-teal-950/40 whitespace-nowrap disabled:opacity-50"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Doubts</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleRaiseHand()}
                  aria-label="Raise hand to ask teacher"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-600 text-white hover:bg-amber-700 shadow-sm whitespace-nowrap transition-transform active:scale-95"
                >
                  <Hand className={`w-3.5 h-3.5 ${reducedMotion || desktopPrefs.lowPerfGraphics ? '' : 'animate-bounce'}`} />
                  <span>Raise Hand · Ask Teacher</span>
                </button>
              </div>
            )}
          </div>

          {examModeOpen ? (
            <ChapterExamPanel
              chapter={activeChapter}
              studentName={studentName}
              teacherName={teacherName}
              ttsLang={lessonTtsLang}
              weakTopicsHint={examRetestTopics}
              hasNextChapter={Boolean(nextSubjectChapter)}
              onSpeak={(txt) => {
                if (voiceEnabledRef.current) {
                  void speakText(txt, lessonTtsLang);
                }
              }}
              onExamFinished={(sum) => {
                setLatestExamSummary(sum);
                if (sum.passed) {
                  setVerifiedSteps((prev) => Array.from(new Set([...prev, 9, 10])));
                  setHighestUnlockedStep(10);
                  setActiveStep(10);
                  setRemedialTopics([]);
                  setExpression('celebrating');
                  setMasteryGateNote(
                    `Congratulations! You passed the Chapter Examination with ${sum.scorePct}% (80%+ required).`,
                  );
                } else {
                  setRemedialTopics(sum.weakAreas);
                  setExpression('encouraging');
                  setMasteryGateNote(
                    `Score: ${sum.scorePct}%. Review weak topics with ${teacherName} and retake the test to reach 80%+.`,
                  );
                }
                onProgressUpdated();
              }}
              onStartRemedial={(weakAreas) => void handleStartRemedialFromExam(weakAreas)}
              onProceedNextChapter={
                nextSubjectChapter
                  ? () => {
                      setExamModeOpen(false);
                      onSelectChapter(nextSubjectChapter);
                    }
                  : undefined
              }
              onClose={() => setExamModeOpen(false)}
            />
          ) : (
            <>
              {questionModeActive && (
                <QuestionModePanel
                  teacherName={teacherName}
                  studentName={studentName}
                  status={questionStatus}
                  pausedLesson={pausedLesson}
                  recognizedSpeech={recognizedSpeech}
                  interimSpeech={interimSpeech}
                  micPermissionError={micPermissionError}
                  micLevel={micLevel}
                  teacherSpeechLevel={teacherSpeechUiLevel}
                  voiceEnabled={voiceEnabled}
                  malayalamAllowed={malayalamAllowed}
                  attemptCount={doubtAttemptCount}
                  manualQuestion={manualQuestion}
                  loadingChat={loadingChat}
                  reducedMotion={reducedMotion || desktopPrefs.lowPerfGraphics}
                  onManualQuestionChange={setManualQuestion}
                  onSubmitManualQuestion={() => void submitQuestionTurn(manualQuestion, 'doubt')}
                  onStartListening={() => void startQuestionListening()}
                  onStopListening={stopQuestionListening}
                  onRepeatExplanation={handleRepeatExplanation}
                  onEndQuestion={handleEndQuestion}
                  onResumeLesson={handleResumeLesson}
                  onToggleMute={() => {
                    if (voiceEnabled) stopSpeaking();
                    setVoiceEnabled((v) => !v);
                  }}
                  onQuickFollowUp={(prompt, hint, forceMl) =>
                    void submitQuestionTurn(prompt, hint, Boolean(forceMl))
                  }
                />
              )}

          {/* Messages */}
          <div
            ref={chatScrollRef}
            onScroll={() => {
              const el = chatScrollRef.current;
              if (!el) return;
              stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
            }}
            className="flex-1 overflow-y-auto p-4 space-y-4"
          >
            {startChoicePending ? (
              <div className="h-full flex items-center justify-center">
                <div className="w-full max-w-sm rounded-xl border border-teal-200 dark:border-teal-800/80 bg-teal-50/60 dark:bg-teal-950/25 p-4 space-y-3.5 text-center">
                  <div>
                    <p className="text-xs font-medium text-teal-700 dark:text-teal-300">
                      Chapter {activeChapter.chapterNumber} · {activeChapter.title}
                    </p>
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 mt-1">
                      How would you like to start, {studentName}?
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                      {loadingHistory
                        ? 'Checking your saved progress...'
                        : pendingHistory.length > 0 || (chProgress?.currentStep ?? 1) > 1
                          ? `Saved at Step ${chProgress?.currentStep || 1}/10${pendingHistory.length > 0 ? ` · ${pendingHistory.length} saved messages` : ''}`
                          : 'Ready to begin Step 1 with your teacher.'}
                    </p>
                  </div>
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={loadingHistory || startingFresh}
                      onClick={() => void handleContinueWhereLeftOff()}
                      className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-teal-700 text-white text-left hover:bg-teal-800 disabled:opacity-50 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold">
                          Continue from where I left off
                        </div>
                        <div className="text-[11px] text-teal-100">
                          {pendingHistory.length > 0
                            ? `Resume chat at Step ${chProgress?.currentStep || 1}/10`
                            : (chProgress?.currentStep ?? 1) > 1
                              ? `Resume from Step ${chProgress?.currentStep}/10`
                              : 'Start right where your progress is (Step 1)'}
                        </div>
                      </div>
                      <Play className="w-4 h-4 shrink-0" />
                    </button>
                    <button
                      type="button"
                      disabled={loadingHistory || startingFresh}
                      onClick={() => void handleStartFromBeginning()}
                      className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A] text-slate-800 dark:text-slate-100 text-left hover:border-teal-600 disabled:opacity-50 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold">
                          {startingFresh ? 'Starting fresh...' : 'Start from beginning'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {pendingHistory.length > 0 || (chProgress?.currentStep ?? 1) > 1
                            ? 'Reset to Step 1 and teach fresh from the start'
                            : 'Begin a fresh Step 1 lesson from the start'}
                        </div>
                      </div>
                      <RotateCcw className="w-4 h-4 shrink-0 text-teal-700 dark:text-teal-400" />
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <>
                {messages.map((m, idx) => (
                  <div key={m.id ?? idx} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
                    <div
                      className={`max-w-[90%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                        m.role === 'user'
                          ? 'bg-teal-700 text-white'
                          : 'bg-slate-50 dark:bg-slate-900/70 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div>{m.messageEn}</div>
                      {m.role === 'assistant' && m.messageMl && !isLanguageImmersion && showMalayalam && malayalamAllowed && (
                        <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-700 text-xs font-malayalam text-teal-800 dark:text-teal-300">
                          {m.messageMl}
                          <button
                            type="button"
                            onClick={() => void speakText(m.messageMl, 'ml-IN', undefined, true)}
                            className="ml-2 underline text-[11px]"
                          >
                            Listen in Malayalam
                          </button>
                        </div>
                      )}
                      {m.role === 'assistant' && (
                        <button
                          type="button"
                          onClick={() =>
                            void speakText(
                              m.messageEn,
                              lessonTtsLang,
                              isLanguageImmersion ? undefined : m.messageMl,
                              true,
                            )
                          }
                          className="mt-2 inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 hover:text-teal-700"
                        >
                          <Volume2 className="w-3 h-3" />
                          {subjectLang ? subjectLang.speakAloudLabel : 'Speak aloud'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {loadingChat && (
                  <div className="text-xs text-slate-500 dark:text-slate-400 px-2">
                    {teacherName} is writing on the blackboard...
                  </div>
                )}
              </>
            )}
          </div>

          {/* Quick prompts */}
          <div className="px-3 py-1.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-1 shrink-0">
            {activeQuickCommands.filter((c) => !c.ml || malayalamAllowed).map((cmd) => (
              <button
                key={cmd.label}
                type="button"
                onClick={() => handleSend(cmd.text, cmd.ml)}
                disabled={loadingChat}
                className="px-2 py-1 text-[11px] rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-teal-50 hover:text-teal-800 dark:hover:bg-teal-950/50 transition-colors whitespace-nowrap"
              >
                {cmd.label}
              </button>
            ))}
          </div>

          {errorMsg && (
            <div className="mx-4 mb-2 px-3 py-2 text-xs rounded-lg bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900">
              {errorMsg}
            </div>
          )}

          {micNote && (
            <div className="mx-4 mb-2 text-[11px] text-slate-500 dark:text-slate-400">
              {micNote}
            </div>
          )}

          {attachedPhoto && (
            <div className="mx-3 mb-2 flex items-center gap-2.5 p-2 rounded-lg bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800">
              <img
                src={attachedPhoto.previewUrl}
                alt="Attached homework problem"
                className="w-10 h-10 rounded object-cover border border-teal-300/60"
              />
              <span className="text-xs text-slate-700 dark:text-slate-200 truncate flex-1">
                {attachedPhoto.name}
              </span>
              <button
                type="button"
                onClick={() => setAttachedPhoto(null)}
                aria-label="Remove attached photo"
                className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Input composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
          >
            <label
              className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
              title="Attach photo of a math problem"
              aria-label="Attach photo of a math problem"
            >
              <ImagePlus className="w-4 h-4" />
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handlePhotoPick}
                disabled={loadingChat}
              />
            </label>
            <button
              type="button"
              onClick={toggleVoiceInput}
              aria-label={listening ? 'Stop microphone' : 'Start voice input'}
              className={`p-2.5 rounded-lg border shrink-0 transition-colors ${
                listening
                  ? 'bg-red-600 text-white border-red-600'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Ask ${teacherName} anything about ${activeChapter.title}...`}
              className="flex-1 min-w-0 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
            <button
              type="submit"
              disabled={loadingChat || (!input.trim() && !attachedPhoto)}
              aria-label="Send message"
              className="p-2.5 rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-40 shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
            </>
          )}
        </div>
      </div>

      {/* Optional Floating Draggable Meera Companion */}
      {desktopPrefs.floatingAssistantVisible && (
        <FloatingMeeraWidget
          teacherName={teacherName}
          chapterLabel={`Ch. ${activeChapter.chapterNumber}: ${activeChapter.title}`}
          isSpeaking={isSpeaking}
          questionModeActive={questionModeActive}
          questionStatus={questionStatus}
          size={desktopPrefs.floatingSize}
          position={desktopPrefs.floatingPosition}
          onPositionChange={(pos) => updateDesktopPrefs({ ...desktopPrefs, floatingPosition: pos })}
          onRaiseHand={() => void handleRaiseHand()}
          onHide={() => updateDesktopPrefs({ ...desktopPrefs, floatingAssistantVisible: false })}
        />
      )}

      {/* New Chat (Chapter Picker to Re-Study) Modal */}
      <NewChatChapterModal
        isOpen={newChatModalOpen}
        chapters={chapters}
        activeChapterId={activeChapter.id}
        progress={progress}
        busy={restartingChapter}
        onClose={() => setNewChatModalOpen(false)}
        onSelectChapterToRestudy={handleSelectChapterToRestudy}
      />

      {/* Archived Chats Modal */}
      <ArchiveChatsModal
        isOpen={archiveModalOpen}
        archives={archives}
        loading={loadingArchives}
        archiving={archivingChat}
        canArchiveCurrent={messages.length > 0 && !startChoicePending}
        currentChapterLabel={`Ch. ${activeChapter.chapterNumber}: ${activeChapter.title}`}
        errorMsg={archiveError}
        onClose={() => setArchiveModalOpen(false)}
        onArchiveCurrent={handleArchiveCurrentChat}
        onRestoreArchive={handleRestoreArchive}
        onDeleteArchive={handleDeleteArchive}
      />

      {/* Desktop Audio, Shortcuts & Companion Modal */}
      <DesktopClassroomControlsModal
        isOpen={desktopControlsOpen}
        prefs={desktopPrefs}
        handsFreeInterrupt={handsFreeInterrupt}
        onToggleHandsFreeInterrupt={() => void handleToggleHandsFreeInterrupt()}
        onUpdatePrefs={updateDesktopPrefs}
        onClose={() => setDesktopControlsOpen(false)}
      />

      {/* Full-Screen Teacher Blackboard Modal */}
      <TeacherBlackboardModal
        isOpen={boardFullscreenOpen}
        teacherName={teacherName}
        subject={activeChapter.subject}
        chapterNumber={activeChapter.chapterNumber}
        chapterTitle={`Ch. ${activeChapter.chapterNumber}: ${activeChapter.title}`}
        visualMode={activeChapter.visualMode}
        workedExamples={activeChapter.workedExamples}
        keyDefinitions={activeChapter.keyDefinitions}
        lines={blackboardLines}
        writeCycle={boardWriteCycle}
        isWriting={isTeacherWriting}
        isSpeaking={isSpeaking}
        voiceEnabled={voiceEnabled}
        voiceSpeed={voiceSpeed}
        onChangeVoiceSpeed={handleVoiceSpeedChange}
        autoOpenOnWrite={autoOpenBoardOnWrite}
        latestTeacherNote={[...messages].reverse().find((m) => m.role === 'assistant')?.messageEn?.trim() || undefined}
        onToggleAutoOpen={() => setAutoOpenBoardOnWrite((v) => !v)}
        onToggleVoice={() => {
          if (voiceEnabled) stopSpeaking();
          setVoiceEnabled((v) => !v);
        }}
        onSpeakBoard={() => {
          if (blackboardLines.length > 0) {
            void speakText(blackboardLines.join('. '), lessonTtsLang, undefined, true);
          }
        }}
        onSendQuickReply={(txt) => {
          void handleSend(txt);
        }}
        onClose={() => setBoardFullscreenOpen(false)}
      />
    </div>
  );
}
