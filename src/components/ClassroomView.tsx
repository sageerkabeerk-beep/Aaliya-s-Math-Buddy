import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Globe,
  Mic,
  MicOff,
  Send,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { authFetch } from '../lib/appwrite.ts';
import {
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

const VOICE_PREF_KEY = 'mathbuddy_voice_model_id';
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
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(VOICE_PREF_KEY);
      if (saved && VOICE_MODEL_OPTIONS.some((v) => v.id === saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return resolveVoiceModel(aiConfig?.voiceName).id;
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
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  // Real-time audio playback & AnalyserNode lip-sync refs
  const speechLevelRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const rafMeterRef = useRef<number>(0);
  const speakTokenRef = useRef<number>(0);
  const streamAbortRef = useRef<AbortController | null>(null);
  const autoStartedChapterRef = useRef<string | null>(null);
  const voiceEnabledRef = useRef<boolean>(voiceEnabled);
  voiceEnabledRef.current = voiceEnabled;

  // Sync default voice model if user has no local override yet
  useEffect(() => {
    try {
      if (!localStorage.getItem(VOICE_PREF_KEY) && aiConfig?.voiceName) {
        setSelectedVoiceId(resolveVoiceModel(aiConfig.voiceName).id);
      }
    } catch {
      if (aiConfig?.voiceName) {
        setSelectedVoiceId(resolveVoiceModel(aiConfig.voiceName).id);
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
    if (activeSourceRef.current) {
      try {
        activeSourceRef.current.stop();
        activeSourceRef.current.disconnect();
      } catch {
        // already stopped
      }
      activeSourceRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setLoadingVoice(false);
  };

  useEffect(() => {
    return () => {
      stopSpeaking();
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    stopSpeaking();
    streamAbortRef.current?.abort();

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

  const speakWithBrowserFallback = (
    text: string,
    lang: 'en-IN' | 'ml-IN',
    token: number,
  ): Promise<void> =>
    new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window) || speakTokenRef.current !== token) {
        resolve();
        return;
      }
      window.speechSynthesis.cancel();
      const voiceModel = resolveVoiceModel(selectedVoiceId);
      const utter = new SpeechSynthesisUtterance(text.replace(/\n+/g, ' '));
      utter.lang = lang;
      utter.rate = voiceModel.rateHint;
      utter.pitch = voiceModel.pitchHint;

      const voices = window.speechSynthesis.getVoices();
      const femaleHint = /female|woman|heera|neerja|veena|lekha|priya|aditi|raveena|samantha|aria|jenny|zira/i;
      const langPrefix = lang.split('-')[0] ?? 'en';
      const preferred =
        voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase() && femaleHint.test(v.name)) ||
        voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix) && femaleHint.test(v.name)) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
      if (preferred) utter.voice = preferred;

      utter.onstart = () => {
        if (speakTokenRef.current === token) setIsSpeaking(true);
      };
      utter.onend = () => {
        if (speakTokenRef.current === token) setIsSpeaking(false);
        resolve();
      };
      utter.onerror = () => {
        if (speakTokenRef.current === token) setIsSpeaking(false);
        resolve();
      };
      window.speechSynthesis.speak(utter);
    });

  const playWavWithLipSync = async (
    base64: string,
    token: number,
  ): Promise<void> => {
    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioContextCtor();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const binary = window.atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    const audioBuffer = await ctx.decodeAudioData(bytes.buffer.slice(0));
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
  };

  const speakOnce = async (
    text: string,
    lang: 'en-IN' | 'ml-IN',
    token: number,
  ): Promise<void> => {
    const cleaned = text.trim();
    if (!cleaned || speakTokenRef.current !== token) return;
    const model = resolveVoiceModel(selectedVoiceId);

    if (model.engine === 'browser') {
      await speakWithBrowserFallback(cleaned, lang, token);
      return;
    }

    setLoadingVoice(true);
    setVoiceNote('');
    try {
      const res = await authFetch('/api/tts/speak', {
        method: 'POST',
        body: JSON.stringify({
          text: cleaned,
          language: lang,
          voiceId: model.id,
        }),
      });
      if (speakTokenRef.current !== token) return;

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Cloud voice unavailable.');
      }
      if (data.fallback === 'browser' || !data.audioBase64) {
        setLoadingVoice(false);
        await speakWithBrowserFallback(cleaned, lang, token);
        return;
      }

      setLoadingVoice(false);
      await playWavWithLipSync(String(data.audioBase64), token);
    } catch (err) {
      setLoadingVoice(false);
      if (speakTokenRef.current !== token) return;
      const reason = err instanceof Error ? err.message : 'Using device voice.';
      setVoiceNote(`${reason} Switched to browser voice.`);
      await speakWithBrowserFallback(cleaned, lang, token);
    }
  };

  const speakText = async (
    text: string,
    lang: 'en-IN' | 'ml-IN' = 'en-IN',
    optionalMalayalamText?: string,
    bypassMute = false,
  ) => {
    if (!voiceEnabled && !bypassMute) return;
    stopSpeaking();
    const token = speakTokenRef.current;

    await speakOnce(text, lang, token);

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
    signal?: AbortSignal;
  }) => {
    const {
      chapter,
      message,
      forceMalayalam,
      lessonStep,
      isAutoStart = false,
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
        messageEn: message,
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
      if (replyEn && voiceEnabledRef.current) {
        void speakText(replyEn, 'en-IN', data.replyMl);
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

  const handleSend = async (customText?: string, forceMalayalam = false) => {
    const text = (customText ?? input).trim();
    if (!text || loadingChat) return;
    setInput('');
    await streamTutorTurn({
      chapter: activeChapter,
      message: text,
      forceMalayalam,
      lessonStep: activeStep,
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
    <div className="space-y-6">
      {/* Chapter selector & workspace bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="min-w-0">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {activeChapter.textbookTitle} · Pages {activeChapter.startPage}–{activeChapter.endPage}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-50 mt-0.5">
            Chapter {activeChapter.chapterNumber}: {activeChapter.title}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeChapter.id}
            onChange={(e) => {
              const found = chapters.find((c) => c.id === e.target.value);
              if (found) onSelectChapter(found);
            }}
            aria-label="Choose chapter"
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#151E29] text-slate-900 dark:text-slate-100"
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
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {reducedMotion ? 'Motion: Reduced' : 'Motion: Standard'}
          </button>
          <button
            type="button"
            onClick={() => onGoToPractice(activeChapter.id)}
            className="inline-flex items-center gap-1 px-4 py-2 text-sm font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 whitespace-nowrap"
          >
            Chapter Quiz
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 10-step methodology strip */}
      <div className="overflow-x-auto pb-1">
        <div className="flex items-center gap-1.5 min-w-max">
          {LESSON_STEPS.map((s) => {
            const done = (chProgress?.currentStep ?? 0) >= s.step;
            const current = activeStep === s.step;
            return (
              <button
                key={s.step}
                type="button"
                onClick={() => handleStepComplete(s.step)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  current
                    ? 'bg-teal-700 text-white'
                    : done
                      ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800'
                      : 'bg-white dark:bg-[#151E29] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-teal-500'
                }`}
              >
                {done && <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>{s.step}. {s.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main split: 3D Classroom + Visual Stage | AI Teacher Dialogue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5">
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
          />

          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 w-fit">
            <button
              type="button"
              onClick={() => setActiveTab('visual')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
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
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'scratchpad'
                  ? 'bg-white dark:bg-[#151E29] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Student Blackboard
            </button>
          </div>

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

        {/* Right column: Bilingual Voice-Enabled AI Teacher */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] flex flex-col h-[700px]">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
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
          <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 space-y-2">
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
              {(loadingVoice || isSpeaking) && (
                <span className="text-[11px] text-teal-700 dark:text-teal-300">
                  {loadingVoice ? 'Preparing voice...' : 'Speaking'}
                </span>
              )}
            </div>
            {voiceNote && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300 leading-snug">
                {voiceNote}
              </p>
            )}
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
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
          <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-1.5">
            {QUICK_COMMANDS.filter((c) => !c.ml || malayalamAllowed).map((cmd) => (
              <button
                key={cmd.label}
                type="button"
                onClick={() => handleSend(cmd.text, cmd.ml)}
                disabled={loadingChat}
                className="px-2.5 py-1 text-xs rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-teal-50 hover:text-teal-800 dark:hover:bg-teal-950/50 transition-colors whitespace-nowrap"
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

          {/* Input composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
          >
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
              disabled={loadingChat || !input.trim()}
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
