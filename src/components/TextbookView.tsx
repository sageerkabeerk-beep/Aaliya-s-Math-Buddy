import { useEffect, useState } from 'react';
import { BookOpen, ExternalLink, FileUp, Pencil, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import { authFetch, isAppwriteClientConfigured, uploadTextbookFileDirect } from '../lib/appwrite.ts';
import {
  collectSubjects,
  DEFAULT_SUBJECT,
  getSubjectPreset,
  isMathSubject,
  normalizeSubjectName,
} from '../lib/subjects.ts';
import {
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
import { ChapterEditorModal, type ChapterDraftPrefill } from './ChapterEditorModal.tsx';
import { QuickStudyKit } from './QuickStudyKit.tsx';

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
  const [uploadSubjectMode, setUploadSubjectMode] = useState<'preset' | 'custom'>('preset');
  const [uploadSubject, setUploadSubject] = useState<string>(DEFAULT_SUBJECT);
  const [customUploadSubject, setCustomUploadSubject] = useState('');
  const [materialType, setMaterialType] = useState<'textbook' | 'worksheet' | 'exam_paper' | 'school_note'>('textbook');
  const [bucketId, setBucketId] = useState('textbooks');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingChapter, setEditingChapter] = useState<TextbookChapter | null>(null);
  const [draftPrefill, setDraftPrefill] = useState<ChapterDraftPrefill | null>(null);
  const [confirmDeleteChapterId, setConfirmDeleteChapterId] = useState<string | null>(null);
  const [confirmDeleteSubject, setConfirmDeleteSubject] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [adminMsg, setAdminMsg] = useState('');
  const [showStudyKit, setShowStudyKit] = useState(false);

  const isAdmin = user?.role === 'super_admin' || user?.role === 'admin';
  const effectiveUploadSubject = normalizeSubjectName(
    uploadSubjectMode === 'custom' ? customUploadSubject : uploadSubject,
  );
  const hasMathChapters = chapters.some((c) => isMathSubject(c.subject));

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
    if (filtered.length === 0) {
      setSelected(null);
    } else if (!selected || !filtered.some((c) => c.id === selected.id)) {
      setSelected(filtered[0]!);
    }
    setConfirmDeleteChapterId(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSubject, chapters.length]);

  useEffect(() => {
    setShowStudyKit(false);
    setConfirmDeleteChapterId(null);
  }, [selected?.id]);

  const handleDeleteChapter = async (ch: TextbookChapter) => {
    setDeleting(true);
    setAdminMsg('');
    try {
      const res = await authFetch(`/api/chapters/${ch.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Unable to delete chapter.');
      setConfirmDeleteChapterId(null);
      setAdminMsg(`Removed ${ch.subject} Chapter ${ch.chapterNumber}: ${ch.title}.`);
      onChaptersChanged?.();
    } catch (err) {
      setAdminMsg(err instanceof Error ? err.message : 'Unable to delete chapter.');
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteSubject = async (subjectName: string) => {
    setDeleting(true);
    setAdminMsg('');
    try {
      const res = await authFetch(
        `/api/subjects/${encodeURIComponent(subjectName)}?deleteUploads=true`,
        { method: 'DELETE' },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Unable to remove subject.');
      setConfirmDeleteSubject(null);
      setSelectedSubject('All');
      setUploads((prev) =>
        prev.filter(
          (u) => (u.subject || DEFAULT_SUBJECT).toLowerCase() !== subjectName.toLowerCase(),
        ),
      );
      setAdminMsg(
        `Removed "${subjectName}" (${Number(data.deletedChaptersCount ?? 0)} chapter(s) removed).`,
      );
      onChaptersChanged?.();
    } catch (err) {
      setAdminMsg(err instanceof Error ? err.message : 'Unable to remove subject.');
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteUpload = async (uploadId: string, title: string) => {
    setUploadMsg('');
    try {
      const res = await authFetch(`/api/textbooks/uploads/${uploadId}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Unable to delete uploaded file.');
      setUploads((prev) => prev.filter((u) => u.id !== uploadId));
      setUploadMsg(`Removed "${title}" from uploaded textbooks.`);
    } catch (err) {
      setUploadMsg(err instanceof Error ? err.message : 'Unable to delete uploaded file.');
    }
  };

  const handleCreateChapterFromUpload = (u: TextbookUploadRow) => {
    const analysis = u.aiAnalysisJson ?? {};
    const detectedTitle =
      typeof analysis['detectedChapterTitle'] === 'string' && analysis['detectedChapterTitle'].trim()
        ? analysis['detectedChapterTitle'].trim()
        : u.title;
    const detectedSummary =
      typeof analysis['summary'] === 'string' && analysis['summary'].trim()
        ? analysis['summary'].trim()
        : `Lesson notes from uploaded ${u.subject} material "${u.title}".`;
    const pageMatch = String(u.extractedPageRef || '').match(/(\d+)\s*[-–to]+\s*(\d+)/i);
    const startPage = pageMatch ? Math.max(1, Number(pageMatch[1])) : 1;
    const endPage = pageMatch ? Math.max(startPage, Number(pageMatch[2])) : 12;

    setEditingChapter(null);
    setDraftPrefill({
      subject: u.subject || DEFAULT_SUBJECT,
      title: detectedTitle.slice(0, 160),
      summary: detectedSummary.slice(0, 3500),
      textbookTitle: `${u.subject || DEFAULT_SUBJECT} Textbook`,
      startPage,
      endPage,
    });
    setEditorOpen(true);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 50 * 1024 * 1024) {
      setUploadMsg('Please choose a file under 50 MB.');
      e.target.value = '';
      return;
    }
    if (uploadSubjectMode === 'custom' && customUploadSubject.trim().length < 2) {
      setUploadMsg('Please enter a subject name before uploading.');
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
              subject: effectiveUploadSubject,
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
            formData.append('subject', effectiveUploadSubject);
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
        formData.append('subject', effectiveUploadSubject);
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
            {subjects.length === 0
              ? 'No subjects added yet'
              : selectedSubject === 'All'
                ? `${subjects.join(' · ')} · ${TEXTBOOK_PUBLISHER}`
                : `${selectedSubject} · ${getSubjectPreset(selectedSubject).defaultTextbook}`}
          </p>
          <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-slate-50 mt-1">
            Digital Textbook Knowledge Base
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 max-w-2xl leading-relaxed">
            {chapters.length > 0
              ? `Browse ${chapters.length} chapter${chapters.length === 1 ? '' : 's'} across ${subjects.length} subject${subjects.length === 1 ? '' : 's'}. Admins can add, replace, or remove any subject or textbook anytime when changing classes.`
              : 'No textbooks or subjects are currently loaded. Admins can add subjects, chapters, or upload textbook PDFs below.'}
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-4">
            <button
              type="button"
              onClick={() => {
                setSelectedSubject('All');
                setConfirmDeleteSubject(null);
              }}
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
                    setUploadSubjectMode('preset');
                    setUploadSubject(subj);
                    setConfirmDeleteSubject(null);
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
                  setDraftPrefill(null);
                  setEditorOpen(true);
                }}
                className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold rounded-lg border border-dashed border-teal-600 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Subject / Chapter
              </button>
            )}
            {isAdmin && selectedSubject !== 'All' && (
              <button
                type="button"
                onClick={() => setConfirmDeleteSubject(selectedSubject)}
                className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold rounded-lg border border-red-300 dark:border-red-900 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove {selectedSubject}
              </button>
            )}
          </div>
          {isAdmin && confirmDeleteSubject && (
            <div className="mt-3 p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 flex flex-wrap items-center justify-between gap-3 text-xs text-red-800 dark:text-red-200">
              <span>
                Remove <strong>{confirmDeleteSubject}</strong> and all of its chapters and uploaded files?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => handleDeleteSubject(confirmDeleteSubject)}
                  className="px-3 py-1 rounded-md bg-red-700 text-white font-medium hover:bg-red-800 disabled:opacity-50"
                >
                  {deleting ? 'Removing...' : 'Confirm Remove'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteSubject(null)}
                  className="px-3 py-1 rounded-md border border-red-300 dark:border-red-800 hover:bg-white/60 dark:hover:bg-black/20"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
          {adminMsg && (
            <p className="mt-2 text-xs text-teal-800 dark:text-teal-300 font-medium">{adminMsg}</p>
          )}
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
            {hasMathChapters && (selectedSubject === 'All' || isMathSubject(selectedSubject)) && (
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
          {filtered.length === 0 ? (
            <div className="p-6 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {chapters.length === 0
                  ? 'No textbook chapters are currently loaded.'
                  : 'No chapters match your search or subject filter.'}
              </p>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingChapter(null);
                    setDraftPrefill(null);
                    setEditorOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Subject / Chapter
                </button>
              )}
            </div>
          ) : (
            filtered.map((ch) => {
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
            })
          )}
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
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingChapter(selected);
                          setDraftPrefill(null);
                          setEditorOpen(true);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteChapterId(selected.id)}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowStudyKit((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      showStudyKit
                        ? 'border-amber-600 bg-amber-600 text-white hover:bg-amber-700'
                        : 'border-amber-300 dark:border-amber-700/70 text-amber-800 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/40'
                    }`}
                  >
                    <Sparkles className="w-4 h-4" />
                    {showStudyKit ? 'Hide Study Kit' : 'Study Kit'}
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

              {isAdmin && confirmDeleteChapterId === selected.id && (
                <div className="p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 flex flex-wrap items-center justify-between gap-3 text-xs text-red-800 dark:text-red-200">
                  <span>
                    Delete <strong>{selected.subject} Chapter {selected.chapterNumber}: {selected.title}</strong>?
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => handleDeleteChapter(selected)}
                      className="px-3 py-1 rounded-md bg-red-700 text-white font-medium hover:bg-red-800 disabled:opacity-50"
                    >
                      {deleting ? 'Deleting...' : 'Confirm Delete'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteChapterId(null)}
                      className="px-3 py-1 rounded-md border border-red-300 dark:border-red-800"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {showStudyKit && (
                <div className="p-4 rounded-xl border border-teal-200 dark:border-teal-800/60 bg-teal-50/25 dark:bg-slate-900/40 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Quick Study Kit — Ch. {selected.chapterNumber}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowStudyKit(false)}
                      className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                    >
                      Close
                    </button>
                  </div>
                  <QuickStudyKit chapter={selected} />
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
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Subject for Uploaded Textbook
                    </label>
                    <button
                      type="button"
                      onClick={() => setUploadSubjectMode((m) => (m === 'preset' ? 'custom' : 'preset'))}
                      className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
                    >
                      {uploadSubjectMode === 'preset' ? '+ Enter custom subject' : 'Choose from subject list'}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <input
                      type="text"
                      value={uploadTitle}
                      onChange={(e) => setUploadTitle(e.target.value)}
                      placeholder="Material title (e.g., Grade 6 Science Ch 1)"
                      className="sm:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
                    />
                    {uploadSubjectMode === 'preset' ? (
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
                    ) : (
                      <input
                        type="text"
                        value={customUploadSubject}
                        onChange={(e) => setCustomUploadSubject(e.target.value)}
                        placeholder="Custom subject name..."
                        className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
                      />
                    )}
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
                  <div key={u.id} className="py-3 text-sm space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-medium">{u.title}</span>
                        <span className="ml-2 text-xs text-slate-500 font-mono-num">
                          {u.subject || DEFAULT_SUBJECT} · {u.materialType} · {Math.round(u.fileSize / 1024)} KB
                        </span>
                      </div>
                      {isAdmin && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCreateChapterFromUpload(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30"
                          >
                            <Plus className="w-3 h-3" />
                            Create Chapter
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteUpload(u.id, u.title)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30"
                          >
                            <Trash2 className="w-3 h-3" />
                            Delete
                          </button>
                        </div>
                      )}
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
          setDraftPrefill(null);
        }}
        existingChapters={chapters}
        editingChapter={editingChapter}
        initialDraft={draftPrefill}
        defaultSubject={selectedSubject !== 'All' ? selectedSubject : chapters[0]?.subject || DEFAULT_SUBJECT}
        onSaved={(saved) => {
          setSelectedSubject(saved.subject);
          setSelected(saved);
          onChaptersChanged?.(saved);
        }}
      />
    </div>
  );
}
