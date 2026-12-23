import { useEffect, useState } from 'react';
import { Download, FileUp, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  authFetch,
  changeMyPassword,
  isAppwriteClientConfigured,
  uploadTextbookFileDirect,
} from '../lib/appwrite.ts';
import {
  collectSubjects,
  DEFAULT_SUBJECT,
  getSubjectPreset,
  normalizeSubjectName,
} from '../lib/subjects.ts';
import { resolveVoiceModel, VOICE_MODEL_OPTIONS } from '../lib/voice-models.ts';
import type {
  AiConfig,
  AppSettings,
  AppUser,
  LearningHistoryRow,
  StudentProfile,
  TextbookChapter,
  TextbookUploadRow,
  UserRole,
} from '../types.ts';
import { ChapterEditorModal, type ChapterDraftPrefill } from './ChapterEditorModal.tsx';

interface AdminConsoleViewProps {
  currentUser: AppUser;
  chapters: TextbookChapter[];
  onSettingsUpdated: () => void;
  onChaptersChanged?: () => void;
}

interface AuditLogRow {
  id: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  createdAt: string;
}

export function AdminConsoleView({
  currentUser,
  chapters,
  onSettingsUpdated,
  onChaptersChanged,
}: AdminConsoleViewProps) {
  const isSuperAdmin = currentUser.role === 'super_admin';
  const [tab, setTab] = useState<'overview' | 'subjects' | 'users' | 'ai' | 'settings' | 'homework' | 'audit'>('overview');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingChapter, setEditingChapter] = useState<TextbookChapter | null>(null);
  const [draftPrefill, setDraftPrefill] = useState<ChapterDraftPrefill | null>(null);
  const [chapterSubjectFilter, setChapterSubjectFilter] = useState('All');
  const [confirmDeleteChapterId, setConfirmDeleteChapterId] = useState<string | null>(null);
  const [confirmDeleteSubject, setConfirmDeleteSubject] = useState<string | null>(null);
  const [deletingSubject, setDeletingSubject] = useState(false);
  const [uploads, setUploads] = useState<TextbookUploadRow[]>([]);
  const [bucketId, setBucketId] = useState('textbooks');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadSubjectMode, setUploadSubjectMode] = useState<'preset' | 'custom'>('preset');
  const [uploadSubject, setUploadSubject] = useState<string>(DEFAULT_SUBJECT);
  const [customUploadSubject, setCustomUploadSubject] = useState('');
  const [materialType, setMaterialType] = useState<'textbook' | 'worksheet' | 'exam_paper' | 'school_note'>('textbook');
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [counts, setCounts] = useState({ users: 0, students: 0, quizzesCompleted: 0, uploads: 0, averageAccuracyPct: 0 });
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [recentActivity, setRecentActivity] = useState<LearningHistoryRow[]>([]);
  const [usersList, setUsersList] = useState<AppUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [aiForm, setAiForm] = useState<AiConfig>({
    configKey: 'default',
    teacherName: 'Meera Teacher',
    avatarStyle: 'classic_teal',
    voiceName: 'studio:Kore',
    personality: 'Warm, patient, encouraging primary-school mathematics teacher who teaches step by step.',
    englishRatioPct: 92,
    malayalamAssistEnabled: true,
    systemPromptAddon: '',
  });
  const [settingsForm, setSettingsForm] = useState<AppSettings | null>(null);
  const [hwForm, setHwForm] = useState({
    studentId: '',
    chapterId: chapters[0]?.id ?? '',
    title: '',
    instructions: '',
    pageRef: '',
    dueDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
  });
  const [notice, setNotice] = useState('');
  const [noticeTone, setNoticeTone] = useState<'success' | 'error'>('success');
  const [savingAi, setSavingAi] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [studentNameDrafts, setStudentNameDrafts] = useState<Record<string, string>>({});
  const [studentGradeDrafts, setStudentGradeDrafts] = useState<Record<string, string>>({});
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  const showNotice = (msg: string, tone: 'success' | 'error' = 'success') => {
    setNotice(msg);
    setNoticeTone(tone);
  };

  const loadAll = async () => {
    try {
      const [ovRes, uRes, upRes, metaRes] = await Promise.all([
        authFetch('/api/admin/overview'),
        authFetch('/api/admin/users'),
        authFetch('/api/textbooks/uploads'),
        fetch('/api/public/meta'),
      ]);
      if (ovRes.ok) {
        const ov = await ovRes.json();
        setCounts(ov.counts);
        const loadedStudents: StudentProfile[] = ov.students ?? [];
        setStudents(loadedStudents);
        setStudentNameDrafts(
          Object.fromEntries(loadedStudents.map((s) => [s.id, s.fullName])),
        );
        setStudentGradeDrafts(
          Object.fromEntries(loadedStudents.map((s) => [s.id, s.grade])),
        );
        setRecentActivity(ov.recentActivity ?? []);
        if (ov.aiConfig) setAiForm(ov.aiConfig);
        if (ov.settings) setSettingsForm(ov.settings);
        if (loadedStudents[0] && !hwForm.studentId) {
          setHwForm((p) => ({ ...p, studentId: loadedStudents[0]!.id }));
        }
      }
      if (uRes.ok) {
        const u = await uRes.json();
        setUsersList(u.users ?? []);
      }
      if (upRes.ok) {
        const up = await upRes.json();
        setUploads(up.uploads ?? []);
      }
      if (metaRes.ok) {
        const meta = await metaRes.json().catch(() => null);
        if (meta && typeof meta.storageBucketId === 'string' && meta.storageBucketId.trim()) {
          setBucketId(meta.storageBucketId.trim());
        }
      }
      if (isSuperAdmin) {
        const logRes = await authFetch('/api/admin/audit-logs');
        if (logRes.ok) {
          const ld = await logRes.json();
          setAuditLogs(ld.logs ?? []);
        }
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to load admin data.');
    }
  };

  const handleDeleteChapter = async (ch: TextbookChapter) => {
    setNotice('');
    try {
      const res = await authFetch(`/api/chapters/${ch.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showNotice(data.error || 'Unable to delete chapter.', 'error');
        return;
      }
      setConfirmDeleteChapterId(null);
      showNotice(`Deleted ${ch.subject} Chapter ${ch.chapterNumber}: ${ch.title}.`, 'success');
      onChaptersChanged?.();
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Unable to delete chapter.', 'error');
    }
  };

  const handleDeleteSubject = async (subjectName: string) => {
    setDeletingSubject(true);
    setNotice('');
    try {
      const res = await authFetch(
        `/api/subjects/${encodeURIComponent(subjectName)}?deleteUploads=true`,
        { method: 'DELETE' },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showNotice(data.error || 'Unable to remove subject.', 'error');
        return;
      }
      setConfirmDeleteSubject(null);
      setChapterSubjectFilter('All');
      setUploads((prev) =>
        prev.filter(
          (u) => (u.subject || DEFAULT_SUBJECT).toLowerCase() !== subjectName.toLowerCase(),
        ),
      );
      showNotice(
        `Removed "${subjectName}" (${Number(data.deletedChaptersCount ?? 0)} chapter(s) and ${Number(data.deletedUploadsCount ?? 0)} uploaded file(s)).`,
        'success',
      );
      onChaptersChanged?.();
      void loadAll();
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Unable to remove subject.', 'error');
    } finally {
      setDeletingSubject(false);
    }
  };

  const handleAdminUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 50 * 1024 * 1024) {
      showNotice('Please choose a file under 50 MB.', 'error');
      e.target.value = '';
      return;
    }
    if (uploadSubjectMode === 'custom' && customUploadSubject.trim().length < 2) {
      showNotice('Please enter a subject name before uploading.', 'error');
      e.target.value = '';
      return;
    }
    const targetSubject = normalizeSubjectName(
      uploadSubjectMode === 'custom' ? customUploadSubject : uploadSubject,
    );
    const effectiveTitle = uploadTitle.trim() || file.name;
    setUploading(true);
    setUploadPct(0);
    setNotice('');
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
              subject: targetSubject,
              materialType,
              chapterId: '',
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
            formData.append('subject', targetSubject);
            formData.append('materialType', materialType);
            const res = await authFetch('/api/textbooks/upload', { method: 'POST', body: formData });
            data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Upload failed.');
          } else {
            throw directErr;
          }
        }
      } else {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('title', effectiveTitle);
        formData.append('subject', targetSubject);
        formData.append('materialType', materialType);
        const res = await authFetch('/api/textbooks/upload', { method: 'POST', body: formData });
        data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Upload failed.');
      }
      setUploads((prev) => [data.upload, ...prev]);
      setUploadTitle('');
      showNotice(`Uploaded "${effectiveTitle}" under ${targetSubject}.`, 'success');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Unable to upload textbook file.', 'error');
    } finally {
      setUploading(false);
      setUploadPct(0);
      e.target.value = '';
    }
  };

  const handleDeleteUpload = async (u: TextbookUploadRow) => {
    setNotice('');
    try {
      const res = await authFetch(`/api/textbooks/uploads/${u.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showNotice(data.error || 'Unable to delete uploaded file.', 'error');
        return;
      }
      setUploads((prev) => prev.filter((item) => item.id !== u.id));
      showNotice(`Deleted uploaded textbook "${u.title}".`, 'success');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Unable to delete uploaded file.', 'error');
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

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRoleChange = async (userId: string, role: UserRole) => {
    setNotice('');
    const res = await authFetch(`/api/admin/users/${userId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice(data.error || 'Role update failed.');
      return;
    }
    setNotice('Role updated and recorded in audit log.');
    loadAll();
  };

  const handleToggleStudentMonitoring = async (student: StudentProfile) => {
    const res = await authFetch(`/api/admin/students/${student.id}/assign`, {
      method: 'PATCH',
      body: JSON.stringify({ monitoringEnabled: !student.monitoringEnabled }),
    });
    if (res.ok) {
      setStudents((prev) =>
        prev.map((s) => (s.id === student.id ? { ...s, monitoringEnabled: !s.monitoringEnabled } : s)),
      );
      setNotice('Student monitoring setting saved.');
    }
  };

  const handleSaveAi = async () => {
    setSavingAi(true);
    setNotice('');
    try {
      const payload: AiConfig = {
        ...aiForm,
        voiceName: resolveVoiceModel(aiForm.voiceName).id,
        systemPromptAddon: aiForm.systemPromptAddon ?? '',
      };
      const res = await authFetch('/api/admin/ai-config', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showNotice(data.error || 'Unable to save AI teacher settings.', 'error');
        return;
      }
      setAiForm(payload);
      showNotice('AI teacher settings saved permanently in Appwrite.', 'success');
      onSettingsUpdated();
    } catch (err) {
      showNotice(
        err instanceof Error ? err.message : 'Unable to save AI teacher settings.',
        'error',
      );
    } finally {
      setSavingAi(false);
    }
  };

  const handleSaveStudentName = async (student: StudentProfile) => {
    const nextName = (studentNameDrafts[student.id] ?? student.fullName).trim();
    const nextGrade = (studentGradeDrafts[student.id] ?? student.grade).trim();
    if (!nextName) {
      showNotice('Student name cannot be empty.', 'error');
      return;
    }
    setSavingStudentId(student.id);
    setNotice('');
    try {
      const res = await authFetch(`/api/admin/students/${student.id}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: nextName,
          ...(nextGrade ? { grade: nextGrade } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showNotice(data.error || 'Unable to update student name.', 'error');
        return;
      }
      const updatedStudent: StudentProfile = data.student ?? {
        ...student,
        fullName: nextName,
        grade: nextGrade || student.grade,
      };
      setStudents((prev) => prev.map((s) => (s.id === student.id ? updatedStudent : s)));
      setStudentNameDrafts((prev) => ({ ...prev, [student.id]: updatedStudent.fullName }));
      setStudentGradeDrafts((prev) => ({ ...prev, [student.id]: updatedStudent.grade }));
      showNotice(`Updated student profile to "${updatedStudent.fullName}".`, 'success');
      onSettingsUpdated();
    } catch (err) {
      showNotice(
        err instanceof Error ? err.message : 'Unable to update student name.',
        'error',
      );
    } finally {
      setSavingStudentId(null);
    }
  };

  const handleSaveSettings = async () => {
    if (!settingsForm) return;
    if (!settingsForm.appName.trim()) {
      showNotice('Application name cannot be empty.', 'error');
      return;
    }
    setSavingSettings(true);
    setNotice('');
    try {
      const res = await authFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          ...settingsForm,
          appName: settingsForm.appName.trim(),
          schoolName: settingsForm.schoolName.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showNotice(data.error || 'Unable to save application settings.', 'error');
        return;
      }
      if (data.settings) setSettingsForm(data.settings);
      showNotice('Application and school settings updated.', 'success');
      onSettingsUpdated();
    } catch (err) {
      showNotice(
        err instanceof Error ? err.message : 'Unable to save application settings.',
        'error',
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAssignHomework = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice('');
    const res = await authFetch('/api/homework', {
      method: 'POST',
      body: JSON.stringify(hwForm),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice(data.error || 'Unable to assign homework.');
      return;
    }
    setNotice('Homework assigned successfully.');
    setHwForm((p) => ({ ...p, title: '', instructions: '', pageRef: '' }));
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setNotice('New password must be at least 8 characters long.');
      return;
    }
    setChangingPassword(true);
    setNotice('');
    try {
      await changeMyPassword(newPassword, oldPassword.trim() || undefined);
      setOldPassword('');
      setNewPassword('');
      setNotice('Your Super Admin account password has been updated.');
    } catch (err) {
      setNotice(
        err instanceof Error
          ? err.message
          : 'Could not update password. Verify your current password and try again.',
      );
    } finally {
      setChangingPassword(false);
    }
  };

  const handleExport = async () => {
    const res = await authFetch('/api/admin/export');
    if (!res.ok) {
      setNotice('Export failed.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'aaliyas-math-buddy-export.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Role-based Administration · Signed in as {currentUser.role.replace('_', ' ')}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold mt-0.5">
            {isSuperAdmin ? 'Super Admin Console' : 'Admin Management Dashboard'}
          </h1>
        </div>
        {isSuperAdmin && (
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Export Backup JSON
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit">
        {([
          ['overview', 'Monitoring'],
          ['subjects', 'Subjects & Chapters'],
          ['users', 'Accounts & RBAC'],
          ['homework', 'Assign Homework'],
          ['settings', isSuperAdmin ? 'Settings & Names' : 'App & Student Names'],
          ...(isSuperAdmin
            ? ([
                ['ai', 'AI Teacher'],
                ['audit', 'Audit Logs'],
              ] as const)
            : []),
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === key
                ? 'bg-white dark:bg-[#151E29] text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {notice && (
        <div
          className={`px-4 py-2.5 rounded-lg border text-sm ${
            noticeTone === 'error'
              ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
              : 'bg-teal-50 dark:bg-teal-950/40 border-teal-200 dark:border-teal-800 text-teal-900 dark:text-teal-200'
          }`}
        >
          {notice}
        </div>
      )}

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {[
              { label: 'Accounts', value: counts.users },
              { label: 'Students', value: counts.students },
              { label: 'Quizzes Taken', value: counts.quizzesCompleted },
              { label: 'Uploaded Files', value: counts.uploads },
              { label: 'Avg Accuracy', value: `${counts.averageAccuracyPct}%` },
            ].map((m) => (
              <div key={m.label} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29]">
                <div className="text-xs text-slate-500">{m.label}</div>
                <div className="text-2xl font-display font-semibold font-mono-num mt-1">{m.value}</div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] p-5">
            <h2 className="font-display font-semibold text-base mb-3">Student Monitoring Controls</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              Privacy-conscious learning logs only — no webcam, covert microphone, or keystroke monitoring.
            </p>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {students.map((s) => (
                <div key={s.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                  <div>
                    <div className="font-medium">{s.fullName} · {s.grade}</div>
                    <div className="text-xs text-slate-500 font-mono-num">
                      {s.totalMinutes} min · Level {s.currentLevel} · Streak {s.streakDays}d
                    </div>
                  </div>
                  {isSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => handleToggleStudentMonitoring(s)}
                      className={`px-3 py-1 text-xs font-medium rounded-md border ${
                        s.monitoringEnabled
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Monitoring: {s.monitoringEnabled ? 'ON' : 'OFF'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] p-5">
            <h2 className="font-display font-semibold text-base mb-3">Recent Platform Activity</h2>
            {recentActivity.length === 0 ? (
              <p className="text-sm text-slate-500">No learning activity recorded yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {recentActivity.map((act) => (
                  <div key={act.id} className="py-2 flex items-center justify-between gap-4">
                    <span>{act.summary}</span>
                    <span className="text-xs text-slate-500 font-mono-num shrink-0">
                      {new Date(act.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] p-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <th className="py-2 pr-4 font-medium">Name</th>
                <th className="py-2 pr-4 font-medium">Email</th>
                <th className="py-2 pr-4 font-medium">Role</th>
                <th className="py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {usersList.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 pr-4 font-medium">{u.displayName}</td>
                  <td className="py-2.5 pr-4 text-slate-500">{u.email}</td>
                  <td className="py-2.5 pr-4">
                    {isSuperAdmin ? (
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole)}
                        className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
                      >
                        <option value="user">user (Student)</option>
                        <option value="parent">parent</option>
                        <option value="admin">admin</option>
                        <option value="super_admin">super_admin</option>
                      </select>
                    ) : (
                      <span className="capitalize">{u.role}</span>
                    )}
                  </td>
                  <td className="py-2.5 capitalize">{u.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'homework' && (
        <form onSubmit={handleAssignHomework} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] p-6 space-y-4 max-w-2xl">
          <h2 className="font-display font-semibold text-base">Assign Chapter Homework</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={hwForm.studentId}
              onChange={(e) => setHwForm((p) => ({ ...p, studentId: e.target.value }))}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
            >
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.fullName}</option>
              ))}
            </select>
            <select
              value={hwForm.chapterId}
              onChange={(e) => setHwForm((p) => ({ ...p, chapterId: e.target.value }))}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
            >
              {chapters.map((c) => (
                <option key={c.id} value={c.id}>Ch. {c.chapterNumber}: {c.title}</option>
              ))}
            </select>
          </div>
          <input
            type="text"
            required
            placeholder="Homework title"
            value={hwForm.title}
            onChange={(e) => setHwForm((p) => ({ ...p, title: e.target.value }))}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
          />
          <textarea
            required
            rows={3}
            placeholder={`Instructions for ${students.find((s) => s.id === hwForm.studentId)?.fullName ?? 'student'}...`}
            value={hwForm.instructions}
            onChange={(e) => setHwForm((p) => ({ ...p, instructions: e.target.value }))}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Textbook page ref (e.g., p. 71)"
              value={hwForm.pageRef}
              onChange={(e) => setHwForm((p) => ({ ...p, pageRef: e.target.value }))}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
            />
            <input
              type="date"
              required
              value={hwForm.dueDate}
              onChange={(e) => setHwForm((p) => ({ ...p, dueDate: e.target.value }))}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2 text-sm font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800"
          >
            Assign Homework
          </button>
        </form>
      )}

      {tab === 'ai' && isSuperAdmin && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] p-6 space-y-4 max-w-2xl">
          <h2 className="font-display font-semibold text-base">Customize AI Mathematics Teacher</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Teacher Name</label>
              <input
                type="text"
                value={aiForm.teacherName}
                onChange={(e) => setAiForm((p) => ({ ...p, teacherName: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">3D Avatar Style</label>
              <select
                value={aiForm.avatarStyle}
                onChange={(e) => setAiForm((p) => ({ ...p, avatarStyle: e.target.value as AiConfig['avatarStyle'] }))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
              >
                <option value="classic_teal">Classic Teal Kurta</option>
                <option value="warm_amber">Warm Amber Saree</option>
                <option value="academic_slate">Academic Slate</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="admin-voice-model" className="block text-xs text-slate-500 mb-1">
              Default Teacher Voice Model
            </label>
            <select
              id="admin-voice-model"
              value={resolveVoiceModel(aiForm.voiceName).id}
              onChange={(e) => setAiForm((p) => ({ ...p, voiceName: e.target.value }))}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
            >
              {VOICE_MODEL_OPTIONS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label} — {v.description}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">
              English Teaching Ratio: <span className="font-mono-num">{aiForm.englishRatioPct}%</span>
            </label>
            <input
              type="range"
              min={70}
              max={100}
              value={aiForm.englishRatioPct}
              onChange={(e) => setAiForm((p) => ({ ...p, englishRatioPct: Number(e.target.value) }))}
              className="w-full accent-teal-700"
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={aiForm.malayalamAssistEnabled}
              onChange={(e) => setAiForm((p) => ({ ...p, malayalamAssistEnabled: e.target.checked }))}
            />
            Allow optional Malayalam helper explanations
          </label>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Personality Guidance</label>
            <textarea
              rows={3}
              value={aiForm.personality}
              onChange={(e) => setAiForm((p) => ({ ...p, personality: e.target.value }))}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
            />
          </div>
          <button
            type="button"
            onClick={handleSaveAi}
            disabled={savingAi}
            className="px-5 py-2 text-sm font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50"
          >
            {savingAi ? 'Saving...' : 'Save AI Teacher Configuration'}
          </button>
        </div>
      )}

      {tab === 'settings' && (
        <div className="space-y-6 max-w-3xl">
          {settingsForm && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] p-6 space-y-4">
              <div>
                <h2 className="font-display font-semibold text-base">Application &amp; School Branding</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Updates the app name shown in the navigation bar, browser title, sign-in modal, and footer.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="admin-app-name" className="block text-xs text-slate-500 mb-1">
                    Application Name
                  </label>
                  <input
                    id="admin-app-name"
                    type="text"
                    maxLength={80}
                    value={settingsForm.appName}
                    onChange={(e) => setSettingsForm((p) => (p ? { ...p, appName: e.target.value } : p))}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
                  />
                </div>
                <div>
                  <label htmlFor="admin-school-name" className="block text-xs text-slate-500 mb-1">
                    School Name
                  </label>
                  <input
                    id="admin-school-name"
                    type="text"
                    maxLength={140}
                    value={settingsForm.schoolName}
                    onChange={(e) => setSettingsForm((p) => (p ? { ...p, schoolName: e.target.value } : p))}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
                  />
                </div>
              </div>
              {isSuperAdmin && (
                <div className="space-y-2 text-sm pt-1">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={settingsForm.monitoringGlobalEnabled}
                      onChange={(e) =>
                        setSettingsForm((p) => (p ? { ...p, monitoringGlobalEnabled: e.target.checked } : p))
                      }
                    />
                    Enable global learning activity monitoring
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={settingsForm.notificationsEnabled}
                      onChange={(e) =>
                        setSettingsForm((p) => (p ? { ...p, notificationsEnabled: e.target.checked } : p))
                      }
                    />
                    Enable lesson and assessment notifications
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={settingsForm.maintenanceMode}
                      onChange={(e) =>
                        setSettingsForm((p) => (p ? { ...p, maintenanceMode: e.target.checked } : p))
                      }
                    />
                    Maintenance mode
                  </label>
                </div>
              )}
              <button
                type="button"
                onClick={handleSaveSettings}
                disabled={savingSettings}
                className="px-5 py-2 text-sm font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {savingSettings ? 'Saving...' : 'Save App & School Name'}
              </button>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] p-6 space-y-4">
            <div>
              <h2 className="font-display font-semibold text-base">Student Profile Names</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Rename any student profile. The AI teacher, classroom greeting, and progress reports use this name immediately.
              </p>
            </div>
            {students.length === 0 ? (
              <p className="text-sm text-slate-500">No student profiles found yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {students.map((s) => {
                  const draftName = studentNameDrafts[s.id] ?? s.fullName;
                  const draftGrade = studentGradeDrafts[s.id] ?? s.grade;
                  const unchanged =
                    draftName.trim() === s.fullName && draftGrade.trim() === s.grade;
                  return (
                    <div
                      key={s.id}
                      className="py-3 grid grid-cols-1 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)_auto] gap-3 items-end"
                    >
                      <div>
                        <label
                          htmlFor={`student-name-${s.id}`}
                          className="block text-xs text-slate-500 mb-1"
                        >
                          Student Name
                        </label>
                        <input
                          id={`student-name-${s.id}`}
                          type="text"
                          maxLength={80}
                          value={draftName}
                          onChange={(e) =>
                            setStudentNameDrafts((prev) => ({ ...prev, [s.id]: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`student-grade-${s.id}`}
                          className="block text-xs text-slate-500 mb-1"
                        >
                          Class / Grade
                        </label>
                        <input
                          id={`student-grade-${s.id}`}
                          type="text"
                          maxLength={40}
                          value={draftGrade}
                          onChange={(e) =>
                            setStudentGradeDrafts((prev) => ({ ...prev, [s.id]: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={savingStudentId === s.id || unchanged || !draftName.trim()}
                        onClick={() => handleSaveStudentName(s)}
                        className="px-4 py-2 text-sm font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap"
                      >
                        {savingStudentId === s.id ? 'Saving...' : 'Save Name'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {isSuperAdmin && (
            <form
              onSubmit={handleChangePassword}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] p-6 space-y-3"
            >
            <h3 className="font-display font-semibold text-sm">Change My Account Password</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Updates the password for your signed-in Appwrite account ({currentUser.email}). Leave current password blank only if you signed up with Google OAuth.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Current Password</label>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  placeholder="Current password"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">New Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={changingPassword}
              className="px-5 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              {changingPassword ? 'Updating...' : 'Update Password'}
            </button>
          </form>
          )}
        </div>
      )}

      {tab === 'subjects' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-semibold text-base">Subjects, Chapters &amp; Textbooks</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add, upload, edit, or completely remove any subject and its chapters when moving classes.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {chapterSubjectFilter !== 'All' && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteSubject(chapterSubjectFilter)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-red-300 dark:border-red-900 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove {chapterSubjectFilter}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setEditingChapter(null);
                  setDraftPrefill(null);
                  setEditorOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800"
              >
                <Plus className="w-4 h-4" />
                Add Subject / Chapter
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setChapterSubjectFilter('All');
                setConfirmDeleteSubject(null);
              }}
              className={`px-3 py-1 text-xs font-medium rounded-lg border ${
                chapterSubjectFilter === 'All'
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              All ({chapters.length})
            </button>
            {collectSubjects(chapters).map((subj) => {
              const count = chapters.filter((c) => c.subject.toLowerCase() === subj.toLowerCase()).length;
              return (
                <button
                  key={subj}
                  type="button"
                  onClick={() => {
                    setChapterSubjectFilter(subj);
                    setUploadSubjectMode('preset');
                    setUploadSubject(subj);
                    setConfirmDeleteSubject(null);
                  }}
                  className={`px-3 py-1 text-xs font-medium rounded-lg border ${
                    chapterSubjectFilter.toLowerCase() === subj.toLowerCase()
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {subj} ({count})
                </button>
              );
            })}
          </div>

          {confirmDeleteSubject && (
            <div className="p-3.5 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 flex flex-wrap items-center justify-between gap-3 text-xs text-red-900 dark:text-red-200">
              <span>
                Remove <strong>{confirmDeleteSubject}</strong> along with all of its chapters and uploaded files?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={deletingSubject}
                  onClick={() => handleDeleteSubject(confirmDeleteSubject)}
                  className="px-3.5 py-1.5 rounded-lg bg-red-700 text-white font-semibold hover:bg-red-800 disabled:opacity-50"
                >
                  {deletingSubject ? 'Removing...' : 'Confirm Remove Subject'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteSubject(null)}
                  className="px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-800"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] overflow-x-auto">
            {chapters.filter(
              (ch) =>
                chapterSubjectFilter === 'All' ||
                ch.subject.toLowerCase() === chapterSubjectFilter.toLowerCase(),
            ).length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                No chapters added yet. Click <strong>Add Subject / Chapter</strong> or upload a textbook PDF below.
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <th className="py-2.5 px-4 font-medium">Subject</th>
                    <th className="py-2.5 px-3 font-medium">Ch.</th>
                    <th className="py-2.5 px-3 font-medium">Title</th>
                    <th className="py-2.5 px-3 font-medium">Pages</th>
                    <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {chapters
                    .filter(
                      (ch) =>
                        chapterSubjectFilter === 'All' ||
                        ch.subject.toLowerCase() === chapterSubjectFilter.toLowerCase(),
                    )
                    .map((ch) => (
                      <tr key={ch.id}>
                        <td className="py-2.5 px-4">
                          <span
                            className={`inline-block px-2 py-0.5 text-[11px] font-medium rounded-md border ${getSubjectPreset(ch.subject).badgeClass}`}
                          >
                            {ch.subject}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono-num text-xs">{ch.chapterNumber}</td>
                        <td className="py-2.5 px-3 font-medium">{ch.title}</td>
                        <td className="py-2.5 px-3 font-mono-num text-xs text-slate-500">
                          {ch.startPage}–{ch.endPage}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingChapter(ch);
                              setDraftPrefill(null);
                              setEditorOpen(true);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Pencil className="w-3 h-3" />
                            Edit
                          </button>
                          {confirmDeleteChapterId === ch.id ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleDeleteChapter(ch)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md bg-red-700 text-white hover:bg-red-800"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteChapterId(null)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteChapterId(ch.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded-md border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30"
                            >
                              <Trash2 className="w-3 h-3" />
                              Delete
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-semibold text-base">Upload &amp; Remove Textbook Files</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Upload PDF or image textbooks for any class/subject, create chapters from them, or delete old files.
                </p>
              </div>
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
                placeholder="Textbook title (e.g., Grade 6 Science)"
                className="sm:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
              />
              {uploadSubjectMode === 'preset' ? (
                <select
                  value={uploadSubject}
                  onChange={(e) => setUploadSubject(e.target.value)}
                  aria-label="Admin upload subject"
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
            <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 cursor-pointer">
              <FileUp className="w-4 h-4" />
              {uploading
                ? uploadPct > 0 && uploadPct < 100
                  ? `Uploading ${uploadPct}%...`
                  : 'Saving & analyzing...'
                : 'Upload Textbook PDF / Image'}
              <input
                type="file"
                accept="application/pdf,image/png,image/jpeg,image/webp"
                disabled={uploading}
                onChange={handleAdminUploadFile}
                className="hidden"
              />
            </label>

            {uploads.length > 0 && (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 pt-2 border-t border-slate-100 dark:border-slate-800">
                {uploads.map((u) => (
                  <div key={u.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <div className="font-medium truncate">{u.title}</div>
                      <div className="text-xs text-slate-500 font-mono-num">
                        {u.subject || DEFAULT_SUBJECT} · {u.materialType} · {Math.round(u.fileSize / 1024)} KB
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCreateChapterFromUpload(u)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30"
                      >
                        <Plus className="w-3 h-3" />
                        Create Chapter
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteUpload(u)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="w-3 h-3" />
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'audit' && isSuperAdmin && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] p-5 overflow-x-auto">
          <h2 className="font-display font-semibold text-base mb-3">Security & Audit Logs</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <th className="py-2 pr-4 font-medium">Action</th>
                <th className="py-2 pr-4 font-medium">Actor</th>
                <th className="py-2 pr-4 font-medium">Target</th>
                <th className="py-2 font-medium">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {auditLogs.map((l) => (
                <tr key={l.id}>
                  <td className="py-2 pr-4 font-mono-num text-xs">{l.action}</td>
                  <td className="py-2 pr-4">{l.actorEmail}</td>
                  <td className="py-2 pr-4 text-xs text-slate-500">{l.targetType} #{l.targetId}</td>
                  <td className="py-2 text-xs text-slate-500 font-mono-num">
                    {new Date(l.createdAt).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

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
        defaultSubject={
          chapterSubjectFilter !== 'All'
            ? chapterSubjectFilter
            : chapters[0]?.subject || DEFAULT_SUBJECT
        }
        onSaved={(saved) => {
          showNotice(`Saved ${saved.subject} Chapter ${saved.chapterNumber}: ${saved.title}.`, 'success');
          onChaptersChanged?.();
        }}
      />
    </div>
  );
}
