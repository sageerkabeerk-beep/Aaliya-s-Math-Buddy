import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  HelpCircle,
  Loader2,
  RotateCcw,
  Send,
  Volume2,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/appwrite.ts';
import type {
  ChapterExamEvaluation,
  ChapterExamQuestion,
  ChapterExamResultSummary,
  ExamQuestionFormat,
  TextbookChapter,
} from '../types.ts';

interface ChapterExamPanelProps {
  chapter: TextbookChapter;
  studentName: string;
  teacherName: string;
  ttsLang: string;
  weakTopicsHint?: string[];
  hasNextChapter: boolean;
  onSpeak?: (text: string) => void;
  onExamFinished: (summary: ChapterExamResultSummary) => void;
  onStartRemedial: (weakAreas: string[]) => void;
  onProceedNextChapter?: () => void;
  onClose: () => void;
}

const FORMAT_LABELS: Record<ExamQuestionFormat, string> = {
  mcq: 'Multiple Choice',
  short_answer: 'Short Answer',
  descriptive: 'Descriptive · In Your Words',
  application: 'Real-Life Application',
};

export function ChapterExamPanel({
  chapter,
  studentName,
  teacherName,
  ttsLang,
  weakTopicsHint = [],
  hasNextChapter,
  onSpeak,
  onExamFinished,
  onStartRemedial,
  onProceedNextChapter,
  onClose,
}: ChapterExamPanelProps) {
  const initialMode: 'full' | 'retest' = weakTopicsHint.length > 0 ? 'retest' : 'full';
  const [mode, setMode] = useState<'full' | 'retest'>(initialMode);
  const [sessionId, setSessionId] = useState('');
  const [passingScorePct, setPassingScorePct] = useState(80);
  const [questions, setQuestions] = useState<ChapterExamQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answerText, setAnswerText] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [loadingExam, setLoadingExam] = useState(true);
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [completingExam, setCompletingExam] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [currentEval, setCurrentEval] = useState<ChapterExamEvaluation | null>(null);
  const [runningMarks, setRunningMarks] = useState({ total: 0, max: 0 });
  const [summary, setSummary] = useState<ChapterExamResultSummary | null>(null);
  const startedAtRef = useRef<number>(Date.now());

  const startNewExam = async (nextMode: 'full' | 'retest', weakList: string[]) => {
    setMode(nextMode);
    setLoadingExam(true);
    setErrorMsg('');
    setSummary(null);
    setCurrentEval(null);
    setCurrentIndex(0);
    setAnswerText('');
    setShowHint(false);
    setRunningMarks({ total: 0, max: 0 });
    startedAtRef.current = Date.now();

    try {
      const res = await authFetch('/api/exam/generate', {
        method: 'POST',
        body: JSON.stringify({
          chapterId: chapter.id,
          mode: nextMode,
          ...(nextMode === 'retest' && weakList.length > 0 ? { weakTopics: weakList } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not prepare the chapter examination.');
      }
      const qs: ChapterExamQuestion[] = Array.isArray(data.questions) ? data.questions : [];
      if (qs.length === 0) {
        throw new Error('No examination questions were generated. Please try again.');
      }
      setSessionId(String(data.sessionId ?? ''));
      setPassingScorePct(Number(data.passingScorePct ?? 80));
      setQuestions(qs);
      setRunningMarks({
        total: 0,
        max: qs.reduce((s, q) => s + q.maxMarks, 0),
      });
      if (onSpeak && qs[0]) {
        onSpeak(
          `${nextMode === 'retest' ? 'Targeted retest' : 'Chapter examination'} for ${chapter.title}. Question 1: ${qs[0].prompt}`,
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load examination.');
    } finally {
      setLoadingExam(false);
    }
  };

  useEffect(() => {
    void startNewExam(initialMode, weakTopicsHint);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapter.id]);

  const currentQuestion = questions[currentIndex] ?? null;

  const handleSubmitAnswer = async () => {
    if (!currentQuestion || !sessionId || submittingAnswer) return;
    const trimmed = answerText.trim();
    if (!trimmed) {
      setErrorMsg('Please choose or write your answer before submitting.');
      return;
    }

    setSubmittingAnswer(true);
    setErrorMsg('');
    try {
      const res = await authFetch('/api/exam/answer', {
        method: 'POST',
        body: JSON.stringify({
          sessionId,
          questionId: currentQuestion.id,
          studentAnswer: trimmed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not evaluate your answer.');
      }
      const evalData = data.evaluation as ChapterExamEvaluation;
      setCurrentEval(evalData);
      setRunningMarks({
        total: Number(data.totalMarks ?? 0),
        max: Number(data.maxMarks ?? runningMarks.max),
      });
      if (onSpeak && evalData) {
        const spokenFb = evalData.mistakeExplanation
          ? `${evalData.feedback} ${evalData.mistakeExplanation}`
          : evalData.feedback;
        onSpeak(spokenFb);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setSubmittingAnswer(false);
    }
  };

  const handleNextOrFinish = async () => {
    if (!currentQuestion) return;
    if (currentIndex + 1 < questions.length) {
      const nextIdx = currentIndex + 1;
      setCurrentIndex(nextIdx);
      setCurrentEval(null);
      setAnswerText('');
      setShowHint(false);
      setErrorMsg('');
      const nextQ = questions[nextIdx];
      if (onSpeak && nextQ) {
        onSpeak(`Question ${nextIdx + 1}: ${nextQ.prompt}`);
      }
      return;
    }

    setCompletingExam(true);
    setErrorMsg('');
    try {
      const durationSeconds = Math.max(
        10,
        Math.round((Date.now() - startedAtRef.current) / 1000),
      );
      const res = await authFetch('/api/exam/complete', {
        method: 'POST',
        body: JSON.stringify({ sessionId, durationSeconds }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not finalize examination marks.');
      }
      const resultSummary = data.summary as ChapterExamResultSummary;
      setSummary(resultSummary);
      onExamFinished(resultSummary);
      if (onSpeak && resultSummary) {
        onSpeak(
          resultSummary.passed
            ? `Congratulations ${studentName}! You scored ${resultSummary.scorePct} percent and passed the chapter examination!`
            : `Good effort ${studentName}. You scored ${resultSummary.scorePct} percent. Let's revise the weak areas together and reach ${passingScorePct} percent before moving forward.`,
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to finalize results.');
    } finally {
      setCompletingExam(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-white dark:bg-[#151E29]">
      {/* Examination Header */}
      <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-teal-50/70 dark:bg-teal-950/30 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0 flex items-center gap-2">
          <ClipboardCheck className="w-4 h-4 text-teal-700 dark:text-teal-300 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-teal-900 dark:text-teal-100 truncate">
              {mode === 'retest' ? 'Targeted Remedial Retest' : 'Formal Chapter Examination'}
            </div>
            <div className="text-[11px] text-teal-700 dark:text-teal-300 truncate">
              Ch. {chapter.chapterNumber}: {chapter.title} · Pass rule: {passingScorePct}%+
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close examination"
          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
        >
          <X className="w-3.5 h-3.5" />
          Back to Lesson
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {loadingExam ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-10 space-y-3">
            <Loader2 className="w-7 h-7 animate-spin text-teal-700 dark:text-teal-400" />
            <div className="text-sm font-medium text-slate-800 dark:text-slate-100">
              {teacherName} is preparing your {mode === 'retest' ? 'targeted retest' : 'chapter examination'}...
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">
              Questions test real understanding, reasoning, and everyday application — one question at a time.
            </p>
          </div>
        ) : errorMsg && !currentQuestion && !summary ? (
          <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 p-4 space-y-3 text-center">
            <p className="text-xs text-red-700 dark:text-red-300">{errorMsg}</p>
            <button
              type="button"
              onClick={() => void startNewExam(mode, weakTopicsHint)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Try Again
            </button>
          </div>
        ) : summary ? (
          /* End-of-Examination Performance Report Card */
          <div className="space-y-4">
            <div
              className={`rounded-xl p-4 border ${
                summary.passed
                  ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
                  : 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Award
                      className={`w-5 h-5 ${
                        summary.passed
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    />
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-50">
                      {summary.passed
                        ? `Chapter Mastered! (${summary.scorePct}%)`
                        : `Revision Needed Before Moving On (${summary.scorePct}%)`}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300 mt-1">
                    Score: <span className="font-semibold">{summary.totalMarks} / {summary.maxMarks} marks</span> · Required to advance: <span className="font-semibold">{summary.passingScorePct}%</span>
                  </p>
                </div>
                <div
                  className={`px-2.5 py-1 rounded-md text-xs font-bold shrink-0 ${
                    summary.passed
                      ? 'bg-emerald-700 text-white'
                      : 'bg-amber-700 text-white'
                  }`}
                >
                  {summary.passed ? 'PASSED' : 'RETEST REQUIRED'}
                </div>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-2.5 leading-relaxed">
                {summary.passed
                  ? `Excellent work, ${studentName}! You have demonstrated strong understanding of Chapter ${chapter.chapterNumber}: ${chapter.title}. The next chapter is now unlocked.`
                  : `${teacherName} will never rush you ahead before you truly understand. Let's revise your weak topics with fresh examples and retake a focused check to cross ${summary.passingScorePct}%.`}
              </p>
            </div>

            {/* Strong & Weak Areas */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
                <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Strong Areas
                </div>
                {summary.strongAreas.length > 0 ? (
                  <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200">
                    {summary.strongAreas.map((s) => (
                      <li key={s}>• {s}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Keep building confidence step by step.
                  </p>
                )}
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
                <div className="text-xs font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5" />
                  Areas to Strengthen
                </div>
                {summary.weakAreas.length > 0 ? (
                  <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200">
                    {summary.weakAreas.map((w) => (
                      <li key={w}>• {w}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No weak areas spotted — solid grasp across concepts!
                  </p>
                )}
              </div>
            </div>

            {/* Revision Recommendations */}
            {summary.revisionRecommendations.length > 0 && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3 space-y-1">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  {teacherName}&apos;s Study Plan
                </div>
                <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {summary.revisionRecommendations.map((rec, i) => (
                    <li key={i}>• {rec}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Question Breakdown */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Question-by-Question Review
              </div>
              {summary.evaluations.map((ev) => (
                <div
                  key={ev.questionId}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      Q{ev.order} · {ev.conceptTag}
                    </span>
                    <span
                      className={`font-semibold ${
                        ev.verdict === 'correct'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : ev.verdict === 'partial'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {ev.marksAwarded} / {ev.maxMarks} marks
                    </span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-200">{ev.prompt}</p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Your answer: <span className="text-slate-700 dark:text-slate-200">{ev.studentAnswer}</span>
                  </p>
                  {ev.mistakeExplanation && (
                    <p className="text-amber-800 dark:text-amber-300">
                      Note: {ev.mistakeExplanation}
                    </p>
                  )}
                  <p className="text-teal-800 dark:text-teal-300">
                    Explanation: {ev.correctExplanation}
                  </p>
                </div>
              ))}
            </div>

            {/* Remedial / Retest / Next Chapter Actions */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              {!summary.passed ? (
                <>
                  <button
                    type="button"
                    onClick={() => onStartRemedial(summary.weakAreas)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    Re-teach Weak Topics with {teacherName}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void startNewExam(
                        summary.weakAreas.length > 0 ? 'retest' : 'full',
                        summary.weakAreas,
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-teal-600 text-teal-800 dark:text-teal-200 text-xs font-semibold hover:bg-teal-50 dark:hover:bg-teal-950/40"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {summary.weakAreas.length > 0 ? 'Retake Weak-Topic Retest' : 'Retake Examination'}
                  </button>
                </>
              ) : (
                <>
                  {hasNextChapter && onProceedNextChapter && (
                    <button
                      type="button"
                      onClick={onProceedNextChapter}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 shadow-sm"
                    >
                      <span>Proceed to Next Chapter</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void startNewExam('full', [])}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Practice Exam Again
                  </button>
                </>
              )}
            </div>
          </div>
        ) : currentQuestion ? (
          /* Active Question View (One Question at a Time) */
          <div className="space-y-4">
            {/* Progress & Running Score Strip */}
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  Question {currentIndex + 1} of {questions.length}
                </span>
                <span aria-hidden="true">·</span>
                <span>{FORMAT_LABELS[currentQuestion.format]}</span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-teal-700 dark:text-teal-300">
                  {currentQuestion.maxMarks} {currentQuestion.maxMarks === 1 ? 'mark' : 'marks'}
                </span>
              </div>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Score so far: {runningMarks.total}/{runningMarks.max}
              </span>
            </div>

            {/* Question Card */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
                  Concept: {currentQuestion.conceptTag}
                </span>
                {onSpeak && (
                  <button
                    type="button"
                    onClick={() => onSpeak(currentQuestion.prompt)}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-teal-700 dark:text-slate-400 dark:hover:text-teal-300 shrink-0"
                    title={`Listen in ${ttsLang}`}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    Listen
                  </button>
                )}
              </div>

              <p className="text-sm font-medium text-slate-900 dark:text-slate-50 leading-relaxed whitespace-pre-wrap">
                {currentQuestion.prompt}
              </p>

              {currentQuestion.hint && !currentEval && (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowHint((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-300 hover:underline"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    {showHint ? 'Hide hint' : 'Need a small hint?'}
                  </button>
                  {showHint && (
                    <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 bg-white dark:bg-[#151E29] rounded-lg px-3 py-2 border border-slate-200 dark:border-slate-700">
                      {currentQuestion.hint}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Answer Input (MCQ or Written) */}
            {!currentEval && (
              <div className="space-y-3">
                {currentQuestion.format === 'mcq' && currentQuestion.options && currentQuestion.options.length > 0 ? (
                  <div className="space-y-2">
                    {currentQuestion.options.map((opt, idx) => {
                      const selected = answerText === opt;
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={submittingAnswer}
                          onClick={() => setAnswerText(opt)}
                          className={`w-full text-left px-3.5 py-2.5 rounded-lg border text-sm transition-colors ${
                            selected
                              ? 'border-teal-700 bg-teal-50 dark:bg-teal-950/50 text-teal-950 dark:text-teal-100 font-medium'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D131A] text-slate-800 dark:text-slate-200 hover:border-teal-500'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <textarea
                    rows={currentQuestion.format === 'descriptive' || currentQuestion.format === 'application' ? 4 : 3}
                    value={answerText}
                    disabled={submittingAnswer}
                    onChange={(e) => setAnswerText(e.target.value)}
                    placeholder={
                      currentQuestion.format === 'descriptive'
                        ? 'Explain clearly in your own words with steps or an example...'
                        : 'Write your answer and show how you got it...'
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A] px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                )}

                {errorMsg && (
                  <p className="text-xs text-red-700 dark:text-red-300">{errorMsg}</p>
                )}

                <button
                  type="button"
                  disabled={submittingAnswer || !answerText.trim()}
                  onClick={() => void handleSubmitAnswer()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-50"
                >
                  {submittingAnswer ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {teacherName} is checking your answer...
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      Submit Answer
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Teacher Evaluation Feedback After Submission */}
            {currentEval && (
              <div className="space-y-3">
                <div
                  className={`rounded-xl border p-4 space-y-2 text-xs ${
                    currentEval.verdict === 'correct'
                      ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
                      : currentEval.verdict === 'partial'
                        ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
                        : 'bg-rose-50/70 dark:bg-rose-950/25 border-rose-200 dark:border-rose-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-slate-900 dark:text-slate-50">
                      {currentEval.verdict === 'correct'
                        ? 'Well Done!'
                        : currentEval.verdict === 'partial'
                          ? 'Partially Correct'
                          : 'Let’s Understand This Together'}
                    </span>
                    <span className="font-bold text-slate-800 dark:text-slate-100">
                      {currentEval.marksAwarded} / {currentEval.maxMarks} marks
                    </span>
                  </div>

                  <p className="text-slate-800 dark:text-slate-100 leading-relaxed text-[13px]">
                    {currentEval.feedback}
                  </p>

                  {currentEval.mistakeExplanation && (
                    <div className="pt-1.5 border-t border-black/10 dark:border-white/10">
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        What to watch out for:{' '}
                      </span>
                      <span className="text-slate-700 dark:text-slate-200">
                        {currentEval.mistakeExplanation}
                      </span>
                    </div>
                  )}

                  <div className="pt-1.5 border-t border-black/10 dark:border-white/10">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      How &amp; Why:{' '}
                    </span>
                    <span className="text-slate-700 dark:text-slate-200">
                      {currentEval.correctExplanation}
                    </span>
                  </div>
                </div>

                {errorMsg && (
                  <p className="text-xs text-red-700 dark:text-red-300">{errorMsg}</p>
                )}

                <button
                  type="button"
                  disabled={completingExam}
                  onClick={() => void handleNextOrFinish()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-50"
                >
                  {completingExam ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Calculating Final Marks...
                    </>
                  ) : currentIndex + 1 < questions.length ? (
                    <>
                      <span>Next Question ({currentIndex + 2} of {questions.length})</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  ) : (
                    <>
                      <span>Finish &amp; See Exam Report</span>
                      <Award className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
