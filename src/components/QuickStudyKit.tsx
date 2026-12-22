import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  FileText,
  HelpCircle,
  MessageSquarePlus,
  NotebookPen,
  Pause,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
  XCircle,
} from 'lucide-react';
import { isMathSubject } from '../lib/subjects.ts';
import type { TextbookChapter } from '../types.ts';

interface QuickStudyKitProps {
  chapter: TextbookChapter;
  compact?: boolean;
  onAskTeacher?: (prompt: string) => void;
}

type KitTab = 'quiz' | 'cheatsheet' | 'notes';

interface MiniQuestion {
  id: string;
  badge: string;
  prompt: string;
  options: string[];
  answer: string;
  explanation: string;
}

interface SavedDoubt {
  id: string;
  text: string;
  resolved: boolean;
}

const NOTES_PREFIX = 'mathbuddy_notes_v1_';
const DOUBTS_PREFIX = 'mathbuddy_doubts_v1_';
const GOALS_PREFIX = 'mathbuddy_goals_v1_';
const TIMER_PRESETS = [5, 10, 15, 25] as const;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}

function shuffleList<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  let s = seed + 1;
  for (let i = arr.length - 1; i > 0; i -= 1) {
    s = (s * 1664525 + 1013904223) % 4294967296;
    const j = s % (i + 1);
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

function buildMiniQuiz(chapter: TextbookChapter, seed: number): MiniQuestion[] {
  const isMath = isMathSubject(chapter.subject);
  const defs = (Array.isArray(chapter.keyDefinitions) ? chapter.keyDefinitions : []).filter(
    (d) => d && d.term?.trim() && d.definitionEn?.trim(),
  );
  const formulas = (Array.isArray(chapter.formulas) ? chapter.formulas : []).filter(
    (f) => f && f.label?.trim() && f.expression?.trim(),
  );

  const questions: MiniQuestion[] = [];
  const allTerms = defs.map((d) => d.term.trim());
  const allExprs = formulas.map((f) => f.expression.trim());

  // Definition -> pick matching term
  defs.forEach((def, idx) => {
    const term = def.term.trim();
    const distractorPool = [
      ...allTerms.filter((t) => t !== term),
      ...formulas.map((f) => f.label.trim()).filter((t) => t !== term),
      'Expanded Form',
      'Estimation',
      'Pattern Rule',
      'Unit Value',
    ];
    const uniqueDistractors = Array.from(new Set(distractorPool)).slice(0, 8);
    const picked = shuffleList(uniqueDistractors, seed + idx * 17).slice(0, 3);
    if (picked.length < 2) return;
    questions.push({
      id: `def-q-${idx}`,
      badge: 'Definition',
      prompt: `Which concept matches: "${def.definitionEn.trim()}"`,
      options: shuffleList([term, ...picked], seed + idx * 31),
      answer: term,
      explanation: `${term}: ${def.definitionEn.trim()}`,
    });
  });

  // Formula / Fact -> pick matching expression
  formulas.forEach((f, idx) => {
    const expr = f.expression.trim();
    const distractorPool = [
      ...allExprs.filter((e) => e !== expr),
      'Value = Base × 2',
      'Sum ÷ Total Parts',
      'Next Term = n + 1',
    ];
    const uniqueDistractors = Array.from(new Set(distractorPool)).slice(0, 6);
    const picked = shuffleList(uniqueDistractors, seed + 100 + idx * 19).slice(0, 3);
    if (picked.length < 2) return;
    questions.push({
      id: `fml-q-${idx}`,
      badge: isMath ? 'Formula' : 'Key Fact',
      prompt: `Choose the correct ${isMath ? 'formula' : 'rule/fact'} for: ${f.label.trim()}`,
      options: shuffleList([expr, ...picked], seed + 100 + idx * 29),
      answer: expr,
      explanation: `${f.label.trim()} → ${expr}${f.note ? ` (${f.note})` : ''}`,
    });
  });

  return shuffleList(questions, seed).slice(0, 6);
}

function formatTimer(seconds: number): string {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function QuickStudyKit({ chapter, compact = false, onAskTeacher }: QuickStudyKitProps) {
  const isMath = isMathSubject(chapter.subject);
  const [tab, setTab] = useState<KitTab>('quiz');

  // Mini Quiz state
  const [quizSeed, setQuizSeed] = useState(1);
  const [qIndex, setQIndex] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);

  // Study notes & doubts state
  const [notes, setNotes] = useState('');
  const [doubts, setDoubts] = useState<SavedDoubt[]>([]);
  const [newDoubt, setNewDoubt] = useState('');
  const [checkedGoals, setCheckedGoals] = useState<Record<number, boolean>>({});
  const [copiedMsg, setCopiedMsg] = useState(false);

  // Focus timer state (lightweight 1s interval only while running)
  const [timerMinutes, setTimerMinutes] = useState<number>(10);
  const [secondsLeft, setSecondsLeft] = useState<number>(10 * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  const questions = useMemo(() => buildMiniQuiz(chapter, quizSeed), [chapter, quizSeed]);
  const activeQ = questions[qIndex] ?? null;
  const quizComplete = questions.length > 0 && answeredCount >= questions.length;

  useEffect(() => {
    setQIndex(0);
    setSelectedOpt(null);
    setScore(0);
    setAnsweredCount(0);
    setNotes(readJson<string>(`${NOTES_PREFIX}${chapter.id}`, ''));
    setDoubts(readJson<SavedDoubt[]>(`${DOUBTS_PREFIX}${chapter.id}`, []));
    setCheckedGoals(readJson<Record<number, boolean>>(`${GOALS_PREFIX}${chapter.id}`, {}));
    setNewDoubt('');
  }, [chapter.id]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const handleSelectOption = (opt: string) => {
    if (!activeQ || selectedOpt !== null) return;
    setSelectedOpt(opt);
    setAnsweredCount((c) => c + 1);
    if (opt === activeQ.answer) {
      setScore((s) => s + 1);
    }
  };

  const handleNextQuestion = () => {
    setSelectedOpt(null);
    setQIndex((prev) => Math.min(questions.length - 1, prev + 1));
  };

  const handleRestartQuiz = () => {
    setQuizSeed((s) => s + 1);
    setQIndex(0);
    setSelectedOpt(null);
    setScore(0);
    setAnsweredCount(0);
  };

  const handleNotesChange = (value: string) => {
    setNotes(value);
    writeJson(`${NOTES_PREFIX}${chapter.id}`, value);
  };

  const handleAddDoubt = () => {
    const trimmed = newDoubt.trim();
    if (!trimmed) return;
    const next: SavedDoubt[] = [
      { id: `${Date.now()}`, text: trimmed, resolved: false },
      ...doubts,
    ];
    setDoubts(next);
    writeJson(`${DOUBTS_PREFIX}${chapter.id}`, next);
    setNewDoubt('');
  };

  const handleToggleDoubt = (id: string) => {
    const next = doubts.map((d) => (d.id === id ? { ...d, resolved: !d.resolved } : d));
    setDoubts(next);
    writeJson(`${DOUBTS_PREFIX}${chapter.id}`, next);
  };

  const handleDeleteDoubt = (id: string) => {
    const next = doubts.filter((d) => d.id !== id);
    setDoubts(next);
    writeJson(`${DOUBTS_PREFIX}${chapter.id}`, next);
  };

  const handleToggleGoal = (idx: number) => {
    const next = { ...checkedGoals, [idx]: !checkedGoals[idx] };
    setCheckedGoals(next);
    writeJson(`${GOALS_PREFIX}${chapter.id}`, next);
  };

  const handleCopyNotes = async () => {
    const summaryLines = [
      `${chapter.subject} — Ch. ${chapter.chapterNumber}: ${chapter.title}`,
      notes.trim() ? `\nNotes:\n${notes.trim()}` : '',
      doubts.length > 0
        ? `\nDoubts:\n${doubts.map((d) => `${d.resolved ? '[x]' : '[ ]'} ${d.text}`).join('\n')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(summaryLines);
      setCopiedMsg(true);
      window.setTimeout(() => setCopiedMsg(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const timerPct = timerMinutes > 0
    ? Math.max(0, Math.min(100, ((timerMinutes * 60 - secondsLeft) / (timerMinutes * 60)) * 100))
    : 0;
  const doneGoalsCount = (chapter.learningObjectives ?? []).filter((_, i) => checkedGoals[i]).length;

  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-4'}>
      {/* Sub-navigation + compact Focus Timer bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80">
          <button
            type="button"
            onClick={() => setTab('quiz')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'quiz'
                ? 'bg-white dark:bg-[#151E29] text-teal-800 dark:text-teal-300 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <HelpCircle className="w-3 h-3" />
            Quick Check
          </button>
          <button
            type="button"
            onClick={() => setTab('cheatsheet')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'cheatsheet'
                ? 'bg-white dark:bg-[#151E29] text-teal-800 dark:text-teal-300 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <FileText className="w-3 h-3" />
            Cheat Sheet
          </button>
          <button
            type="button"
            onClick={() => setTab('notes')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'notes'
                ? 'bg-white dark:bg-[#151E29] text-teal-800 dark:text-teal-300 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <NotebookPen className="w-3 h-3" />
            My Notes
            {doubts.filter((d) => !d.resolved).length > 0 && (
              <span className="ml-0.5 text-[10px] font-mono-num text-amber-600 dark:text-amber-400">
                ({doubts.filter((d) => !d.resolved).length})
              </span>
            )}
          </button>
        </div>

        {/* Calm Focus Timer */}
        <div className="flex items-center gap-1.5 text-[11px]">
          <Clock className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
          <select
            aria-label="Focus timer minutes"
            value={timerMinutes}
            onChange={(e) => {
              const m = Number(e.target.value);
              setTimerRunning(false);
              setTimerMinutes(m);
              setSecondsLeft(m * 60);
            }}
            className="px-1 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D131A] text-[11px] font-mono-num"
          >
            {TIMER_PRESETS.map((m) => (
              <option key={m} value={m}>
                {m}m
              </option>
            ))}
          </select>
          <span
            className={`font-mono-num font-semibold w-11 text-center ${
              secondsLeft === 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-slate-800 dark:text-slate-100'
            }`}
          >
            {formatTimer(secondsLeft)}
          </span>
          <button
            type="button"
            onClick={() => {
              if (secondsLeft === 0) setSecondsLeft(timerMinutes * 60);
              setTimerRunning((r) => !r);
            }}
            title={timerRunning ? 'Pause timer' : 'Start focus timer'}
            className="p-1 rounded bg-teal-700 text-white hover:bg-teal-800"
          >
            {timerRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setTimerRunning(false);
              setSecondsLeft(timerMinutes * 60);
            }}
            title="Reset timer"
            className="p-1 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Timer thin progress bar (only visible when started or completed) */}
      {(timerRunning || secondsLeft < timerMinutes * 60) && (
        <div className="space-y-1">
          <div className="h-1 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-teal-600 transition-all duration-500"
              style={{ width: `${timerPct}%` }}
            />
          </div>
          {secondsLeft === 0 && (
            <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
              Great focus sprint! Take a quick stretch break.
            </p>
          )}
        </div>
      )}

      {/* TAB 1: INSTANT MINI QUIZ */}
      {tab === 'quiz' && (
        <div className="space-y-3">
          {questions.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-4 text-center text-xs text-slate-500 dark:text-slate-400">
              Add key definitions or formulas to this chapter to unlock instant Quick Check questions.
            </div>
          ) : quizComplete && selectedOpt === null ? (
            <div className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/30 p-5 text-center space-y-2">
              <CheckCircle2 className="w-7 h-7 text-teal-600 dark:text-teal-400 mx-auto" />
              <h4 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                Quick Check Complete: {score} / {questions.length}
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {score === questions.length
                  ? 'Perfect score! You really understand this chapter.'
                  : score >= Math.ceil(questions.length / 2)
                    ? 'Nice job! Try one more shuffled round to aim for full marks.'
                    : 'Good effort! Glance at the Cheat Sheet and give it another try.'}
              </p>
              <button
                type="button"
                onClick={handleRestartQuiz}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Shuffle &amp; Try Again
              </button>
            </div>
          ) : activeQ ? (
            <>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                <span>
                  Question {qIndex + 1} of {questions.length} ·{' '}
                  <strong className="text-teal-700 dark:text-teal-400 font-sans">{activeQ.badge}</strong>
                </span>
                <span>Score: {score}/{answeredCount}</span>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0D131A] border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                {activeQ.prompt}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {activeQ.options.map((opt) => {
                  const chosen = selectedOpt === opt;
                  const isCorrect = opt === activeQ.answer;
                  const reveal = selectedOpt !== null;
                  let style =
                    'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151E29] text-slate-800 dark:text-slate-100 hover:border-teal-400 hover:bg-teal-50/40 dark:hover:bg-teal-950/20';
                  if (reveal && isCorrect) {
                    style =
                      'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 font-semibold';
                  } else if (reveal && chosen && !isCorrect) {
                    style =
                      'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200';
                  } else if (reveal) {
                    style = 'border-slate-200/70 dark:border-slate-800 text-slate-400 dark:text-slate-500';
                  }

                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={reveal}
                      onClick={() => handleSelectOption(opt)}
                      className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors flex items-start gap-2 ${style}`}
                    >
                      {reveal && isCorrect && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      )}
                      {reveal && chosen && !isCorrect && (
                        <XCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                      )}
                      <span className={activeQ.badge === 'Formula' ? 'font-mono-num' : ''}>{opt}</span>
                    </button>
                  );
                })}
              </div>

              {selectedOpt !== null && (
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
                  <span className="text-slate-700 dark:text-slate-200 flex-1 min-w-[180px]">
                    <strong className={selectedOpt === activeQ.answer ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                      {selectedOpt === activeQ.answer ? 'Correct! ' : 'Good try! '}
                    </strong>
                    {activeQ.explanation}
                  </span>
                  {qIndex < questions.length - 1 ? (
                    <button
                      type="button"
                      onClick={handleNextQuestion}
                      className="px-3 py-1 rounded-md bg-teal-700 text-white font-semibold hover:bg-teal-800 shrink-0"
                    >
                      Next
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSelectedOpt(null)}
                      className="px-3 py-1 rounded-md bg-teal-700 text-white font-semibold hover:bg-teal-800 shrink-0"
                    >
                      See Score
                    </button>
                  )}
                </div>
              )}
            </>
          ) : null}
        </div>
      )}

      {/* TAB 2: PRINTABLE CHEAT SHEET & GOAL CHECKLIST */}
      {tab === 'cheatsheet' && (
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Ch. {chapter.chapterNumber} Quick Cheat Sheet
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                {chapter.subject} · Pages {chapter.startPage}–{chapter.endPage} · {doneGoalsCount}/
                {(chapter.learningObjectives ?? []).length} goals ticked
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="no-print inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Printer className="w-3 h-3" />
              Print
            </button>
          </div>

          <p className="p-2.5 rounded-lg bg-teal-50/60 dark:bg-teal-950/30 border border-teal-200/70 dark:border-teal-800/60 text-slate-700 dark:text-slate-200 leading-relaxed">
            {chapter.summary}
          </p>

          {(chapter.learningObjectives ?? []).length > 0 && (
            <div className="space-y-1">
              <div className="font-semibold text-slate-800 dark:text-slate-100">
                Study Checklist
              </div>
              <div className="space-y-1">
                {chapter.learningObjectives.map((goal, idx) => (
                  <label
                    key={idx}
                    className="flex items-start gap-2 p-1.5 rounded hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(checkedGoals[idx])}
                      onChange={() => handleToggleGoal(idx)}
                      className="mt-0.5 accent-teal-700 rounded"
                    />
                    <span
                      className={
                        checkedGoals[idx]
                          ? 'line-through text-slate-400 dark:text-slate-500'
                          : 'text-slate-700 dark:text-slate-200'
                      }
                    >
                      {goal}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {(chapter.formulas ?? []).length > 0 && (
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-800 dark:text-slate-100">
                {isMath ? 'Key Formulas' : 'Key Facts & Rules'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {chapter.formulas.map((f, i) => (
                  <div
                    key={i}
                    className="p-2 rounded-lg border border-amber-200/80 dark:border-amber-800/50 bg-amber-50/40 dark:bg-amber-950/20"
                  >
                    <div className="text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                      {f.label}
                    </div>
                    <div className="font-mono-num text-[11px] font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                      {f.expression}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PERSONAL NOTES & DOUBT BOOKMARKS */}
      {tab === 'notes' && (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={`study-notes-${chapter.id}`}
                className="text-xs font-semibold text-slate-800 dark:text-slate-100"
              >
                My Ch. {chapter.chapterNumber} Notes
              </label>
              <button
                type="button"
                onClick={handleCopyNotes}
                className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {copiedMsg ? (
                  <>
                    <ClipboardCheck className="w-3 h-3 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    Copy
                  </>
                )}
              </button>
            </div>
            <textarea
              id={`study-notes-${chapter.id}`}
              rows={compact ? 2 : 3}
              value={notes}
              onChange={(e) => handleNotesChange(e.target.value)}
              placeholder="Write easy tricks, reminders, or textbook page numbers here (auto-saved)..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A] p-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/50"
            />
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              Saved Doubts to Ask Teacher
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newDoubt}
                onChange={(e) => setNewDoubt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddDoubt();
                  }
                }}
                placeholder="Bookmark a tricky question..."
                className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
              />
              <button
                type="button"
                onClick={handleAddDoubt}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-amber-600 text-white hover:bg-amber-700 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Save
              </button>
            </div>

            {doubts.length === 0 ? (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                No doubts bookmarked for this chapter yet.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {doubts.map((d) => (
                  <li
                    key={d.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 text-xs"
                  >
                    <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={d.resolved}
                        onChange={() => handleToggleDoubt(d.id)}
                        className="accent-teal-700 shrink-0"
                      />
                      <span
                        className={`truncate ${
                          d.resolved ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        {d.text}
                      </span>
                    </label>
                    <div className="flex items-center gap-1 shrink-0">
                      {onAskTeacher && !d.resolved && (
                        <button
                          type="button"
                          onClick={() => onAskTeacher(`Please explain this doubt simply: ${d.text}`)}
                          title="Send this doubt to classroom chat"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-teal-700 text-white text-[10px] font-medium hover:bg-teal-800"
                        >
                          <MessageSquarePlus className="w-3 h-3" />
                          Ask
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteDoubt(d.id)}
                        aria-label="Delete doubt"
                        className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
