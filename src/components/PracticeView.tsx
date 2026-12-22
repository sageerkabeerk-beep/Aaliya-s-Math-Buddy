import { useEffect, useState } from 'react';
import { CheckCircle2, HelpCircle, RefreshCw, XCircle } from 'lucide-react';
import { authFetch } from '../lib/appwrite.ts';
import { collectSubjects, isMathSubject } from '../lib/subjects.ts';
import type { QuizQuestion, QuizResultRow, TextbookChapter } from '../types.ts';

interface PracticeViewProps {
  chapters: TextbookChapter[];
  initialChapterId?: string | null;
  onQuizCompleted: () => void;
}

export function PracticeView({ chapters, initialChapterId, onQuizCompleted }: PracticeViewProps) {
  const subjects = collectSubjects(chapters);
  const initialChapterObj = initialChapterId ? chapters.find((c) => c.id === initialChapterId) : null;
  const [selectedSubject, setSelectedSubject] = useState<string>(initialChapterObj?.subject ?? '');
  const [chapterId, setChapterId] = useState<string>(initialChapterId ?? '');
  const [difficulty, setDifficulty] = useState<1 | 2 | 3>(1);
  const [assessmentType, setAssessmentType] = useState<
    'chapter' | 'daily' | 'weekly' | 'monthly' | 'mental_math' | 'diagnostic'
  >(initialChapterId ? 'chapter' : 'diagnostic');

  const visibleChapters = selectedSubject
    ? chapters.filter((c) => c.subject.toLowerCase() === selectedSubject.toLowerCase())
    : chapters;
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [hintsShown, setHintsShown] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [startTime, setStartTime] = useState<number>(Date.now());
  const [result, setResult] = useState<{
    result: QuizResultRow;
    nextAdaptiveLevel: number;
    weakConcepts: string[];
    strongConcepts: string[];
    detailed: QuizResultRow['detailedAnswers'];
  } | null>(null);

  const loadQuestions = async () => {
    setLoading(true);
    setErrorMsg('');
    setResult(null);
    setAnswers({});
    setHintsShown({});
    try {
      const qs = new URLSearchParams();
      if (chapterId) qs.set('chapterId', chapterId);
      else if (selectedSubject) qs.set('subject', selectedSubject);
      if (assessmentType !== 'diagnostic' && chapterId) {
        qs.set('difficulty', String(difficulty));
      }
      const res = await authFetch(`/api/questions?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load questions.');
      setQuestions(data.questions ?? []);
      setStartTime(Date.now());
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load practice questions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQuestions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSubject, chapterId, difficulty, assessmentType]);

  const handleGenerateMore = async () => {
    const targetChapter = chapterId || visibleChapters[0]?.id || chapters[0]?.id;
    if (!targetChapter) return;
    setGenerating(true);
    setErrorMsg('');
    try {
      const res = await authFetch('/api/questions/generate', {
        method: 'POST',
        body: JSON.stringify({ chapterId: targetChapter, difficulty, count: 3 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate extra questions.');
      setQuestions((prev) => [...prev, ...(data.questions ?? [])]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI question generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmit = async () => {
    const answerList = questions
      .filter((q) => answers[q.id])
      .map((q) => ({ questionId: q.id, selectedAnswer: answers[q.id]! }));

    if (answerList.length === 0) {
      setErrorMsg('Please answer at least one question before submitting.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      const durationSeconds = Math.max(1, Math.round((Date.now() - startTime) / 1000));
      const res = await authFetch('/api/quizzes/submit', {
        method: 'POST',
        body: JSON.stringify({
          chapterId: chapterId || null,
          assessmentType,
          durationSeconds,
          answers: answerList,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to grade your test.');
      setResult(data);
      onQuizCompleted();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit quiz.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Adaptive Grade 5 Assessment · AI Supplementary questions clearly marked
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold mt-0.5">
            Practice, Tests & Examinations
          </h1>
        </div>
        <button
          type="button"
          onClick={handleGenerateMore}
          disabled={generating}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg border border-teal-700 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 whitespace-nowrap disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${generating ? 'animate-spin' : ''}`} />
          {generating ? 'Generating...' : 'Add 3 AI Practice Questions'}
        </button>
      </div>

      {/* Filters */}
      <div className={`grid grid-cols-1 gap-3 ${subjects.length > 1 ? 'sm:grid-cols-4' : 'sm:grid-cols-3'}`}>
        {subjects.length > 1 && (
          <select
            value={selectedSubject}
            onChange={(e) => {
              setSelectedSubject(e.target.value);
              setChapterId('');
            }}
            aria-label="Subject filter"
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#151E29]"
          >
            <option value="">All Subjects</option>
            {subjects.map((subj) => (
              <option key={subj} value={subj}>
                {subj}
              </option>
            ))}
          </select>
        )}

        <select
          value={assessmentType}
          onChange={(e) => setAssessmentType(e.target.value as typeof assessmentType)}
          aria-label="Assessment type"
          className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#151E29]"
        >
          <option value="diagnostic">Friendly Start Diagnostic</option>
          <option value="chapter">Chapter Exercise</option>
          <option value="daily">Daily Practice</option>
          {(!selectedSubject || isMathSubject(selectedSubject)) && (
            <option value="mental_math">Mental Mathematics</option>
          )}
          <option value="weekly">Weekly Test</option>
          <option value="monthly">Monthly Examination</option>
        </select>

        <select
          value={chapterId}
          onChange={(e) => setChapterId(e.target.value)}
          aria-label="Chapter filter"
          className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#151E29]"
        >
          <option value="">
            All {visibleChapters.length} {selectedSubject ? `${selectedSubject} ` : ''}Chapters
          </option>
          {visibleChapters.map((c) => (
            <option key={c.id} value={c.id}>
              {selectedSubject ? '' : `${c.subject} · `}Ch. {c.chapterNumber}: {c.title}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          {([
            [1, 'Easy'],
            [2, 'Intermediate'],
            [3, 'Challenge'],
          ] as const).map(([lvl, label]) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setDifficulty(lvl)}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                difficulty === lvl
                  ? 'bg-white dark:bg-[#151E29] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {result ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Assessment Complete</p>
              <h2 className="font-display text-2xl font-semibold">
                Score: <span className="font-mono-num">{result.result.correctAnswers}/{result.result.totalQuestions}</span>{' '}
                (<span className="font-mono-num text-teal-700 dark:text-teal-400">{result.result.scorePct}%</span>)
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                Recommended next adaptive level: <strong>Level {result.nextAdaptiveLevel}</strong>
                {result.weakConcepts.length > 0
                  ? ` · Revise: ${result.weakConcepts.join(', ')}`
                  : ' · Every topic answered accurately!'}
              </p>
            </div>
            <button
              type="button"
              onClick={loadQuestions}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 whitespace-nowrap"
            >
              Try Another Quiz
            </button>
          </div>

          <div className="space-y-3">
            {result.detailed.map((item, idx) => (
              <div
                key={item.questionId}
                className="p-4 rounded-lg border border-slate-200 dark:border-slate-700 space-y-1.5"
              >
                <div className="flex items-start gap-2">
                  {item.isCorrect ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  )}
                  <div className="text-sm font-medium">
                    Q{idx + 1}. {item.prompt}
                  </div>
                </div>
                <div className="pl-7 text-xs font-mono-num text-slate-600 dark:text-slate-300">
                  Your answer: <strong>{item.selectedAnswer}</strong> · Correct answer:{' '}
                  <strong>{item.correctAnswer}</strong>
                </div>
                <p className="pl-7 text-sm text-slate-700 dark:text-slate-200">{item.explanationEn}</p>
                {item.explanationMl && (
                  <p className="pl-7 text-xs font-malayalam text-teal-800 dark:text-teal-300">
                    {item.explanationMl}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : loading ? (
        <div className="p-8 text-center text-sm text-slate-500">Loading practice questions...</div>
      ) : questions.length === 0 ? (
        <div className="p-8 text-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            No saved questions match this filter yet.
          </p>
          <button
            type="button"
            onClick={handleGenerateMore}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800"
          >
            Generate AI Supplementary Questions
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {questions.map((q, idx) => (
            <div
              key={q.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  Question {idx + 1} · Level {q.difficulty} · {q.sourceType === 'ai_supplementary' ? 'AI Supplementary' : 'Textbook'}
                </span>
                <span>{q.pageRef}</span>
              </div>
              <p className="text-base font-medium text-slate-900 dark:text-slate-100">{q.prompt}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {q.options.map((opt) => {
                  const chosen = answers[q.id] === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                      className={`text-left px-4 py-2.5 rounded-lg border text-sm transition-colors ${
                        chosen
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'border-slate-200 dark:border-slate-700 hover:border-teal-600 text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              {q.hint && (
                <div>
                  <button
                    type="button"
                    onClick={() => setHintsShown((p) => ({ ...p, [q.id]: !p[q.id] }))}
                    className="inline-flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400 hover:underline"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    {hintsShown[q.id] ? 'Hide hint' : 'Show gentle hint'}
                  </button>
                  {hintsShown[q.id] && (
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{q.hint}</p>
                  )}
                </div>
              )}
            </div>
          ))}
          <div className="flex justify-end pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="px-6 py-2.5 text-sm font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {submitting ? 'Checking Answers...' : 'Submit Assessment'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
