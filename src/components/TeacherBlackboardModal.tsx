import { useEffect, useRef, useState } from 'react';
import {
  Eraser,
  Maximize2,
  Minimize2,
  PenTool,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  buildBlackboardVisualSpec,
} from '../lib/blackboard-visuals.ts';
import {
  VOICE_SPEED_OPTIONS,
  type VoiceSpeedId,
} from '../lib/voice-models.ts';
import type { DefinitionItem, WorkedExample } from '../types.ts';
import { BlackboardVisualSketch } from './BlackboardVisualSketch.tsx';

interface TeacherBlackboardModalProps {
  isOpen: boolean;
  teacherName: string;
  subject?: string;
  chapterNumber?: number;
  chapterTitle: string;
  visualMode?: string;
  workedExamples?: WorkedExample[];
  keyDefinitions?: DefinitionItem[];
  lines: string[];
  writeCycle: number;
  isWriting: boolean;
  isSpeaking: boolean;
  voiceEnabled: boolean;
  voiceSpeed?: VoiceSpeedId;
  onChangeVoiceSpeed?: (speed: VoiceSpeedId) => void;
  autoOpenOnWrite: boolean;
  latestTeacherNote?: string;
  onToggleAutoOpen: () => void;
  onToggleVoice: () => void;
  onSpeakBoard: () => void;
  onSendQuickReply?: (text: string) => void;
  onClose: () => void;
}

export function TeacherBlackboardModal({
  isOpen,
  teacherName,
  subject,
  chapterNumber,
  chapterTitle,
  visualMode,
  workedExamples = [],
  keyDefinitions = [],
  lines,
  writeCycle,
  isWriting,
  isSpeaking,
  voiceEnabled,
  voiceSpeed = 0.85,
  onChangeVoiceSpeed,
  autoOpenOnWrite,
  latestTeacherNote,
  onToggleAutoOpen,
  onToggleVoice,
  onSpeakBoard,
  onSendQuickReply,
  onClose,
}: TeacherBlackboardModalProps) {
  const [visualView, setVisualView] = useState<'live' | 'worked'>('live');
  const [workedIdx, setWorkedIdx] = useState(0);
  const [revealedCount, setRevealedCount] = useState(0);
  const [typedLastLine, setTypedLastLine] = useState('');
  const [replaySeed, setReplaySeed] = useState(0);
  const [chalkPadOpen, setChalkPadOpen] = useState(false);
  const [inkColor, setChalkColor] = useState('#F8FAFC');
  const [replyText, setReplyText] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  // Keyboard Escape closes full-screen blackboard cleanly
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Progressive chalk-writing reveal line-by-line & character-by-character
  useEffect(() => {
    if (!isOpen) return;
    if (lines.length === 0) {
      setRevealedCount(0);
      setTypedLastLine('');
      return;
    }

    let cancelled = false;
    let lineIdx = 0;
    let charIdx = 0;
    setRevealedCount(0);
    setTypedLastLine('');

    const stepMs = Math.max(16, Math.round(22 / Math.max(0.7, voiceSpeed)));
    const timer = window.setInterval(() => {
      if (cancelled) return;
      const target = String(lines[lineIdx] ?? '').trim();
      if (!target) {
        lineIdx += 1;
        charIdx = 0;
        if (lineIdx >= lines.length) {
          setRevealedCount(lines.length);
          setTypedLastLine('');
          window.clearInterval(timer);
        }
        return;
      }

      charIdx += 2;
      if (charIdx >= target.length) {
        lineIdx += 1;
        charIdx = 0;
        setRevealedCount(lineIdx);
        setTypedLastLine('');
        if (lineIdx >= lines.length) {
          window.clearInterval(timer);
        }
      } else {
        setRevealedCount(lineIdx);
        setTypedLastLine(target.slice(0, charIdx));
      }
    }, stepMs);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [isOpen, writeCycle, replaySeed, lines, voiceSpeed]);

  // Initialize optional rough-work student chalk canvas
  useEffect(() => {
    if (!isOpen || !chalkPadOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#0F3633';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }, [isOpen, chalkPadOpen]);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    drawingRef.current = true;
    const pos = getPos(e);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const pos = getPos(e);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  };

  const handleClearPad = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.fillStyle = '#0F3633';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  if (!isOpen) return null;

  const isStillRevealing = isWriting || revealedCount < lines.length;
  const activeExample =
    workedExamples.length > 0 ? workedExamples[workedIdx % workedExamples.length] : undefined;
  const visualSpec = buildBlackboardVisualSpec({
    subject,
    chapterNumber,
    chapterTitle,
    visualMode,
    blackboardLines:
      visualView === 'worked' && activeExample
        ? [activeExample.problem, ...activeExample.steps, activeExample.answer]
        : lines,
    latestTeacherNote: visualView === 'worked' ? undefined : latestTeacherNote,
    workedExamples: activeExample ? [activeExample] : workedExamples,
    keyDefinitions,
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Full-screen classroom blackboard"
      className="fixed inset-0 z-50 bg-[#0A1417]/95 flex flex-col p-3 sm:p-5"
    >
      {/* Framed Wooden Slate Blackboard */}
      <div className="flex-1 min-h-0 flex flex-col rounded-2xl border-[6px] border-[#784B2A] bg-[#143E3B] shadow-2xl overflow-hidden">
        {/* Top Chalkboard Header */}
        <div className="px-4 sm:px-6 py-3 border-b border-white/15 bg-[#103330] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h2 className="font-display text-base sm:text-xl font-bold text-amber-200 truncate">
                {chapterTitle}
              </h2>
              {isStillRevealing && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-200">
                  <PenTool className="w-3.5 h-3.5 animate-pulse" />
                  {teacherName} is writing...
                </span>
              )}
            </div>
            <p className="text-xs text-slate-200/80">
              {teacherName} · Full-Screen Chalkboard
              {isSpeaking ? ' · Speaking live' : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-200 cursor-pointer select-none px-2 py-1 rounded-md hover:bg-white/10">
              <input
                type="checkbox"
                checked={autoOpenOnWrite}
                onChange={onToggleAutoOpen}
                className="rounded accent-amber-400"
              />
              Auto-fullscreen when writing
            </label>

            <button
              type="button"
              onClick={() => setReplaySeed((s) => s + 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-white/20 text-slate-100 hover:bg-white/10"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Replay
            </button>

            <button
              type="button"
              onClick={() => setChalkPadOpen((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                chalkPadOpen
                  ? 'border-amber-300 bg-amber-300/20 text-amber-100'
                  : 'border-white/20 text-slate-100 hover:bg-white/10'
              }`}
            >
              <PenTool className="w-3.5 h-3.5" />
              {chalkPadOpen ? 'Hide Chalk Pad' : 'Rough Work Pad'}
            </button>

            {onChangeVoiceSpeed && (
              <div
                role="group"
                aria-label="Adjust teacher voice speed"
                className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#0A2523] border border-white/15"
              >
                {VOICE_SPEED_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onChangeVoiceSpeed(opt.value)}
                    title={opt.label}
                    className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors ${
                      voiceSpeed === opt.value
                        ? 'bg-amber-300 text-slate-950'
                        : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    {opt.shortLabel}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={onSpeakBoard}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-white/20 text-slate-100 hover:bg-white/10"
            >
              <Volume2 className="w-3.5 h-3.5" />
              Read Board
            </button>

            <button
              type="button"
              onClick={onToggleVoice}
              aria-label="Toggle voice"
              className="p-1.5 rounded-lg border border-white/20 text-slate-100 hover:bg-white/10"
            >
              {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-300 text-slate-950 hover:bg-amber-200"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              Exit Full Screen
            </button>
          </div>
        </div>

        {/* Main Slate Surface */}
        <div
          className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-8 flex flex-col lg:flex-row gap-6"
          style={{
            backgroundImage:
              'repeating-linear-gradient(to bottom, transparent 0px, transparent 43px, rgba(255,255,255,0.035) 44px)',
          }}
        >
          {/* Teacher's Written Blackboard Steps */}
          <div className="lg:w-7/12 space-y-5">
            {lines.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <p className="text-lg sm:text-xl text-slate-100/90 font-medium">
                  {isWriting
                    ? `${teacherName} is picking up chalk to write on the board...`
                    : 'Waiting for teacher notes on the blackboard.'}
                </p>
              </div>
            ) : (
              <ol className="space-y-4 sm:space-y-5">
                {lines.slice(0, revealedCount).map((line, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-3.5 text-lg sm:text-2xl leading-relaxed text-slate-50 font-medium tracking-wide"
                  >
                    <span className="font-mono text-sm sm:text-base font-bold text-amber-300 mt-1.5 shrink-0">
                      {idx + 1}.
                    </span>
                    <span className="whitespace-pre-wrap">{line}</span>
                  </li>
                ))}
                {typedLastLine && revealedCount < lines.length && (
                  <li className="flex items-start gap-3.5 text-lg sm:text-2xl leading-relaxed text-cyan-100 font-medium tracking-wide">
                    <span className="font-mono text-sm sm:text-base font-bold text-amber-300 mt-1.5 shrink-0">
                      {revealedCount + 1}.
                    </span>
                    <span className="whitespace-pre-wrap">
                      {typedLastLine}
                      <span className="inline-block w-2 h-6 bg-amber-300 ml-1 align-middle animate-pulse" />
                    </span>
                  </li>
                )}
              </ol>
            )}

            {/* Teacher Spoken Caption */}
            {latestTeacherNote && (
              <div className="mt-6 pt-4 border-t border-white/15">
                <div className="text-xs font-semibold uppercase tracking-wider text-amber-200/80 mb-1.5">
                  {teacherName} says
                </div>
                <p className="text-sm sm:text-base text-slate-100/90 leading-relaxed whitespace-pre-wrap">
                  {latestTeacherNote}
                </p>
              </div>
            )}
          </div>

          {/* Right Blackboard Pane: Chalk Visual Example + Optional Rough Work Pad */}
          <div className="lg:w-5/12 flex flex-col gap-4 shrink-0">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-amber-200">
                  Visual Example on Board
                </span>
                {workedExamples.length > 0 && (
                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#0A2523] border border-white/15">
                    <button
                      type="button"
                      onClick={() => setVisualView('live')}
                      className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors ${
                        visualView === 'live'
                          ? 'bg-amber-300 text-slate-950'
                          : 'text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      Live Class
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisualView('worked')}
                      className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors ${
                        visualView === 'worked'
                          ? 'bg-amber-300 text-slate-950'
                          : 'text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      Worked Example
                    </button>
                  </div>
                )}
              </div>

              <BlackboardVisualSketch
                spec={visualSpec}
                onAskAboutDiagram={onSendQuickReply}
              />

              {visualView === 'worked' && activeExample && (
                <div className="rounded-xl border border-white/15 bg-[#0F3633] p-3 text-xs text-slate-100 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-teal-200">{activeExample.title}</span>
                    {workedExamples.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setWorkedIdx((i) => (i + 1) % workedExamples.length)}
                        className="px-2 py-0.5 rounded border border-white/20 text-[11px] text-amber-200 hover:bg-white/10"
                      >
                        Next Example
                      </button>
                    )}
                  </div>
                  <p className="text-slate-200">{activeExample.problem}</p>
                  <p className="font-mono text-amber-200">Answer: {activeExample.answer}</p>
                </div>
              )}
            </div>

            {chalkPadOpen && (
              <div className="flex flex-col rounded-xl border border-white/20 bg-[#0F3633] p-3 shrink-0">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-semibold text-amber-200">
                    Your Rough Work Chalk
                  </span>
                  <div className="flex items-center gap-1.5">
                    {['#F8FAFC', '#FCD34D', '#5EEAD4'].map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`Select chalk ${c}`}
                        onClick={() => setChalkColor(c)}
                        className={`w-5 h-5 rounded-full border ${
                          inkColor === c ? 'border-white scale-110' : 'border-white/30'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                    <button
                      type="button"
                      onClick={handleClearPad}
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded border border-white/20 text-slate-100 hover:bg-white/10"
                    >
                      <Eraser className="w-3 h-3" />
                      Clear
                    </button>
                  </div>
                </div>
                <canvas
                  ref={canvasRef}
                  width={640}
                  height={320}
                  onPointerDown={handleDown}
                  onPointerMove={handleMove}
                  onPointerUp={() => {
                    drawingRef.current = false;
                  }}
                  onPointerLeave={() => {
                    drawingRef.current = false;
                  }}
                  className="w-full h-[200px] rounded-lg touch-none cursor-crosshair border border-white/15"
                />
              </div>
            )}
          </div>
        </div>

        {/* Bottom Chalk Tray + Quick Reply Bar */}
        <div className="px-4 sm:px-6 py-2.5 border-t border-white/15 bg-[#103330] flex flex-wrap items-center justify-between gap-3 shrink-0">
          {onSendQuickReply ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = replyText.trim();
                if (!trimmed) return;
                setReplyText('');
                onSendQuickReply(trimmed);
              }}
              className="flex-1 min-w-[240px] flex items-center gap-2"
            >
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={`Answer ${teacherName} or ask a question right from the board...`}
                className="flex-1 min-w-0 px-3 py-1.5 text-sm rounded-lg border border-white/25 bg-[#0C2725] text-white placeholder:text-slate-300/60 focus:outline-none focus:ring-2 focus:ring-amber-300"
              />
              <button
                type="submit"
                disabled={!replyText.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold hover:bg-teal-500 disabled:opacity-40"
              >
                <Send className="w-3.5 h-3.5" />
                Send
              </button>
            </form>
          ) : (
            <div className="text-xs text-slate-300">
              Press <kbd className="px-1.5 py-0.5 rounded bg-white/10">Esc</kbd> to return to classroom
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close full-screen blackboard"
            className="inline-flex items-center gap-1 text-xs text-slate-200 hover:text-white"
          >
            <X className="w-4 h-4" />
            Back to Classroom
          </button>
        </div>
      </div>
    </div>
  );
}

export { Maximize2 };
