import { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { authFetch } from '../lib/appwrite.ts';
import {
  collectSubjects,
  DEFAULT_SUBJECT,
  getSubjectPreset,
  isMathSubject,
  normalizeSubjectName,
  SUBJECT_PRESETS,
} from '../lib/subjects.ts';
import type {
  DefinitionItem,
  FormulaItem,
  TextbookChapter,
  WorkedExample,
} from '../types.ts';

export interface ChapterDraftPrefill {
  subject?: string;
  title?: string;
  summary?: string;
  textbookTitle?: string;
  startPage?: number;
  endPage?: number;
}

interface ChapterEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingChapters: TextbookChapter[];
  editingChapter?: TextbookChapter | null;
  defaultSubject?: string;
  initialDraft?: ChapterDraftPrefill | null;
  onSaved: (chapter: TextbookChapter) => void;
}

const MATH_VISUAL_MODES = [
  ['numbers', 'Numbers / Place Value'],
  ['roman', 'Roman Numerals'],
  ['arithmetic', 'Arithmetic / Arrays'],
  ['fractions', 'Fractions'],
  ['decimals', 'Decimals'],
  ['percentage', 'Percentage'],
  ['geometry', 'Geometry / Angles'],
  ['measurement', 'Measurement'],
  ['time', 'Time & Calendar'],
  ['data', 'Data / Charts'],
  ['patterns', 'Patterns'],
  ['concept', 'Concept Cards (Any Subject)'],
] as const;

export function ChapterEditorModal({
  isOpen,
  onClose,
  existingChapters,
  editingChapter = null,
  defaultSubject,
  initialDraft = null,
  onSaved,
}: ChapterEditorModalProps) {
  const availableSubjects = collectSubjects(existingChapters, true);

  const [subjectMode, setSubjectMode] = useState<'preset' | 'custom'>('preset');
  const [subject, setSubject] = useState(defaultSubject || DEFAULT_SUBJECT);
  const [customSubject, setCustomSubject] = useState('');
  const [chapterNumber, setChapterNumber] = useState(1);
  const [title, setTitle] = useState('');
  const [startPage, setStartPage] = useState(1);
  const [endPage, setEndPage] = useState(12);
  const [textbookTitle, setTextbookTitle] = useState('');
  const [visualMode, setVisualMode] = useState('concept');
  const [summary, setSummary] = useState('');
  const [malayalamSummary, setMalayalamSummary] = useState('');
  const [objectivesText, setObjectivesText] = useState('');
  const [syllabusNotes, setSyllabusNotes] = useState('');
  const [keyDefinitions, setKeyDefinitions] = useState<DefinitionItem[]>([]);
  const [formulas, setFormulas] = useState<FormulaItem[]>([]);
  const [workedExamples, setWorkedExamples] = useState<WorkedExample[]>([]);

  const [drafting, setDrafting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const effectiveSubject =
    subjectMode === 'custom'
      ? normalizeSubjectName(customSubject)
      : normalizeSubjectName(subject);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setInfoMsg('');
    setSyllabusNotes('');
    if (editingChapter) {
      const inList = availableSubjects.some(
        (s) => s.toLowerCase() === editingChapter.subject.toLowerCase(),
      );
      setSubjectMode(inList ? 'preset' : 'custom');
      setSubject(editingChapter.subject);
      setCustomSubject(inList ? '' : editingChapter.subject);
      setChapterNumber(editingChapter.chapterNumber);
      setTitle(editingChapter.title);
      setStartPage(editingChapter.startPage);
      setEndPage(editingChapter.endPage);
      setTextbookTitle(editingChapter.textbookTitle);
      setVisualMode(editingChapter.visualMode || getSubjectPreset(editingChapter.subject).defaultVisualMode);
      setSummary(editingChapter.summary);
      setMalayalamSummary(editingChapter.malayalamSummary || '');
      setObjectivesText((editingChapter.learningObjectives || []).join('\n'));
      setKeyDefinitions(editingChapter.keyDefinitions || []);
      setFormulas(editingChapter.formulas || []);
      setWorkedExamples(editingChapter.workedExamples || []);
    } else {
      const initialSubj = normalizeSubjectName(
        initialDraft?.subject ||
          (defaultSubject && defaultSubject !== 'All'
            ? defaultSubject
            : existingChapters[0]?.subject || DEFAULT_SUBJECT),
      );
      const inList = availableSubjects.some(
        (s) => s.toLowerCase() === initialSubj.toLowerCase(),
      );
      const preset = getSubjectPreset(initialSubj);
      const existingNums = existingChapters
        .filter((c) => c.subject.toLowerCase() === initialSubj.toLowerCase())
        .map((c) => c.chapterNumber);
      const nextNum = existingNums.length > 0 ? Math.max(...existingNums) + 1 : 1;

      setSubjectMode(inList ? 'preset' : 'custom');
      setSubject(inList ? initialSubj : availableSubjects[0] || DEFAULT_SUBJECT);
      setCustomSubject(inList ? '' : initialSubj);
      setChapterNumber(nextNum);
      setTitle(initialDraft?.title ?? '');
      setStartPage(initialDraft?.startPage ?? 1);
      setEndPage(Math.max(initialDraft?.startPage ?? 1, initialDraft?.endPage ?? 12));
      setTextbookTitle(initialDraft?.textbookTitle || preset.defaultTextbook);
      setVisualMode(preset.defaultVisualMode);
      setSummary(initialDraft?.summary ?? '');
      setMalayalamSummary('');
      setObjectivesText('');
      setKeyDefinitions([]);
      setFormulas([]);
      setWorkedExamples([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editingChapter?.id, defaultSubject, initialDraft]);

  if (!isOpen) return null;

  const handleSubjectPick = (nextName: string) => {
    setSubject(nextName);
    if (!editingChapter) {
      const preset = getSubjectPreset(nextName);
      setTextbookTitle(preset.defaultTextbook);
      setVisualMode(preset.defaultVisualMode);
      const existingNums = existingChapters
        .filter((c) => c.subject.toLowerCase() === nextName.toLowerCase())
        .map((c) => c.chapterNumber);
      setChapterNumber(existingNums.length > 0 ? Math.max(...existingNums) + 1 : 1);
    }
  };

  const handleDraftWithAi = async () => {
    if (!effectiveSubject.trim() || !title.trim()) {
      setErrorMsg('Please enter a subject and chapter title first so AI can draft it.');
      return;
    }
    setDrafting(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      const res = await authFetch('/api/chapters/generate-from-topic', {
        method: 'POST',
        body: JSON.stringify({
          subject: effectiveSubject,
          title: title.trim(),
          chapterNumber,
          syllabusNotes: syllabusNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not draft chapter content.');
      const draft = data.draft ?? {};
      if (typeof draft.summary === 'string') setSummary(draft.summary);
      if (typeof draft.malayalamSummary === 'string') setMalayalamSummary(draft.malayalamSummary);
      if (typeof draft.textbookTitle === 'string' && !textbookTitle.trim()) {
        setTextbookTitle(draft.textbookTitle);
      }
      if (typeof draft.visualMode === 'string') setVisualMode(draft.visualMode);
      if (Array.isArray(draft.learningObjectives)) {
        setObjectivesText(draft.learningObjectives.map(String).join('\n'));
      }
      if (Array.isArray(draft.keyDefinitions)) setKeyDefinitions(draft.keyDefinitions);
      if (Array.isArray(draft.formulas)) setFormulas(draft.formulas);
      if (Array.isArray(draft.workedExamples)) setWorkedExamples(draft.workedExamples);
      setInfoMsg('Draft ready! Review or edit any field below, then click Save Chapter.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate chapter draft.');
    } finally {
      setDrafting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (subjectMode === 'custom' && customSubject.trim().length < 2) {
      setErrorMsg('Please enter a name for the new subject.');
      return;
    }
    if (title.trim().length < 2) {
      setErrorMsg('Please enter a chapter title.');
      return;
    }
    if (summary.trim().length < 5) {
      setErrorMsg('Please add a short chapter summary (or click Draft with AI).');
      return;
    }

    setSaving(true);
    setErrorMsg('');
    try {
      const learningObjectives = objectivesText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

      const payload = {
        subject: effectiveSubject,
        chapterNumber: Math.max(1, Number(chapterNumber) || 1),
        title: title.trim(),
        startPage: Math.max(1, Number(startPage) || 1),
        endPage: Math.max(Number(startPage) || 1, Number(endPage) || 1),
        textbookTitle: textbookTitle.trim() || getSubjectPreset(effectiveSubject).defaultTextbook,
        visualMode: visualMode || (isMathSubject(effectiveSubject) ? 'numbers' : 'concept'),
        summary: summary.trim(),
        malayalamSummary: malayalamSummary.trim(),
        learningObjectives,
        keyDefinitions,
        formulas,
        workedExamples,
      };

      const url = editingChapter ? `/api/chapters/${editingChapter.id}` : '/api/chapters';
      const method = editingChapter ? 'PATCH' : 'POST';
      const res = await authFetch(url, { method, body: JSON.stringify(payload) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save chapter.');
      onSaved(data.chapter);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save chapter.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-white dark:bg-[#151E29] border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              {editingChapter ? 'Edit Chapter' : 'Add Subject or Chapter'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Add Science, English, Social Studies, Malayalam, Hindi, Computers, or any custom subject.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}
          {infoMsg && (
            <div className="p-3 rounded-lg bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-xs text-teal-800 dark:text-teal-300">
              {infoMsg}
            </div>
          )}

          {/* Subject picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Subject
              </label>
              <button
                type="button"
                onClick={() => setSubjectMode((m) => (m === 'preset' ? 'custom' : 'preset'))}
                className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
              >
                {subjectMode === 'preset' ? '+ Create custom subject' : 'Choose from list'}
              </button>
            </div>
            {subjectMode === 'preset' ? (
              <select
                value={subject}
                onChange={(e) => handleSubjectPick(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
              >
                {availableSubjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={customSubject}
                onChange={(e) => setCustomSubject(e.target.value)}
                placeholder="e.g., Environmental Studies, General Knowledge, Moral Science"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
              />
            )}
            <div className="flex flex-wrap gap-1.5">
              {SUBJECT_PRESETS.slice(0, 6).map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => {
                    setSubjectMode('preset');
                    handleSubjectPick(p.name);
                  }}
                  className={`px-2 py-0.5 text-[11px] rounded-md border transition-colors ${
                    subjectMode === 'preset' && subject.toLowerCase() === p.name.toLowerCase()
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-teal-600'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Chapter #
              </label>
              <input
                type="number"
                min={1}
                max={99}
                value={chapterNumber}
                onChange={(e) => setChapterNumber(Number(e.target.value) || 1)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
              />
            </div>
            <div className="sm:col-span-9">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Chapter Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Parts of a Plant, Nouns & Pronouns, Our Kerala"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
              />
            </div>
          </div>

          {/* One-click AI chapter draft */}
          <div className="p-3.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/25 border border-teal-200 dark:border-teal-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-teal-900 dark:text-teal-200">
                Optional: Draft chapter notes automatically with AI
              </span>
              <button
                type="button"
                disabled={drafting}
                onClick={handleDraftWithAi}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {drafting ? 'Drafting...' : 'Draft with AI'}
              </button>
            </div>
            <input
              type="text"
              value={syllabusNotes}
              onChange={(e) => setSyllabusNotes(e.target.value)}
              placeholder="Optional teacher notes or textbook headings to include..."
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-teal-200 dark:border-teal-800 bg-white dark:bg-[#0D131A]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Start Page
              </label>
              <input
                type="number"
                min={1}
                value={startPage}
                onChange={(e) => setStartPage(Number(e.target.value) || 1)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                End Page
              </label>
              <input
                type="number"
                min={startPage}
                value={endPage}
                onChange={(e) => setEndPage(Number(e.target.value) || startPage)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Visual Demo Mode
              </label>
              <select
                value={visualMode}
                onChange={(e) => setVisualMode(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
              >
                {MATH_VISUAL_MODES.map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
              Textbook Title
            </label>
            <input
              type="text"
              value={textbookTitle}
              onChange={(e) => setTextbookTitle(e.target.value)}
              placeholder={getSubjectPreset(effectiveSubject).defaultTextbook}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
              Chapter Summary (English)
            </label>
            <textarea
              required
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Briefly describe what students will learn in this chapter..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
              Malayalam Summary (Optional)
            </label>
            <textarea
              rows={2}
              value={malayalamSummary}
              onChange={(e) => setMalayalamSummary(e.target.value)}
              placeholder="ഈ അധ്യായത്തിന്റെ ലഘു വിവരണം..."
              className="w-full px-3 py-2 text-sm font-malayalam rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
              Learning Objectives (one per line)
            </label>
            <textarea
              rows={3}
              value={objectivesText}
              onChange={(e) => setObjectivesText(e.target.value)}
              placeholder={'Identify parts of a flowering plant\nExplain how leaves make food\nDescribe why roots hold the soil'}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
            />
          </div>

          {(keyDefinitions.length > 0 || formulas.length > 0 || workedExamples.length > 0) && (
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
              AI draft includes <strong>{keyDefinitions.length}</strong> key terms,{' '}
              <strong>{formulas.length}</strong> key facts/rules, and{' '}
              <strong>{workedExamples.length}</strong> guided example(s).
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {saving ? 'Saving...' : editingChapter ? 'Save Changes' : 'Save Chapter'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
