import {
  CheckCircle2,
  Hand,
  Loader2,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import type { PausedLessonSnapshot, QuestionModeStatus } from '../types.ts';

interface QuestionModePanelProps {
  teacherName: string;
  studentName: string;
  status: QuestionModeStatus;
  pausedLesson: PausedLessonSnapshot | null;
  recognizedSpeech: string;
  interimSpeech: string;
  micPermissionError: string;
  micLevel: number;
  teacherSpeechLevel: number;
  voiceEnabled: boolean;
  malayalamAllowed: boolean;
  attemptCount: number;
  manualQuestion: string;
  loadingChat: boolean;
  reducedMotion: boolean;
  onManualQuestionChange: (val: string) => void;
  onSubmitManualQuestion: () => void;
  onStartListening: () => void;
  onStopListening: () => void;
  onRepeatExplanation: () => void;
  onEndQuestion: () => void;
  onResumeLesson: () => void;
  onToggleMute: () => void;
  onQuickFollowUp: (prompt: string, hint: 'doubt' | 'repeat' | 'example' | 'confirm_understood', forceMalayalam?: boolean) => void;
}

const STATUS_META: Record<
  QuestionModeStatus,
  { label: string; toneClass: string }
> = {
  waiting_permission: {
    label: 'Waiting for permission',
    toneClass: 'text-amber-700 dark:text-amber-300',
  },
  acknowledging: {
    label: 'Teacher acknowledging',
    toneClass: 'text-teal-700 dark:text-teal-300',
  },
  listening: {
    label: 'Listening to you',
    toneClass: 'text-emerald-700 dark:text-emerald-300',
  },
  processing: {
    label: 'Processing question',
    toneClass: 'text-sky-700 dark:text-sky-300',
  },
  answering: {
    label: 'Teacher answering',
    toneClass: 'text-teal-700 dark:text-teal-300',
  },
  completed: {
    label: 'Question completed',
    toneClass: 'text-slate-700 dark:text-slate-200',
  },
  ready_to_resume: {
    label: 'Ready to resume lesson',
    toneClass: 'text-teal-700 dark:text-teal-300',
  },
};

const WAVE_BARS = [0.35, 0.6, 0.9, 0.5, 0.85, 1, 0.65, 0.95, 0.7, 0.88, 0.55, 0.8, 0.45, 0.72, 0.5, 0.35];

export function QuestionModePanel({
  teacherName,
  studentName,
  status,
  pausedLesson,
  recognizedSpeech,
  interimSpeech,
  micPermissionError,
  micLevel,
  teacherSpeechLevel,
  voiceEnabled,
  malayalamAllowed,
  attemptCount,
  manualQuestion,
  loadingChat,
  reducedMotion,
  onManualQuestionChange,
  onSubmitManualQuestion,
  onStartListening,
  onStopListening,
  onRepeatExplanation,
  onEndQuestion,
  onResumeLesson,
  onToggleMute,
  onQuickFollowUp,
}: QuestionModePanelProps) {
  const statusInfo = STATUS_META[status];
  const isListening = status === 'listening';
  const isAnswering = status === 'answering' || status === 'acknowledging';
  const activeEnergy = isListening ? micLevel : isAnswering ? teacherSpeechLevel : 0;

  return (
    <div className="mx-3 mt-2.5 rounded-xl border border-teal-300 dark:border-teal-800 bg-teal-50/75 dark:bg-teal-950/30 p-3 space-y-2.5 shrink-0">
      {/* Header row with explicit status text & icon (never hue-only) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-teal-700 text-white shrink-0">
            <Hand className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              Question Mode · Ask {teacherName}
            </div>
            <div className={`flex items-center gap-1.5 text-[11px] font-medium ${statusInfo.toneClass}`}>
              {status === 'processing' && <Loader2 className="w-3 h-3 animate-spin" />}
              {status === 'listening' && <Mic className="w-3 h-3" />}
              {(status === 'answering' || status === 'acknowledging') && <Volume2 className="w-3 h-3" />}
              {(status === 'completed' || status === 'ready_to_resume') && (
                <CheckCircle2 className="w-3 h-3" />
              )}
              <span>{statusInfo.label}</span>
              {attemptCount > 1 && <span className="text-slate-500 dark:text-slate-400">· Attempt {attemptCount}</span>}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D131A] text-slate-700 dark:text-slate-200 whitespace-nowrap"
        >
          {voiceEnabled ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
          {voiceEnabled ? 'Unmuted' : 'Muted'}
        </button>
      </div>

      {/* Exact preserved teaching position */}
      {pausedLesson && (
        <div className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
          Paused at Step {pausedLesson.lessonStep}/10 · {pausedLesson.topic}
          {pausedLesson.spokenChunks.length > 1
            ? ` (Part ${Math.min(pausedLesson.pausedChunkIndex + 1, pausedLesson.spokenChunks.length)} of ${pausedLesson.spokenChunks.length})`
            : ''}
        </div>
      )}

      {/* Voice waveform visualization + recognized speech transcript */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D131A] px-3 py-2 space-y-1.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-end gap-1 h-6" aria-hidden="true">
            {WAVE_BARS.map((shape, idx) => {
              const dynamic =
                activeEnergy > 0.02 && !reducedMotion
                  ? Math.min(1, Math.max(0.18, activeEnergy * shape * 1.45))
                  : isListening || isAnswering
                    ? 0.25 + shape * 0.25
                    : 0.18;
              return (
                <span
                  key={idx}
                  className={`w-1 rounded-full transition-transform duration-100 ${
                    isListening
                      ? 'bg-emerald-600 dark:bg-emerald-400'
                      : isAnswering
                        ? 'bg-teal-600 dark:bg-teal-400'
                        : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                  style={{ height: `${Math.round(dynamic * 24)}px` }}
                />
              );
            })}
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {isListening
              ? 'Speak naturally in English or Malayalam'
              : isAnswering
                ? `${teacherName} is speaking...`
                : 'Tap Start Listening or type below'}
          </span>
        </div>

        {(recognizedSpeech || interimSpeech) && (
          <p className="text-xs text-slate-800 dark:text-slate-100 leading-snug pt-1 border-t border-slate-100 dark:border-slate-800">
            <span className="font-medium text-teal-700 dark:text-teal-300">{studentName}: </span>
            <span>{recognizedSpeech}</span>
            {interimSpeech && <span className="text-slate-400 italic"> {interimSpeech}</span>}
          </p>
        )}

        {micPermissionError && (
          <p className="text-[11px] text-amber-700 dark:text-amber-300 leading-snug">
            {micPermissionError}
          </p>
        )}
      </div>

      {/* Required Question Mode controls */}
      <div className="flex flex-wrap items-center gap-1.5">
        {isListening ? (
          <button
            type="button"
            onClick={onStopListening}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 whitespace-nowrap"
          >
            <MicOff className="w-3.5 h-3.5" />
            Stop Listening
          </button>
        ) : (
          <button
            type="button"
            disabled={loadingChat}
            onClick={onStartListening}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap"
          >
            <Mic className="w-3.5 h-3.5" />
            Start Listening
          </button>
        )}

        <button
          type="button"
          onClick={onRepeatExplanation}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A] text-slate-700 dark:text-slate-200 hover:border-teal-600 whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Repeat Explanation
        </button>

        {status !== 'ready_to_resume' && (
          <button
            type="button"
            onClick={onEndQuestion}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A] text-slate-700 dark:text-slate-200 hover:border-slate-500 whitespace-nowrap"
          >
            <XCircle className="w-3.5 h-3.5" />
            End Question
          </button>
        )}

        <button
          type="button"
          onClick={onResumeLesson}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 whitespace-nowrap ml-auto"
        >
          <Play className="w-3.5 h-3.5" />
          Resume Lesson
        </button>
      </div>

      {/* Quick child-friendly doubt follow-up buttons */}
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          disabled={loadingChat}
          onClick={() =>
            onQuickFollowUp(
              'Teacher, I still did not understand that step. Can you explain it in a different, simpler way?',
              'repeat',
            )
          }
          className="px-2 py-1 text-[11px] rounded-md bg-white dark:bg-[#0D131A] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-600 whitespace-nowrap"
        >
          Didn&apos;t understand
        </button>
        <button
          type="button"
          disabled={loadingChat}
          onClick={() =>
            onQuickFollowUp('Can you show me another easy example?', 'example')
          }
          className="px-2 py-1 text-[11px] rounded-md bg-white dark:bg-[#0D131A] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-600 whitespace-nowrap"
        >
          Another example
        </button>
        {malayalamAllowed && (
          <button
            type="button"
            disabled={loadingChat}
            onClick={() =>
              onQuickFollowUp('Please explain just this doubt briefly in Malayalam.', 'doubt', true)
            }
            className="px-2 py-1 text-[11px] rounded-md bg-white dark:bg-[#0D131A] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-600 whitespace-nowrap"
          >
            Explain in Malayalam
          </button>
        )}
        <button
          type="button"
          disabled={loadingChat}
          onClick={() =>
            onQuickFollowUp('Yes, I understood this part now! Thank you, teacher.', 'confirm_understood')
          }
          className="px-2 py-1 text-[11px] rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-medium whitespace-nowrap"
        >
          Yes, I understood!
        </button>
      </div>

      {/* Manual text fallback if voice fails or mic denied */}
      <div className="flex items-center gap-1.5">
        <input
          type="text"
          value={manualQuestion}
          onChange={(e) => onManualQuestionChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && manualQuestion.trim()) {
              e.preventDefault();
              onSubmitManualQuestion();
            }
          }}
          placeholder="Or type your question here if microphone is unavailable..."
          className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A] text-slate-900 dark:text-slate-100"
        />
        <button
          type="button"
          disabled={loadingChat || !manualQuestion.trim()}
          onClick={onSubmitManualQuestion}
          aria-label="Send question"
          className="p-1.5 rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-40 shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
