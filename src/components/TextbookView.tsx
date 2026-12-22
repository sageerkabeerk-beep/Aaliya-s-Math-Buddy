import { useEffect, useState } from 'react';
import { BookOpen, ExternalLink, FileUp, Layers, Pencil, PlayCircle, Plus, Search } from 'lucide-react';
import { authFetch, isAppwriteClientConfigured, uploadTextbookFileDirect } from '../lib/appwrite.ts';
import {
  collectSubjects,
  DEFAULT_SUBJECT,
  getSubjectPreset,
  isMathSubject,
} from '../lib/subjects.ts';
import {
  TEXTBOOK_AUTHOR,
  TEXTBOOK_PDF_URL,
  TEXTBOOK_PUBLISHER,
  TEXTBOOK_TITLE,
  TEXTBOOK_UPLOADED_THROUGH_CHAPTER,
} from '../db/curriculum.ts';
import {
  GENERATED_IMAGES,
  type AppUser,
  type StudentProgressRow,
  type TextbookChapter,
  type TextbookUploadRow,
} from '../types.ts';
import { ChapterEditorModal } from './ChapterEditorModal.tsx';
import { FlashcardsPanel } from './FlashcardsPanel.tsx';
import { VideoLessonPlayer } from './VideoLessonPlayer.tsx';

interface TextbookViewProps {
  chapters: TextbookChapter[];
  progress: StudentProgressRow[];
  user: AppUser | null;
  onOpenInClassroom: (chapter: TextbookChapter) => void;
  onChaptersChanged?: (createdOrUpdated?: TextbookChapter) => void;
}

export function TextbookView({
  chapters,
  progress,
  user,
  onOpenInClassroom,
  onChaptersChanged,
}: TextbookViewProps) {
  const subjects = collectSubjects(chapters);
  const [selectedSubject, setSelectedSubject] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<TextbookChapter | null>(chapters[0] ?? null);
  const [uploads, setUploads] = useState<TextbookUploadRow[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState<number>(0);
  const [uploadMsg, setUploadMsg] = useState('');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadSubject, setUploadSubject] = useState<string>(DEFAULT_SUBJECT);
  const [materialType, setMaterialType] = useState<'textbook' | 'worksheet' | 'exam_paper' | 'school_note'>('textbook');
  const [bucketId, setBucketId] = useState('textbooks');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingChapter, setEditingChapter] = useState<TextbookChapter | null>(null);
  const [showFlashcards, setShowFlashcards] = useState(false);
  const [showVideoLesson, setShowVideoLesson] = useState(false);

  const isAdmin = user?.role === 'super_admin' || user?.role === 'admin';

  useEffect(() => {
    fetch('/api/public/meta')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.storageBucketId === 'string' && d.storageBucketId.trim()) {
          setBucketId(d.storageBucketId.trim());
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) return;
    authFetch('/api/textbooks/uploads')
      .then((r) => (r.ok ? r.json() : { uploads: [] }))
      .then((d) => setUploads(d.uploads ?? []))
      .catch(() => {});
  }, [user]);

  const filtered = chapters.filter((ch) => {
    if (selectedSubject !== 'All' && ch.subject.toLowerCase() !== selectedSubject.toLowerCase()) {
      return false;
    }
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      ch.title.toLowerCase().includes(q) ||
      ch.summary.toLowerCase().includes(q) ||
      ch.subject.toLowerCase().includes(q) ||
      String(ch.chapterNumber).includes(q)
    );
  });

  useEffect(() => {
    if (filtered.length > 0 && (!selected || !filtered.some((c) => c.id === selected.id))) {
      setSelected(filtered[0]!);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSubject, chapters.length]);

  useEffect(() => {
    setShowFlashcards(false);
    setShowVideoLesson(false);
  }, [selected?.id]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 50 * 1024 * 1024) {
      setUploadMsg('Please choose a file under 50 MB.');
      e.target.value = '';
      return;
    }
    setUploading(true);
    setUploadPct(0);
    setUploadMsg('');
    const effectiveTitle = uploadTitle.trim() || file.name;
    try {
      let data: { upload: TextbookUploadRow; error?: string };

      if (isAppwriteClientConfigured) {
        try {
          const uploaded = await uploadTextbookFileDirect({
            file,
            bucketId,
            onProgress: (pct) => setUploadPct(pct),
          });
          const regRes = await authFetch('/api/textbooks/register', {
            method: 'POST',
            body: JSON.stringify({
              storageFileId: uploaded.$id,
              title: effectiveTitle,
              subject: uploadSubject,
              materialType,
              chapterId: selected ? String(selected.id) : '',
            }),
          });
          data = await regRes.json();
          if (!regRes.ok) throw new Error(data.error || 'Could not register uploaded file.');
        } catch (directErr) {
          const code = (directErr as { code?: number })?.code;
          if ((code === 401 || code === 403) && file.size <= 4 * 1024 * 1024) {
            const formData = new FormData();
            formData.append('file', file);
            formData.append('title', effectiveTitle);
            formData.append('subject', uploadSubject);
            formData.append('materialType', materialType);
            if (selected) formData.append('chapterId', String(selected.id));
            const res = await authFetch('/api/textbooks/upload', { method: 'POST', body: formData });
            data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Upload failed.');
          } else if (code === 401 || code === 403) {
            const detail =
              directErr instanceof Error && directErr.message ? directErr.message : '';
            const isGuest = /role:\s*guests|missing scopes/i.test(detail);
            throw new Error(
              isGuest
                ? `Appwrite did not recognize your signed-in session for Storage upload (${detail}). Please sign out and sign back in, and confirm your hostname is added under Appwrite → Overview → Platforms → Web App.`
                : `Upload rejected by Appwrite (${detail || '401/403'}). Check Storage → "${bucketId}" → Settings → Permissions (add Create for Users, or ensure your user role is included).`,
            );
          } else {
            throw directErr;
          }
        }
      } else {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('title', effectiveTitle);
        formData.append('subject', uploadSubject);
        formData.append('materialType', materialType);
        if (selected) formData.append('chapterId', String(selected.id));
        const res = await authFetch('/api/textbooks/upload', { method: 'POST', body: formData });
        data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Upload failed.');
      }

      setUploads((prev) => [data.upload, ...prev]);
      setUploadTitle('');
      setUploadMsg(
        file.size > 12 * 1024 * 1024
          ? 'File uploaded safely to Appwrite Storage (AI scanning skipped for files over 12 MB).'
          : 'File uploaded and analyzed successfully.',
      );
    } catch (err) {
      setUploadMsg(err instanceof Error ? err.message : 'Unable to upload file.');
    } finally {
      setUploading(false);
      setUploadPct(0);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 flex flex-col justify-center">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {selectedSubject === 'All'
              ? `${subjects.join(' · ')} · ${TEXTBOOK_PUBLISHER}`
              : `${selectedSubject} · ${getSubjectPreset(selectedSubject).defaultTextbook}`}
          </p>
          <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-slate-50 mt-1">
            Digital Textbook Knowledge Base
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 max-w-2xl leading-relaxed">
            Browse all {chapters.length} chapters across {subjects.length} subject{subjects.length === 1 ? '' : 's'}. Mathematics Chapters 1–9 (pp. 5–106) include full textbook details and worked examples; admins can add new subjects and chapters anytime.
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-4">
            <button
              type="button"
              onClick={() => setSelectedSubject('All')}
              className={`px-3 py-1 text-xs font-medium rounded-lg border transition-colors ${
                selectedSubject === 'All'
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              All Subjects ({chapters.length})
            </button>
            {subjects.map((subj) => {
              const count = chapters.filter((c) => c.subject.toLowerCase() === subj.toLowerCase()).length;
              return (
                <button
                  key={subj}
                  type="button"
                  onClick={() => {
                    setSelectedSubject(subj);
                    setUploadSubject(subj);
                  }}
                  className={`px-3 py-1 text-xs font-medium rounded-lg border transition-colors ${
                    selectedSubject.toLowerCase() === subj.toLowerCase()
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {subj} ({count})
                </button>
              );
            })}
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setEditingChapter(null);
                  setEditorOpen(true);
                }}
                className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold rounded-lg border border-dashed border-teal-600 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Subject / Chapter
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3 mt-3">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search subject, chapter name, or topic..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#151E29]"
              />
            </div>
            {(selectedSubject === 'All' || isMathSubject(selectedSubject)) && (
              <a
                href={TEXTBOOK_PDF_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-lg border border-teal-700/40 text-teal-800 dark:text-teal-300 bg-teal-50/70 dark:bg-teal-950/30 hover:bg-teal-100 dark:hover:bg-teal-900/40 whitespace-nowrap"
              >
                <ExternalLink className="w-4 h-4" />
                Open Maths PDF (Ch. 1–9)
              </a>
            )}
          </div>
        </div>
        <div className="lg:col-span-4">
          <div className="h-44 lg:h-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
            <img
              src={GENERATED_IMAGES.textbookArt}
              alt="Grade 5 mathematics textbook cover artwork"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>

      {/* Chapter directory & detail split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] overflow-hidden">
          {filtered.map((ch) => {
            const p = progress.find((item) => item.chapterId === ch.id);
            const active = selected?.id === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => setSelected(ch)}
                className={`w-full text-left px-4 py-3.5 transition-colors flex items-center justify-between gap-3 ${
                  active
                    ? 'bg-teal-50 dark:bg-teal-950/40'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {ch.chapterNumber}. {ch.title}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                    {ch.subject} · Pages {ch.startPage}–{ch.endPage}
                    {isMathSubject(ch.subject)
                      ? ch.chapterNumber <= TEXTBOOK_UPLOADED_THROUGH_CHAPTER
                        ? ' · From PDF'
                        : ' · PDF pending'
                      : ''}
                    {p ? ` · ${p.completionPct}% complete` : ''}
                  </div>
                </div>
                <span className="text-xs font-medium text-teal-700 dark:text-teal-400 shrink-0">View</span>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-7 space-y-5">
          {selected && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                    {selected.subject} · Chapter {selected.chapterNumber} · Pages {selected.startPage}–{selected.endPage}
                    {isMathSubject(selected.subject)
                      ? selected.chapterNumber <= TEXTBOOK_UPLOADED_THROUGH_CHAPTER
                        ? ' · Sourced from attached PDF'
                        : ' · Index-aligned study aid (PDF pending)'
                      : ` · ${selected.textbookTitle || TEXTBOOK_TITLE}`}
                  </div>
                  <h2 className="font-display text-2xl font-semibold mt-1">{selected.title}</h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingChapter(selected);
                        setEditorOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowVideoLesson((v) => {
                        const next = !v;
                        if (next) setShowFlashcards(false);
                        return next;
                      });
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      showVideoLesson
                        ? 'border-teal-700 bg-teal-800 text-white hover:bg-teal-900'
                        : 'border-teal-300 dark:border-teal-700/70 text-teal-800 dark:text-teal-300 bg-teal-50/70 dark:bg-teal-950/30 hover:bg-teal-100 dark:hover:bg-teal-900/40'
                    }`}
                  >
                    <PlayCircle className="w-4 h-4" />
                    {showVideoLesson ? 'Hide Video' : 'Video Lesson'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFlashcards((v) => {
                        const next = !v;
                        if (next) setShowVideoLesson(false);
                        return next;
                      });
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      showFlashcards
                        ? 'border-amber-600 bg-amber-600 text-white hover:bg-amber-700'
                        : 'border-amber-300 dark:border-amber-700/70 text-amber-800 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/40'
                    }`}
                  >
                    <Layers className="w-4 h-4" />
                    {showFlashcards ? 'Hide Flashcards' : 'Study Flashcards'}
                    <span
                      className={`text-xs font-mono-num ${
                        showFlashcards ? 'text-amber-100' : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      ({selected.keyDefinitions.length + selected.formulas.length})
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenInClassroom(selected)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 whitespace-nowrap"
                  >
                    <BookOpen className="w-4 h-4" />
                    Teach in Classroom
                  </button>
                </div>
              </div>

              {showVideoLesson && (
                <div className="p-4 rounded-xl border border-teal-200 dark:border-teal-800/60 bg-teal-50/30 dark:bg-slate-900/40 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Animated Video Lesson — Ch. {selected.chapterNumber}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowVideoLesson(false)}
                      className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                    >
                      Close
                    </button>
                  </div>
                  <VideoLessonPlayer chapter={selected} />
                </div>
              )}

              {showFlashcards && (
                <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/30 dark:bg-slate-900/40 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Flashcard Study Mode — Ch. {selected.chapterNumber}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowFlashcards(false)}
                      className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                    >
                      Close
                    </button>
                  </div>
                  <FlashcardsPanel chapter={selected} />
                </div>
              )}

              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">{selected.summary}</p>
              {selected.malayalamSummary && (
                <p className="text-xs font-malayalam text-teal-800 dark:text-teal-300 bg-teal-50/60 dark:bg-teal-950/30 rounded-lg p-3">
                  {selected.malayalamSummary}
                </p>
              )}

              <div>
                <h3 className="text-sm font-semibold mb-2">Learning Objectives</h3>
                <ul className="space-y-1.5 text-sm text-slate-600 dark:text-slate-300 list-disc pl-5">
                  {selected.learningObjectives.map((obj) => (
                    <li key={obj}>{obj}</li>
                  ))}
                </ul>
              </div>

              {selected.keyDefinitions.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold mb-2">Key Definitions &amp; Concepts</h3>
                  <div className="space-y-2.5">
                    {selected.keyDefinitions.map((def) => (
                      <div key={def.term} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{def.term}</div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">{def.definitionEn}</p>
                        {def.definitionMl && (
                          <p className="text-[11px] font-malayalam text-teal-800 dark:text-teal-300 mt-1">{def.definitionMl}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selected.formulas.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold mb-2">Key Rules & Formulas</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {selected.formulas.map((f) => (
                      <div key={f.label} className="p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                        <div className="text-xs text-slate-500 dark:text-slate-400">{f.label}</div>
                        <div className="font-mono-num text-sm font-medium mt-0.5">{f.expression}</div>
                        {f.note && <div className="text-xs text-slate-500 mt-1">{f.note}</div>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selected.workedExamples.length > 0 && (
                <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {selected.workedExamples.map((ex) => (
                    <div key={ex.title} className="space-y-2">
                      <div className="text-xs text-amber-700 dark:text-amber-400 font-medium">
                        {ex.title} · {ex.pageRef}
                      </div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{ex.problem}</p>
                      <ol className="list-decimal pl-5 text-sm text-slate-600 dark:text-slate-300 space-y-1">
                        {ex.steps.map((st, idx) => (
                          <li key={idx}>{st}</li>
                        ))}
                      </ol>
                      <div className="text-sm font-semibold text-teal-800 dark:text-teal-300">
                        Answer: {ex.answer}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Textbook PDF / Worksheet upload panel */}
          {isAdmin && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] p-5 space-y-4">
              <div className="flex items-center gap-2">
                <FileUp className="w-5 h-5 text-teal-700 dark:text-teal-400" />
                <div>
                  <h3 className="font-display font-semibold text-base">Upload Textbook PDF or Worksheet</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Analyze scanned pages (PDF, PNG, JPEG, WebP up to 50 MB via direct chunked Appwrite Storage upload)
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input
                  type="text"
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="Material title (e.g., Science Ch 1 Plants)"
                  className="sm:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
                />
                <select
                  value={uploadSubject}
                  onChange={(e) => setUploadSubject(e.target.value)}
                  aria-label="Upload subject"
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
                >
                  {collectSubjects(chapters, true).map((subj) => (
                    <option key={subj} value={subj}>
                      {subj}
                    </option>
                  ))}
                </select>
                <select
                  value={materialType}
                  onChange={(e) => setMaterialType(e.target.value as typeof materialType)}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
                >
                  <option value="textbook">Textbook PDF</option>
                  <option value="worksheet">Worksheet</option>
                  <option value="exam_paper">Exam Paper</option>
                  <option value="school_note">School Note</option>
                </select>
              </div>
              <label className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 cursor-pointer">
                <FileUp className="w-4 h-4" />
                {uploading
                  ? uploadPct > 0 && uploadPct < 100
                    ? `Uploading ${uploadPct}%...`
                    : 'Saving & analyzing...'
                  : 'Choose File & Upload'}
                <input
                  type="file"
                  accept="application/pdf,image/png,image/jpeg,image/webp"
                  disabled={uploading}
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
              {uploadMsg && <p className="text-xs text-slate-600 dark:text-slate-300">{uploadMsg}</p>}
            </div>
          )}

          {uploads.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] p-5 space-y-3">
              <h3 className="font-display font-semibold text-base">Uploaded School Materials</h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {uploads.map((u) => (
                  <div key={u.id} className="py-3 text-sm space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{u.title}</span>
                      <span className="text-xs text-slate-500 font-mono-num">
                        {u.subject || DEFAULT_SUBJECT} · {u.materialType} · {Math.round(u.fileSize / 1024)} KB
                      </span>
                    </div>
                    {u.extractedPageRef && (
                      <div className="text-xs text-slate-500">Detected pages: {u.extractedPageRef}</div>
                    )}
                    {typeof u.aiAnalysisJson?.['summary'] === 'string' && (
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {u.aiAnalysisJson['summary']}
                      </p>
                    )}
                    {u.unreadablePages && (
                      <p className="text-xs text-amber-700 dark:text-amber-400">
                        Unreadable pages noted: {u.unreadablePages}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <ChapterEditorModal
        isOpen={editorOpen}
        onClose={() => {
          setEditorOpen(false);
          setEditingChapter(null);
        }}
        existingChapters={chapters}
        editingChapter={editingChapter}
        defaultSubject={selectedSubject !== 'All' ? selectedSubject : 'Science'}
        onSaved={(saved) => {
          setSelectedSubject(saved.subject);
          setSelected(saved);
          onChaptersChanged?.(saved);
        }}
      />
    </div>
  );
}
