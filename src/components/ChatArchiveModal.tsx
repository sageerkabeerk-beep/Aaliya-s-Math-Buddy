import { useState } from 'react';
import { Archive, BookOpenCheck, ChevronDown, ChevronUp, RotateCcw, Trash2, X } from 'lucide-react';
import type { ArchivedChatRow, StudentProgressRow, TextbookChapter } from '../types.ts';

interface NewChatChapterModalProps {
  isOpen: boolean;
  chapters: TextbookChapter[];
  activeChapterId: string;
  progress: StudentProgressRow[];
  busy: boolean;
  onClose: () => void;
  onSelectChapterToRestudy: (chapter: TextbookChapter) => Promise<void>;
}

export function NewChatChapterModal({
  isOpen,
  chapters,
  activeChapterId,
  progress,
  busy,
  onClose,
  onSelectChapterToRestudy,
}: NewChatChapterModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-chat-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[84vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2
              id="new-chat-modal-title"
              className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100"
            >
              New Chat · Select Chapter to Re-Study
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Choose any chapter below to start a fresh Step 1 lesson with your teacher.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close new chat chapter selector"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {chapters.map((ch) => {
            const p = progress.find((item) => item.chapterId === ch.id);
            const isCurrent = ch.id === activeChapterId;
            return (
              <button
                key={ch.id}
                type="button"
                disabled={busy}
                onClick={() => void onSelectChapterToRestudy(ch)}
                className={`text-left p-3.5 rounded-xl border transition-colors flex flex-col justify-between gap-2 disabled:opacity-50 ${
                  isCurrent
                    ? 'border-teal-600 bg-teal-50/50 dark:bg-teal-950/25'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D131A] hover:border-teal-500'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                    <span>
                      {ch.subject} · Ch. {ch.chapterNumber} · pp. {ch.startPage}–{ch.endPage}
                    </span>
                    {isCurrent && (
                      <span className="font-sans font-semibold text-teal-700 dark:text-teal-300">
                        Current
                      </span>
                    )}
                  </div>
                  <div className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1">
                    {ch.title}
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                  <span>
                    {p?.status === 'completed'
                      ? 'Completed · Re-study from Step 1'
                      : p && p.currentStep > 1
                        ? `At Step ${p.currentStep}/10 (${p.completionPct}%)`
                        : 'Ready for Step 1'}
                  </span>
                  <BookOpenCheck className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface ArchiveChatsModalProps {
  isOpen: boolean;
  archives: ArchivedChatRow[];
  loading: boolean;
  archiving: boolean;
  canArchiveCurrent: boolean;
  currentChapterLabel: string;
  errorMsg: string;
  onClose: () => void;
  onArchiveCurrent: () => Promise<void>;
  onRestoreArchive: (archive: ArchivedChatRow) => Promise<void>;
  onDeleteArchive: (archiveId: string) => Promise<void>;
}

export function ArchiveChatsModal({
  isOpen,
  archives,
  loading,
  archiving,
  canArchiveCurrent,
  currentChapterLabel,
  errorMsg,
  onClose,
  onArchiveCurrent,
  onRestoreArchive,
  onDeleteArchive,
}: ArchiveChatsModalProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="archive-modal-title"
    >
      <div className="w-full max-w-xl max-h-[84vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2
              id="archive-modal-title"
              className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100"
            >
              Archived Chats
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Save a snapshot of your current lesson chat or restore a past chapter discussion.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close archived chats"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
              {currentChapterLabel}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {canArchiveCurrent
                ? 'Archive moves active messages here so you can start clean.'
                : 'Send or start a lesson message first to archive this chat.'}
            </div>
          </div>
          <button
            type="button"
            disabled={!canArchiveCurrent || archiving}
            onClick={() => void onArchiveCurrent()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            <Archive className="w-3.5 h-3.5" />
            {archiving ? 'Archiving...' : 'Archive Current Chat'}
          </button>
        </div>

        {errorMsg && (
          <div className="mx-5 mt-3 px-3 py-2 text-xs rounded-lg bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900">
            {errorMsg}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {loading ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              Loading archived chats...
            </div>
          ) : archives.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              No archived chats yet. Archive any lesson conversation to save it for later revision.
            </div>
          ) : (
            archives.map((arch) => {
              const isExpanded = expandedId === arch.id;
              return (
                <div
                  key={arch.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D131A] p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        Ch. {arch.chapterNumber}: {arch.chapterTitle}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                        Step {arch.step}/10 · {arch.messageCount} messages ·{' '}
                        {arch.archivedAt ? new Date(arch.archivedAt).toLocaleDateString() : 'Saved'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void onRestoreArchive(arch)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 whitespace-nowrap"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Restore
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteArchive(arch.id)}
                        aria-label="Delete archived chat"
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600 hover:border-red-300"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {arch.preview && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                      {arch.preview}
                    </p>
                  )}
                  {arch.messages.length > 0 && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : arch.id)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline"
                      >
                        {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                        {isExpanded ? 'Hide saved messages' : `Preview ${arch.messages.length} saved turns`}
                      </button>
                      {isExpanded && (
                        <div className="mt-2 max-h-44 overflow-y-auto space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                          {arch.messages.map((m, idx) => (
                            <div
                              key={idx}
                              className="text-xs text-slate-700 dark:text-slate-200 leading-snug"
                            >
                              <span className="font-semibold">
                                {m.role === 'user' ? 'Student: ' : 'Teacher: '}
                              </span>
                              <span>{m.messageEn}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
