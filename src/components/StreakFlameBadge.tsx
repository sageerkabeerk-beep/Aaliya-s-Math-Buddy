import { useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Sparkles } from 'lucide-react';

interface StreakFlameBadgeProps {
  streakDays: number;
  studentName?: string;
  size?: 'sm' | 'md' | 'lg';
  align?: 'left' | 'right';
}

interface MilestoneInfo {
  title: string;
  message: string;
  nextGoal: number;
  tier: 'spark' | 'roll' | 'blaze' | 'legend';
}

const MILESTONE_GOALS = [3, 7, 14, 30, 60, 100];

function getMilestoneInfo(days: number): MilestoneInfo {
  const nextGoal = MILESTONE_GOALS.find((goal) => goal > days) ?? Math.ceil((days + 1) / 30) * 30;
  if (days >= 14) {
    return {
      title: 'Super Streak Champion',
      message: 'Amazing dedication! Two weeks or more of consecutive learning!',
      nextGoal,
      tier: 'legend',
    };
  }
  if (days >= 7) {
    return {
      title: 'Blazing Week Streak',
      message: 'A full week of daily practice — your flame is burning bright!',
      nextGoal,
      tier: 'blaze',
    };
  }
  if (days >= 3) {
    return {
      title: 'On a Roll',
      message: 'Consecutive days build strong memory. Keep the spark growing!',
      nextGoal,
      tier: 'roll',
    };
  }
  return {
    title: 'Spark Lit',
    message: 'Awesome start! Come back tomorrow to grow your flame streak.',
    nextGoal,
    tier: 'spark',
  };
}

export function StreakFlameBadge({
  streakDays,
  studentName,
  size = 'md',
  align = 'right',
}: StreakFlameBadgeProps) {
  const safeDays = Math.max(0, Math.floor(streakDays));
  const [open, setOpen] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const info = useMemo(() => getMilestoneInfo(safeDays), [safeDays]);
  const prevGoal = useMemo(() => {
    const passed = MILESTONE_GOALS.filter((g) => g <= safeDays);
    return passed.length > 0 ? passed[passed.length - 1]! : 0;
  }, [safeDays]);
  const progressPct = Math.min(
    100,
    Math.max(8, Math.round(((safeDays - prevGoal) / Math.max(1, info.nextGoal - prevGoal)) * 100)),
  );

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const handleClick = () => {
    setBurstKey((k) => k + 1);
    setOpen((prev) => !prev);
  };

  const containerColors =
    info.tier === 'legend'
      ? 'border-orange-400/90 bg-gradient-to-r from-amber-50 via-orange-50 to-rose-50 dark:border-orange-500/70 dark:from-amber-950/60 dark:via-orange-950/50 dark:to-rose-950/40 shadow-sm shadow-orange-500/15'
      : info.tier === 'blaze'
        ? 'border-orange-300 dark:border-orange-600/60 bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/50 dark:to-orange-950/40 shadow-sm shadow-amber-500/10'
        : 'border-amber-300/90 dark:border-amber-700/60 bg-amber-50/90 dark:bg-amber-950/40';

  const iconWrapperSize =
    size === 'sm' ? 'w-6 h-6' : size === 'lg' ? 'w-10 h-10' : 'w-8 h-8';
  const flameSize =
    size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-6 h-6' : 'w-5 h-5';
  const wrapperPadding =
    size === 'sm'
      ? 'pl-1.5 pr-2.5 py-1 gap-1.5'
      : size === 'lg'
        ? 'pl-2.5 pr-4 py-2 gap-3'
        : 'pl-2 pr-3 py-1.5 gap-2';

  const emberCount = info.tier === 'legend' ? 3 : info.tier === 'blaze' ? 2 : info.tier === 'roll' ? 1 : 0;

  return (
    <div ref={containerRef} className="relative inline-flex items-center shrink-0">
      <button
        key={burstKey}
        type="button"
        onClick={handleClick}
        aria-expanded={open}
        aria-label={`${safeDays} day learning streak. Click for streak details.`}
        className={`group inline-flex items-center rounded-xl border transition-all duration-200 cursor-pointer hover:shadow-md hover:border-orange-400 dark:hover:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-400/60 ${containerColors} ${wrapperPadding} ${
          burstKey > 0 ? 'animate-streak-pop' : ''
        }`}
      >
        {/* Animated flame + warm radial glow + subtle rising embers */}
        <span className={`relative inline-flex items-center justify-center shrink-0 ${iconWrapperSize}`}>
          <span
            aria-hidden="true"
            className="animate-streak-glow absolute inset-0 rounded-full bg-gradient-to-t from-orange-500/45 via-amber-400/35 to-yellow-300/20 blur-[5px]"
          />
          {emberCount >= 1 && (
            <span
              aria-hidden="true"
              style={{ ['--ember-x' as string]: '4px', animationDelay: '0.1s' }}
              className="animate-streak-ember absolute top-0 left-1/2 w-1 h-1 rounded-full bg-orange-400"
            />
          )}
          {emberCount >= 2 && (
            <span
              aria-hidden="true"
              style={{ ['--ember-x' as string]: '-5px', animationDelay: '0.8s' }}
              className="animate-streak-ember absolute top-0.5 left-1/2 w-1 h-1 rounded-full bg-amber-300"
            />
          )}
          {emberCount >= 3 && (
            <span
              aria-hidden="true"
              style={{ ['--ember-x' as string]: '1px', animationDelay: '1.35s' }}
              className="animate-streak-ember absolute top-0 left-1/2 w-1.5 h-1.5 rounded-full bg-rose-400"
            />
          )}
          <Flame
            aria-hidden="true"
            className={`relative z-10 animate-streak-flicker ${flameSize} ${
              info.tier === 'legend'
                ? 'text-rose-500 fill-orange-400 dark:text-amber-300 dark:fill-orange-500'
                : 'text-orange-600 fill-amber-400 dark:text-amber-300 dark:fill-orange-500'
            }`}
          />
        </span>

        {/* Streak count text */}
        {size === 'lg' ? (
          <span className="flex flex-col text-left leading-tight">
            <span className="font-display text-2xl font-bold font-mono-num text-orange-700 dark:text-amber-300">
              {safeDays} day{safeDays === 1 ? '' : 's'}
            </span>
            <span className="text-[11px] font-medium text-amber-800/80 dark:text-amber-200/80">
              {info.title}
            </span>
          </span>
        ) : size === 'sm' ? (
          <span className="flex items-baseline gap-1 leading-none">
            <span className="font-mono-num text-sm font-bold text-orange-700 dark:text-amber-300">
              {safeDays}
            </span>
            <span className="hidden sm:inline text-[11px] font-semibold text-amber-800 dark:text-amber-200 whitespace-nowrap">
              day streak
            </span>
            <span className="sm:hidden text-[11px] font-semibold text-amber-800 dark:text-amber-200">
              d
            </span>
          </span>
        ) : (
          <span className="flex flex-col text-left leading-tight">
            <span className="font-mono-num text-sm font-bold text-orange-700 dark:text-amber-300 whitespace-nowrap">
              {safeDays} Day{safeDays === 1 ? '' : 's'} Streak
            </span>
            <span className="text-[10px] font-medium text-amber-800/80 dark:text-amber-200/80 whitespace-nowrap">
              {info.title}
            </span>
          </span>
        )}
      </button>

      {/* Celebration popover */}
      {open && (
        <div
          role="dialog"
          aria-label="Daily streak details"
          className={`absolute top-full mt-2 z-50 w-64 rounded-xl border border-amber-200 dark:border-amber-700/70 bg-white dark:bg-[#151E29] shadow-xl p-4 space-y-3 ${
            align === 'left' ? 'left-0' : 'right-0'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-orange-600 dark:text-amber-400">
                Consecutive Learning
              </p>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-1.5">
                {info.title}
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              </h3>
            </div>
            <span className="font-mono-num text-lg font-bold text-orange-600 dark:text-amber-300">
              {safeDays}d
            </span>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {studentName ? `Way to go, ${studentName}! ` : ''}
            {info.message}
          </p>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
              <span>{safeDays} days</span>
              <span>Next goal: {info.nextGoal} days</span>
            </div>
            <div className="h-2 w-full rounded-full bg-amber-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 transition-all duration-500"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
