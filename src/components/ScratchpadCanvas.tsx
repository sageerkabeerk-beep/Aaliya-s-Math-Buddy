import { useEffect, useRef, useState } from 'react';
import { Eraser, Maximize2, PenTool } from 'lucide-react';
import { buildBlackboardVisualSpec } from '../lib/blackboard-visuals.ts';
import type { DefinitionItem, WorkedExample } from '../types.ts';
import { BlackboardVisualSketch } from './BlackboardVisualSketch.tsx';

interface ScratchpadCanvasProps {
  teacherName?: string;
  subject?: string;
  chapterNumber?: number;
  chapterTitle?: string;
  visualMode?: string;
  workedExamples?: WorkedExample[];
  keyDefinitions?: DefinitionItem[];
  latestTeacherNote?: string;
  teacherLines?: string[];
  isWriting?: boolean;
  onExpandFullscreen?: () => void;
  onAskAboutDiagram?: (prompt: string) => void;
}

export function ScratchpadCanvas({
  teacherName = 'Meera Teacher',
  subject,
  chapterNumber,
  chapterTitle = 'Classroom Lesson',
  visualMode,
  workedExamples = [],
  keyDefinitions = [],
  latestTeacherNote,
  teacherLines = [],
  isWriting = false,
  onExpandFullscreen,
  onAskAboutDiagram,
}: ScratchpadCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [inkColor, setInkColor] = useState('#F8FAFC');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#123D42';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }, []);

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
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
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

  const handleUp = () => {
    drawingRef.current = false;
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#123D42';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  return (
    <div className="space-y-3">
      {/* Live Teacher Chalkboard Section */}
      <div className="rounded-xl border-2 border-[#784B2A] bg-[#143E3B] text-slate-50 p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2 border-b border-white/15 pb-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
            <PenTool className={`w-3.5 h-3.5 ${isWriting ? 'animate-pulse' : ''}`} />
            <span>
              {isWriting
                ? `${teacherName} is writing on the blackboard...`
                : `${teacherName}'s Blackboard`}
            </span>
          </div>
          {onExpandFullscreen && (
            <button
              type="button"
              onClick={onExpandFullscreen}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-300 text-slate-950 text-[11px] font-semibold hover:bg-amber-200"
            >
              <Maximize2 className="w-3 h-3" />
              Full Screen Board
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
          <div>
            {teacherLines.length > 0 ? (
              <ol className="space-y-1.5 text-xs sm:text-sm leading-relaxed">
                {teacherLines.map((line, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="font-mono text-amber-300 font-bold shrink-0">{i + 1}.</span>
                    <span className="whitespace-pre-wrap">{line}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-xs text-slate-200/80">
                Teacher notes and worked steps will appear here as the lesson progresses.
              </p>
            )}
          </div>

          <BlackboardVisualSketch
            compact
            spec={buildBlackboardVisualSpec({
              subject,
              chapterNumber,
              chapterTitle,
              visualMode,
              blackboardLines: teacherLines,
              latestTeacherNote,
              workedExamples,
              keyDefinitions,
            })}
            onAskAboutDiagram={onAskAboutDiagram}
          />
        </div>
      </div>

      {/* Student Rough Work Chalkboard */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] p-3">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-100">
            <PenTool className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
            <span>Your Rough Work Chalkboard</span>
          </div>
          <div className="flex items-center gap-2">
            {['#F8FAFC', '#FCD34D', '#5EEAD4'].map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Select chalk color ${c}`}
                onClick={() => setInkColor(c)}
                className={`w-5 h-5 rounded-full border ${
                  inkColor === c ? 'border-slate-900 dark:border-white scale-110' : 'border-slate-300'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Eraser className="w-3 h-3" />
              Clear
            </button>
          </div>
        </div>
        <canvas
          ref={canvasRef}
          width={680}
          height={180}
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerLeave={handleUp}
          className="w-full h-[145px] rounded-lg touch-none cursor-crosshair border border-teal-900/40"
        />
      </div>
    </div>
  );
}
