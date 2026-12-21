import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Globe,
  ImagePlus,
  Mic,
  MicOff,
  Send,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/appwrite.ts';
import {
  cleanTextForSpeech,
  pickPreferredBrowserVoice,
  resolveVoiceModel,
  VOICE_MODEL_OPTIONS,
} from '../lib/voice-models.ts';
import {
  GENERATED_IMAGES,
  LESSON_STEPS,
  type AiConfig,
  type ChatMessageRow,
  type StudentProgressRow,
  type TextbookChapter,
} from '../types.ts';
import { Classroom3D, type TeacherExpression } from './Classroom3D.tsx';
import { VisualDemoPanel } from './VisualDemoPanel.tsx';
import { ScratchpadCanvas } from './ScratchpadCanvas.tsx';

const VOICE_PREF_KEY = 'mathbuddy_voice_model_id_v3';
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
  { label: 'Start lesson', text: 'Greet me warmly and teach the first concept of this chapter with one simple Indian example.', ml: false },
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

  const chProgress = progress.find((p) => p.chapterId === activeChapter.id);
  const [activeStep, setActiveStep] = useState<number>(chProgress?.currentStep || 1);
  const [messages, setMessages] = useState<ChatMessageRow[]>([]);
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
      if (saved && VOICE_MODEL_OPTIONS.some((v) => v.id === saved)) return saved;
    } catch {
      // ignore storage errors
    }
    const configured = resolveVoiceModel(aiConfig?.voiceName).id;
    // Upgrade legacy lite:Kore default to expressive Gemini studio:Kore
    return configured === 'lite:Kore' ? 'studio:Kore' : configured;
  });
  const [malayalamVoiceover, setMalayalamVoiceover] = useState<boolean>(() => {
    try {
      return localStorage.getItem(ML_VOICE_PREF_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [listening, setListening] = useState(false);
  const [micNote, setMicNote] = useState('');
  const [blackboardLines, setBlackboardLines] = useState<string[]>([
    `Ch. ${activeChapter.chapterNumber}: ${activeChapter.title}`,
    `Pages ${activeChapter.startPage}–${activeChapter.endPage}`,
    ...(activeChapter.learningObjectives.slice(0, 2)),
  ]);
  const [activeTab, setActiveTab] = useState<'visual' | 'scratchpad'>('visual');
  const [attachedPhoto, setAttachedPhoto] = useState<{
    base64: string;
    mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
    previewUrl: string;
    name: string;
  } | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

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
  const autoStartedChapterRef = useRef<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const stickToBottomRef = useRef<boolean>(true);
  const clientTtsCacheRef = useRef<Map<string, string>>(new Map());
  const clientPcmCacheRef = useRef<Map<string, { pcmBase64: string; sampleRate: number }>>(new Map());
  const pendingSpeakRef = useRef<{ text: string; lang: 'en-IN' | 'ml-IN'; ml?: string } | null>(null);
  const voiceEnabledRef = useRef<boolean>(voiceEnabled);
  voiceEnabledRef.current = voiceEnabled;
  const selectedVoiceIdRef = useRef<string>(selectedVoiceId);
  selectedVoiceIdRef.current = selectedVoiceId;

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
      stopSpeaking();
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
    streamAbortRef.current?.abort();
    stickToBottomRef.current = true;
    // Auto-activate teacher voice whenever a class/chapter starts
    setVoiceEnabled(true);
    voiceEnabledRef.current = true;
    setAudioBlocked(false);
    pendingSpeakRef.current = null;

    const p = progress.find((item) => item.chapterId === activeChapter.id);
    const initialStep = p?.currentStep || 1;
    setActiveStep(initialStep);
    setBlackboardLines([
      `Ch. ${activeChapter.chapterNumber}: ${activeChapter.title}`,
      `Pages ${activeChapter.startPage}–${activeChapter.endPage}`,
      ...(activeChapter.workedExamples[0]?.steps.slice(0, 3) ?? activeChapter.learningObjectives.slice(0, 2)),
    ]);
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

        if (Array.isArray(data.messages) && data.messages.length > 0) {
          setMessages(data.messages);
          const lastAssistant = [...data.messages].reverse().find((m: ChatMessageRow) => m.role === 'assistant');
          if (lastAssistant?.blackboardSteps?.length) {
            setBlackboardLines(lastAssistant.blackboardSteps);
          }
          if (autoStartedChapterRef.current !== activeChapter.id) {
            autoStartedChapterRef.current = activeChapter.id;
            if (voiceEnabledRef.current) {
              const welcomeBack = `Welcome back, ${studentName}! Ready to continue Chapter ${activeChapter.chapterNumber}: ${activeChapter.title}? Let's pick up right where we left off!`;
              void speakText(welcomeBack, 'en-IN', undefined);
            }
          }
        } else {
          // Brand-new chapter: greet and automatically start teaching Step 1 live!
          setMessages([]);
          if (autoStartedChapterRef.current !== activeChapter.id) {
            autoStartedChapterRef.current = activeChapter.id;
            const openingPrompt = `Greet ${studentName} warmly, welcome them to Chapter ${activeChapter.chapterNumber}: "${activeChapter.title}" (Pages ${activeChapter.startPage}–${activeChapter.endPage}), immediately teach the first key concept simply using one relatable Indian daily-life example (₹, Kerala/school/home), write 2–3 crisp points for the blackboard, and finish with one friendly warm-up question to begin!`;
            await streamTutorTurn({
              chapter: activeChapter,
              message: openingPrompt,
              forceMalayalam: false,
              lessonStep: initialStep,
              isAutoStart: true,
              signal: controller.signal,
            });
          }
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError' || cancelled) return;
        setMessages([
          {
            role: 'assistant',
            messageEn: `Hello ${studentName}! Welcome to Chapter ${activeChapter.chapterNumber}: ${activeChapter.title} (Pages ${activeChapter.startPage}–${activeChapter.endPage}). ${activeChapter.summary} Let's start with Step 1!`,
            messageMl: activeChapter.malayalamSummary,
            blackboardSteps: activeChapter.learningObjectives.slice(0, 3),
          },
        ]);
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChapter.id]);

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
    lang: 'en-IN' | 'ml-IN',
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

    const chunks = splitIntoSpeechChunks(speakable, 170);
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
      for (const chunk of chunks) {
        if (speakTokenRef.current !== token) break;
        await new Promise<void>((resolve) => {
          const utter = new SpeechSynthesisUtterance(chunk);
          utter.lang = preferred?.lang || lang;
          utter.rate = lang === 'ml-IN' ? 0.9 : 0.94;
          utter.pitch =
            voiceModel.gender === 'female'
              ? preferred &&
                /india|neerja|heera|veena|lekha|priya|aditi|raveena|swara|sobhana/i.test(
                  `${preferred.name} ${preferred.lang}`,
                )
                ? 1.03
                : 1.06
              : 0.96;
          if (preferred) utter.voice = preferred;

          let finished = false;
          const finish = () => {
            if (finished) return;
            finished = true;
            window.clearTimeout(safetyTimer);
            resolve();
          };
          // Guard against Chrome silently hanging without firing onend
          const safetyTimer = window.setTimeout(finish, Math.max(4000, chunk.length * 140));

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
    metaForRetry: { text: string; lang: 'en-IN' | 'ml-IN'; ml?: string },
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

  const playPcmBase64Gapless = async (
    pcmBase64: string,
    sampleRate: number,
    token: number,
    metaForRetry: { text: string; lang: 'en-IN' | 'ml-IN'; ml?: string },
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

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.65;
    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    analyser.connect(ctx.destination);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(analyser);
    scheduledSourcesRef.current = [source];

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
      speechLevelRef.current = Math.min(1, Math.sqrt(sumSq / dataArray.length) * 3.8);
      rafMeterRef.current = requestAnimationFrame(updateMeter);
    };
    updateMeter();

    await new Promise<void>((resolve) => {
      source.onended = () => {
        cancelAnimationFrame(rafMeterRef.current);
        speechLevelRef.current = 0;
        scheduledSourcesRef.current = scheduledSourcesRef.current.filter((s) => s !== source);
        if (speakTokenRef.current === token) setIsSpeaking(false);
        try {
          analyser.disconnect();
        } catch {
          // ignore
        }
        resolve();
      };
      source.start(ctx.currentTime + 0.02);
    });
    return true;
  };

  // Progressive low-latency SSE raw PCM streaming player: first audio starts in ~0.6s
  const streamGeminiPcm = async (
    cleaned: string,
    lang: 'en-IN' | 'ml-IN',
    modelId: string,
    cacheKey: string,
    token: number,
    optionalMl?: string,
  ): Promise<'played' | 'blocked' | 'fallback'> => {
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

    const res = await authFetch('/api/tts/stream', {
      method: 'POST',
      signal: abortCtrl.signal,
      body: JSON.stringify({
        text: cleaned,
        language: lang,
        voiceId: modelId,
      }),
    });

    const ct = res.headers.get('content-type') || '';
    if (!res.ok || !res.body || !ct.includes('text/event-stream')) {
      return 'fallback';
    }

    let sampleRate = 24000;
    let receivedAnyAudio = false;
    let nextStartTime = 0;
    let carryByte: number | null = null;
    let blockedByAutoplay = false;
    const collectedBytes: Uint8Array[] = [];
    let totalCollectedLen = 0;
    let analyser: AnalyserNode | null = null;
    let dataArray: Uint8Array<ArrayBuffer> | null = null;
    let lastSource: AudioBufferSourceNode | null = null;
    let meterRunning = false;

    const ensureAnalyser = () => {
      if (!ctx || analyser) return analyser;
      analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.65;
      dataArray = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      analyser.connect(ctx.destination);
      return analyser;
    };

    const startMeter = () => {
      if (meterRunning || !analyser || !dataArray) return;
      meterRunning = true;
      const node = analyser;
      const buf = dataArray;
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
    };

    const schedulePcmBytes = async (chunkBytes: Uint8Array) => {
      if (speakTokenRef.current !== token) return;
      collectedBytes.push(chunkBytes);
      totalCollectedLen += chunkBytes.byteLength;

      if (!ctx) {
        blockedByAutoplay = true;
        return;
      }
      if (ctx.state === 'suspended' && !blockedByAutoplay) {
        await Promise.race([
          ctx.resume().catch(() => {}),
          new Promise<void>((r) => setTimeout(r, 120)),
        ]);
      }
      if (speakTokenRef.current !== token) return;
      if (ctx.state !== 'running') {
        blockedByAutoplay = true;
        return;
      }

      // Preserve odd byte across chunk boundaries so 16-bit LE samples never misalign
      let merged: Uint8Array;
      if (carryByte !== null) {
        merged = new Uint8Array(chunkBytes.byteLength + 1);
        merged[0] = carryByte;
        merged.set(chunkBytes, 1);
        carryByte = null;
      } else {
        merged = chunkBytes;
      }
      if (merged.byteLength % 2 === 1) {
        carryByte = merged[merged.byteLength - 1]!;
        merged = merged.subarray(0, merged.byteLength - 1);
      }
      const sampleCount = Math.floor(merged.byteLength / 2);
      if (sampleCount <= 0) return;

      const audioBuffer = ctx.createBuffer(1, sampleCount, sampleRate);
      const channel = audioBuffer.getChannelData(0);
      const view = new DataView(merged.buffer, merged.byteOffset, sampleCount * 2);
      for (let i = 0; i < sampleCount; i++) {
        channel[i] = view.getInt16(i * 2, true) / 32768;
      }

      const node = ensureAnalyser();
      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      if (node) source.connect(node);
      else source.connect(ctx.destination);

      const startAt = Math.max(ctx.currentTime + 0.055, nextStartTime);
      source.start(startAt);
      nextStartTime = startAt + audioBuffer.duration;
      lastSource = source;
      scheduledSourcesRef.current.push(source);
      source.onended = () => {
        scheduledSourcesRef.current = scheduledSourcesRef.current.filter((s) => s !== source);
      };

      if (!meterRunning) {
        setLoadingVoice(false);
        setAudioBlocked(false);
        setVoiceNote('');
        setVoiceSource('gemini');
        setIsSpeaking(true);
        startMeter();
      }
    };

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let sseBuf = '';
    let shouldFallback = false;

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

      const frames = sseBuf.split('\n\n');
      sseBuf = frames.pop() ?? '';

      for (const frame of frames) {
        let eventName = 'message';
        let dataLine = '';
        for (const line of frame.split('\n')) {
          if (line.startsWith('event:')) eventName = line.slice(6).trim();
          else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
        }
        if (!dataLine) continue;
        const payload = JSON.parse(dataLine);
        if (eventName === 'start') {
          if (typeof payload.sampleRate === 'number' && payload.sampleRate > 0) {
            sampleRate = payload.sampleRate;
          }
          setVoiceSource('gemini');
          setVoiceNote('');
        } else if (eventName === 'audio' && typeof payload.data === 'string') {
          receivedAnyAudio = true;
          await schedulePcmBytes(base64ToWavBytes(payload.data));
        } else if (eventName === 'fallback') {
          shouldFallback = true;
          if (typeof payload.notice === 'string' && payload.notice) {
            setVoiceNote(payload.notice);
          }
        }
      }
    }

    if (ttsAbortRef.current === abortCtrl) ttsAbortRef.current = null;

    if (!receivedAnyAudio || shouldFallback) {
      cancelAnimationFrame(rafMeterRef.current);
      speechLevelRef.current = 0;
      setLoadingVoice(false);
      return 'fallback';
    }

    // Cache full PCM for instant replay on "Speak aloud"
    if (totalCollectedLen > 0 && totalCollectedLen < 2_200_000) {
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
      if (clientPcmCacheRef.current.size >= 36) {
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

    // Wait for the final scheduled chunk to finish playing
    const tailSource = lastSource as AudioBufferSourceNode | null;
    if (tailSource && ctx && speakTokenRef.current === token) {
      const remainingMs = Math.max(0, (nextStartTime - ctx.currentTime) * 1000);
      await new Promise<void>((resolve) => {
        const t = window.setTimeout(resolve, remainingMs + 40);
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
    if (analyser) {
      try {
        analyser.disconnect();
      } catch {
        // ignore
      }
    }
    if (speakTokenRef.current === token) {
      setIsSpeaking(false);
    }
    return 'played';
  };

  const speakOnce = async (
    text: string,
    lang: 'en-IN' | 'ml-IN',
    token: number,
    optionalMl?: string,
  ): Promise<void> => {
    const cleaned = text.trim();
    if (!cleaned || speakTokenRef.current !== token) return;
    const model = resolveVoiceModel(selectedVoiceIdRef.current);

    if (model.engine === 'browser') {
      setVoiceSource('browser');
      await speakWithBrowserFallback(cleaned, lang, token);
      return;
    }

    const cacheKey = `${model.geminiVoice || model.id}|${lang}|${cleanTextForSpeech(cleaned, lang)}`;

    // 1. Instant client-side PCM cache hit (<10ms!)
    const cachedPcm = clientPcmCacheRef.current.get(cacheKey);
    if (cachedPcm) {
      setVoiceNote('');
      setVoiceSource('gemini');
      await playPcmBase64Gapless(cachedPcm.pcmBase64, cachedPcm.sampleRate, token, {
        text: cleaned,
        lang,
        ml: optionalMl,
      });
      return;
    }

    // 2. Instant client-side WAV cache hit (<10ms!)
    const clientCached = clientTtsCacheRef.current.get(cacheKey);
    if (clientCached) {
      setVoiceNote('');
      setVoiceSource('gemini');
      await playWavWithLipSync(clientCached, token, { text: cleaned, lang, ml: optionalMl });
      return;
    }

    // 3. Primary path: live Gemini streaming PCM (~0.6s time to first audio!)
    setLoadingVoice(true);
    try {
      const outcome = await streamGeminiPcm(cleaned, lang, model.id, cacheKey, token, optionalMl);
      if (outcome === 'played' || outcome === 'blocked' || speakTokenRef.current !== token) {
        return;
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError' || speakTokenRef.current !== token) {
        setLoadingVoice(false);
        return;
      }
      // Fall through to browser voice if streaming endpoint is unreachable
    }

    if (speakTokenRef.current !== token) return;
    setLoadingVoice(false);
    setVoiceSource('browser');
    await speakWithBrowserFallback(cleaned, lang, token);
  };

  const speakText = async (
    text: string,
    lang: 'en-IN' | 'ml-IN' = 'en-IN',
    optionalMalayalamText?: string,
    bypassMute = false,
  ) => {
    if (!voiceEnabledRef.current && !bypassMute) return;
    if (bypassMute) primeAudio();
    stopSpeaking();
    const token = speakTokenRef.current;

    await speakOnce(text, lang, token, optionalMalayalamText);

    if (
      lang === 'en-IN' &&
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
    const sample =
      malayalamVoiceover && malayalamAllowed
        ? `Hello ${studentName}! I am ${teacherName}. Let's enjoy learning maths together step by step.`
        : `Hello ${studentName}! I am ${teacherName}, your maths teacher. Let's solve today's lesson together step by step.`;
    const mlSample =
      malayalamVoiceover && malayalamAllowed
        ? `നമസ്കാരം ${studentName}! നമുക്ക് കണക്ക് വളരെ എളുപ്പത്തിൽ ഒരുമിച്ച് പഠിക്കാം.`
        : undefined;
    void speakText(sample, 'en-IN', mlSample, true);
  };

  const streamTutorTurn = async (params: {
    chapter: TextbookChapter;
    message: string;
    forceMalayalam: boolean;
    lessonStep: number;
    isAutoStart?: boolean;
    photo?: { base64: string; mimeType: 'image/png' | 'image/jpeg' | 'image/webp'; name: string } | null;
    signal?: AbortSignal;
  }) => {
    const {
      chapter,
      message,
      forceMalayalam,
      lessonStep,
      isAutoStart = false,
      photo = null,
      signal,
    } = params;

    setErrorMsg('');
    setLoadingChat(true);
    setExpression(isAutoStart ? 'welcoming' : 'explaining');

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

    const applyFinalReply = (data: {
      replyEn?: string;
      replyMl?: string;
      blackboardSteps?: string[];
      followUpQuestion?: string;
      expression?: string;
    }) => {
      const replyEn = data.replyEn ?? '';
      const fullReply = data.followUpQuestion ? `${replyEn}\n\n${data.followUpQuestion}` : replyEn;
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
        setBlackboardLines(data.blackboardSteps);
      }
      if (data.replyMl) setShowMalayalam(true);
      setExpression((data.expression as TeacherExpression) || 'pointing');
      if (fullReply && voiceEnabledRef.current) {
        void speakText(fullReply, 'en-IN', data.replyMl);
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
        return;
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
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      if (isAutoStart) {
        // Friendly offline/fallback lesson intro so chapter still greets & teaches immediately
        const fallbackIntro = `Hello ${studentName}! Welcome to Chapter ${chapter.chapterNumber}: ${chapter.title} (Pages ${chapter.startPage}–${chapter.endPage}). ${chapter.learningObjectives[0] ? `Today we will learn to ${chapter.learningObjectives[0].toLowerCase()}.` : ''} Look at the interactive visual demo on the left to get started!`;
        applyFinalReply({
          replyEn: fallbackIntro,
          replyMl: chapter.malayalamSummary,
          blackboardSteps: chapter.learningObjectives.slice(0, 3),
          expression: 'welcoming',
        });
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== streamId || m.messageEn.length > 0));
        setErrorMsg(err instanceof Error ? err.message : 'Unable to send message.');
        setExpression('encouraging');
      }
    } finally {
      setLoadingChat(false);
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
    const text = raw || (photo ? 'Please help me read and solve the maths problem in this photo step by step.' : '');
    if (!text || loadingChat) return;
    setInput('');
    setAttachedPhoto(null);
    stickToBottomRef.current = true;
    primeAudio();
    await streamTutorTurn({
      chapter: activeChapter,
      message: text,
      forceMalayalam,
      lessonStep: activeStep,
      photo,
    });
  };

  const handleStepComplete = async (stepIndex: number) => {
    setActiveStep(stepIndex);
    setExpression(stepIndex >= 8 ? 'celebrating' : 'pointing');
    try {
      await authFetch('/api/progress/step', {
        method: 'POST',
        body: JSON.stringify({
          chapterId: activeChapter.id,
          stepIndex,
          durationMinutes: 3,
        }),
      });
      onProgressUpdated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save lesson step.');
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
    rec.lang = 'en-IN';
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
    setMicNote('Listening in English (audio is processed live and never stored)...');
    rec.start();
  };

  return (
    <div className="space-y-2.5">
      {/* Compact chapter selector & workspace bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
        <div className="min-w-0 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h1 className="font-display text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-50 truncate">
            Ch. {activeChapter.chapterNumber}: {activeChapter.title}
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
            {chapters.map((c) => (
              <option key={c.id} value={c.id}>
                Ch. {c.chapterNumber}: {c.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onToggleReducedMotion}
            className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {reducedMotion ? 'Motion: Reduced' : 'Motion: Standard'}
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

      {/* Compact 10-step methodology strip */}
      <div className="overflow-x-auto pb-0.5">
        <div className="flex items-center gap-1 min-w-max">
          {LESSON_STEPS.map((s) => {
            const done = (chProgress?.currentStep ?? 0) >= s.step;
            const current = activeStep === s.step;
            return (
              <button
                key={s.step}
                type="button"
                onClick={() => handleStepComplete(s.step)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                  current
                    ? 'bg-teal-700 text-white'
                    : done
                      ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800'
                      : 'bg-white dark:bg-[#151E29] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-teal-500'
                }`}
              >
                {done && <CheckCircle2 className="w-3 h-3" />}
                <span>{s.step}. {s.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Single-view studio: Classroom Board + Visual Example (Left) | AI Teacher Chat (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch lg:h-[calc(100vh-176px)] lg:min-h-[540px] lg:max-h-[820px]">
        <div className="lg:col-span-7 flex flex-col gap-2.5 min-h-0">
          {/* Top-left: 3D Classroom & Blackboard */}
          <Classroom3D
            teacherName={teacherName}
            avatarStyle={avatarStyle}
            chapterTitle={`Ch. ${activeChapter.chapterNumber}: ${activeChapter.title}`}
            blackboardLines={blackboardLines}
            expression={expression}
            isSpeaking={isSpeaking}
            visualMode={activeChapter.visualMode}
            reducedMotion={reducedMotion}
            speechLevelRef={speechLevelRef}
            containerClassName="relative w-full h-[260px] sm:h-[300px] lg:h-auto lg:flex-[50] lg:min-h-[240px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#EFE9DF]"
          />

          {/* Bottom-left: Interactive Visual Example & Student Blackboard (always visible, scrolls internally) */}
          <div className="flex flex-col lg:flex-[50] lg:min-h-0 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 shrink-0">
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 w-fit">
                <button
                  type="button"
                  onClick={() => setActiveTab('visual')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    activeTab === 'visual'
                      ? 'bg-white dark:bg-[#151E29] text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Interactive Visual Demo
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('scratchpad')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    activeTab === 'scratchpad'
                      ? 'bg-white dark:bg-[#151E29] text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Student Blackboard
                </button>
              </div>
              <span className="hidden sm:inline text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Ch. {activeChapter.chapterNumber} visual aid
              </span>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-2.5">
              {activeTab === 'visual' ? (
                <VisualDemoPanel
                  visualMode={activeChapter.visualMode}
                  chapterTitle={activeChapter.title}
                  chapterNumber={activeChapter.chapterNumber}
                  workedExamples={activeChapter.workedExamples}
                  reducedMotion={reducedMotion}
                />
              ) : (
                <ScratchpadCanvas />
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
                  English-first · {malayalamAllowed ? 'Malayalam help ready' : 'English only'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {malayalamAllowed && (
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
              {malayalamAllowed ? (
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
                    ? 'Preparing Gemini Indian voice...'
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
                  {m.role === 'assistant' && m.messageMl && showMalayalam && malayalamAllowed && (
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
                      onClick={() => void speakText(m.messageEn, 'en-IN', m.messageMl, true)}
                      className="mt-2 inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 hover:text-teal-700"
                    >
                      <Volume2 className="w-3 h-3" />
                      Speak aloud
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
          </div>

          {/* Quick prompts */}
          <div className="px-3 py-1.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-1 shrink-0">
            {QUICK_COMMANDS.filter((c) => !c.ml || malayalamAllowed).map((cmd) => (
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
        </div>
      </div>
    </div>
  );
}
