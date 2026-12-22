import { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { authFetch } from '../lib/appwrite.ts';
import type {
  HomeworkRow,
  LearningHistoryRow,
  QuizResultRow,
  StudentProfile,
  StudentProgressRow,
  TextbookChapter,
} from '../types.ts';
import { StreakFlameBadge } from './StreakFlameBadge.tsx';

export function ReportsView() {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [activeStudent, setActiveStudent] = useState<StudentProfile | null>(null);
  const [progress, setProgress] = useState<StudentProgressRow[]>([]);
  const [results, setResults] = useState<QuizResultRow[]>([]);
  const [history, setHistory] = useState<LearningHistoryRow[]>([]);
  const [chapters, setChapters] = useState<TextbookChapter[]>([]);
  const [homework, setHomework] = useState<HomeworkRow[]>([]);
  const [doubtAnalytics, setDoubtAnalytics] = useState<{
    questionsAsked: number;
    doubtsResolved: number;
    avgResolutionSeconds: number;
    repeatedConcepts: Array<{ concept: string; count: number }>;
    understoodConcepts: string[];
  } | null>(null);

  const loadReport = async (studentId?: string) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const url = studentId
        ? `/api/reports/summary?studentId=${encodeURIComponent(studentId)}`
        : '/api/reports/summary';
      const res = await authFetch(url);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to load reports.');
      setStudents(data.students ?? []);
      setActiveStudent(data.activeStudent ?? null);
      setProgress(data.progress ?? []);
      setResults(data.results ?? []);
      setHistory(data.history ?? []);
      setChapters(data.chapters ?? []);
      setHomework(data.homework ?? []);
      setDoubtAnalytics(data.doubtAnalytics ?? null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load reports.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
  }, []);

  const markHomeworkComplete = async (hwId: string) => {
    try {
      const res = await authFetch(`/api/homework/${hwId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'completed' }),
      });
      if (res.ok) {
        setHomework((prev) => prev.map((h) => (h.id === hwId ? { ...h, status: 'completed' } : h)));
      }
    } catch {
      // leave state unchanged
    }
  };

  const chartData = chapters.slice(0, 14).map((ch) => {
    const p = progress.find((item) => item.chapterId === ch.id);
    return {
      name: `Ch ${ch.chapterNumber}`,
      completion: p?.completionPct ?? 0,
      accuracy: p?.accuracyPct ?? 0,
    };
  });

  const avgScore = results.length
    ? Math.round(results.reduce((sum, r) => sum + r.scorePct, 0) / results.length)
    : 0;
  const completedCount = progress.filter((p) => p.status === 'completed').length;

  if (loading) {
    return <div className="p-8 text-sm text-slate-500">Loading progress report...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Parent & Student Progress Report · The Oxford School, Trivandrum
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold mt-0.5">
              {activeStudent ? `${activeStudent.fullName}'s Progress` : 'Learning Reports'}
            </h1>
          </div>
          {activeStudent && (
            <div className="no-print">
              <StreakFlameBadge
                streakDays={activeStudent.streakDays}
                studentName={activeStudent.fullName}
                size="md"
                align="left"
              />
            </div>
          )}
        </div>
        <div className="flex items-center gap-2 no-print">
          {students.length > 1 && (
            <select
              value={activeStudent?.id ?? ''}
              onChange={(e) => loadReport(e.target.value)}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#151E29]"
            >
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.grade})
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 text-red-700 text-sm border border-red-200">
          {errorMsg}
        </div>
      )}

      {/* Key metrics row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Study Time', value: `${activeStudent?.totalMinutes ?? 0} min` },
          { label: 'Chapters Completed', value: `${completedCount} / ${chapters.length || 14}` },
          { label: 'Average Accuracy', value: `${avgScore}%` },
          { label: 'Current Level', value: `Level ${activeStudent?.currentLevel ?? 1}` },
        ].map((metric) => (
          <div
            key={metric.label}
            className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29]"
          >
            <div className="text-xs text-slate-500 dark:text-slate-400">{metric.label}</div>
            <div className="text-2xl font-display font-semibold font-mono-num mt-1">
              {metric.value}
            </div>
          </div>
        ))}
      </div>

      {/* Chapter mastery bar chart */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] p-5">
        <h2 className="font-display font-semibold text-base mb-4">Chapter-wise Completion & Accuracy (%)</h2>
        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="completion" name="Completion %" fill="#0F766E" radius={[4, 4, 0, 0]} />
              <Bar dataKey="accuracy" name="Accuracy %" fill="#D97706" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Strong / Weak topics & Homework */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] p-5 space-y-3">
          <h2 className="font-display font-semibold text-base">Focus Areas & Revision Plan</h2>
          <div className="text-sm">
            <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Strong Topics</div>
            <p className="text-slate-800 dark:text-slate-100">
              {activeStudent?.strongTopics?.length
                ? activeStudent.strongTopics.join(' · ')
                : 'Complete a chapter quiz to identify strong topics.'}
            </p>
          </div>
          <div className="text-sm pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Recommended Revision</div>
            <p className="text-slate-800 dark:text-slate-100">
              {activeStudent?.weakTopics?.length
                ? activeStudent.weakTopics.join(' · ')
                : 'No weak chapters flagged right now — keep up the steady progress!'}
            </p>
          </div>
          {doubtAnalytics && (
            <div className="text-sm pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Classroom Questions &amp; Doubt Resolution
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-200 font-mono-num">
                {doubtAnalytics.questionsAsked} questions asked · {doubtAnalytics.doubtsResolved} doubts resolved
                {doubtAnalytics.avgResolutionSeconds > 0
                  ? ` · avg ${doubtAnalytics.avgResolutionSeconds}s`
                  : ''}
              </p>
              {doubtAnalytics.repeatedConcepts.length > 0 && (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Topics needing extra explanation:{' '}
                  {doubtAnalytics.repeatedConcepts.map((c) => `${c.concept} (${c.count})`).join(' · ')}
                </p>
              )}
              {doubtAnalytics.understoodConcepts.length > 0 && (
                <p className="text-xs text-teal-700 dark:text-teal-300">
                  Understood after help: {doubtAnalytics.understoodConcepts.join(' · ')}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] p-5 space-y-3">
          <h2 className="font-display font-semibold text-base">Homework Tracker</h2>
          {homework.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">No homework assigned yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {homework.map((hw) => (
                <div key={hw.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium">{hw.title}</div>
                    <div className="text-xs text-slate-500">
                      Due {hw.dueDate} · {hw.status}
                    </div>
                  </div>
                  {hw.status === 'assigned' && (
                    <button
                      type="button"
                      onClick={() => markHomeworkComplete(hw.id)}
                      className="px-3 py-1 text-xs font-medium rounded-md bg-teal-700 text-white hover:bg-teal-800"
                    >
                      Mark Done
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent assessments & history */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] p-5">
        <h2 className="font-display font-semibold text-base mb-3">Recent Assessments</h2>
        {results.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No completed quizzes yet. Try the Friendly Start Diagnostic inside Practice!
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <th className="py-2 pr-4 font-medium">Type</th>
                  <th className="py-2 pr-4 font-medium text-right">Marks</th>
                  <th className="py-2 pr-4 font-medium text-right">Accuracy</th>
                  <th className="py-2 font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {results.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-4 capitalize">{r.assessmentType.replace('_', ' ')}</td>
                    <td className="py-2.5 pr-4 text-right font-mono-num">
                      {r.correctAnswers}/{r.totalQuestions}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono-num">{r.scorePct}%</td>
                    <td className="py-2.5 text-slate-500 font-mono-num">
                      {new Date(r.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {history.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] p-5">
          <h2 className="font-display font-semibold text-base mb-3">Recent Learning Activity</h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {history.slice(0, 12).map((h) => (
              <div key={h.id} className="py-2 flex items-center justify-between gap-4">
                <span>{h.summary}</span>
                <span className="text-xs text-slate-500 font-mono-num shrink-0">
                  {new Date(h.createdAt).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
