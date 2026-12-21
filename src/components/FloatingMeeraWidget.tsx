import { useRef, useState } from 'react';
import { EyeOff, GripHorizontal, Hand, Volume2 } from 'lucide-react';
import { GENERATED_IMAGES, type QuestionModeStatus } from '../types.ts';

interface FloatingMeeraWidgetProps {
  teacherName: string;
  chapterLabel: string;
  isSpeaking: boolean;
  questionModeActive: boolean;
  questionStatus: QuestionModeStatus;
  size: 'compact' | 'standard' | 'large';
  position: { x: number; y: number };
  onPositionChange: (pos: { x: number; y: number }) => void;
  onRaiseHand: () => void;
  onHide: () => void;
}

export function FloatingMeeraWidget({
  teacherName,
  chapterLabel,
  isSpeaking,
  questionModeActive,
  questionStatus,
  size,
  position,
  onPositionChange,
  onRaiseHand,
  onHide,
}: FloatingMeeraWidgetProps) {
  const dragOriginRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const [dragging, setDragging] = useState(false);

  const widthClass =
    size === 'compact' ? 'w-56' : size === 'large' ? 'w-72' : 'w-64';

  const statusText = questionModeActive
    ? questionStatus === 'listening'
      ? 'Listening...'
      : questionStatus === 'processing'
        ? 'Thinking...'
        : 'Question Mode'
    : isSpeaking
      ? 'Teaching...'
      : 'Ready to help';

  return (
    <div
      style={{
        left: `${Math.max(12, position.x)}px`,
        top: `${Math.max(72, position.y)}px`,
      }}
      className={`fixed z-40 ${widthClass} rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-[#151E29]/95 shadow-xl backdrop-blur-md overflow-hidden select-none`}
    >
      <div
        onPointerDown={(e) => {
          dragOriginRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origX: position.x,
            origY: position.y,
          };
          setDragging(true);
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!dragOriginRef.current) return;
          const dx = e.clientX - dragOriginRef.current.startX;
          const dy = e.clientY - dragOriginRef.current.startY;
          const maxX = Math.max(20, window.innerWidth - 280);
          const maxY = Math.max(80, window.innerHeight - 160);
          onPositionChange({
            x: Math.min(maxX, Math.max(12, dragOriginRef.current.origX + dx)),
            y: Math.min(maxY, Math.max(72, dragOriginRef.current.origY + dy)),
          });
        }}
        onPointerUp={() => {
          dragOriginRef.current = null;
          setDragging(false);
        }}
        className={`px-3 py-1.5 bg-slate-100/90 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between ${
          dragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
          <GripHorizontal className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{teacherName}</span>
        </div>
        <button
          type="button"
          onClick={onHide}
          aria-label="Hide floating teacher companion"
          className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500"
        >
          <EyeOff className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-3 flex items-center gap-3">
        <div className="relative shrink-0">
          <img
            src={GENERATED_IMAGES.teacherAvatar}
            alt={teacherName}
            referrerPolicy="no-referrer"
            className={`w-12 h-12 rounded-full object-cover border-2 ${
              isSpeaking
                ? 'border-teal-600 dark:border-teal-400'
                : 'border-slate-200 dark:border-slate-700'
            }`}
          />
          {isSpeaking && (
            <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-teal-700 text-white flex items-center justify-center">
              <Volume2 className="w-3 h-3" />
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
            {statusText}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {chapterLabel}
          </div>
          <button
            type="button"
            onClick={onRaiseHand}
            className="mt-2 w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-amber-600 text-white hover:bg-amber-700 transition-colors"
          >
            <Hand className="w-3.5 h-3.5" />
            Raise Hand
          </button>
        </div>
      </div>
    </div>
  );
}
