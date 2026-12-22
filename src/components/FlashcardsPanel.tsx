import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Languages,
  Layers,
  RotateCcw,
  RotateCw,
  Shuffle,
} from 'lucide-react';
import { isMathSubject } from '../lib/subjects.ts';
import type { TextbookChapter } from '../types.ts';

export type FlashcardStatus = 'got_it' | 'need_practice';

type FlashcardFilter = 'all' | 'definition' | 'formula' | 'need_practice';

interface FlashcardItem {
  id: string;
  kind: 'definition' | 'formula';
  frontTitle: string;
  backMain: string;
  backSubMl?: string;
  backNote?: string;
}

interface FlashcardsPanelProps {
  chapter: TextbookChapter;
  compact?: boolean;
}

const STORAGE_PREFIX = 'mathbuddy_flashcards_v1_';

function loadStatuses(chapterId: string): Record<string, FlashcardStatus> {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${chapterId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const clean: Record<string, FlashcardStatus> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (v === 'got_it' || v === 'need_practice') {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function saveStatuses(chapterId: string, statuses: Record<string, FlashcardStatus>): void {
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${chapterId}`, JSON.stringify(statuses));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

export function FlashcardsPanel({ chapter, compact = false }: FlashcardsPanelProps) {
  const isMath = isMathSubject(chapter.subject);
  const formulaTabLabel = isMath ? 'Formulas' : 'Key Facts';

  const baseCards = useMemo<FlashcardItem[]>(() => {
    const defs: FlashcardItem[] = (chapter.keyDefinitions ?? []).map((def, idx) => ({
      id: `def:${idx}:${def.term}`,
      kind: 'definition',
      frontTitle: def.term,
      backMain: def.definitionEn,
      backSubMl: def.definitionMl?.trim() || undefined,
    }));
    const formulas: FlashcardItem[] = (chapter.formulas ?? []).map((f, idx) => ({
      id: `fml:${idx}:${f.label}`,
      kind: 'formula',
      frontTitle: f.label,
      backMain: f.expression,
      backNote: f.note?.trim() || undefined,
    }));
    return [...defs, ...formulas];
  }, [chapter.keyDefinitions, chapter.formulas]);

  const [statuses, setStatuses] = useState<Record<string, FlashcardStatus>>(() =>
    loadStatuses(chapter.id),
  );
  const [filter, setFilter] = useState<FlashcardFilter>('all');
  const [shuffledIds, setShuffledIds] = useState<string[] | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [showMalayalam, setShowMalayalam] = useState(true);

  useEffect(() => {
    setStatuses(loadStatuses(chapter.id));
    setFilter('all');
    setShuffledIds(null);
    setCurrentIndex(0);
    setIsFlipped(false);
  }, [chapter.id]);

  const defCount = useMemo(
    () => baseCards.filter((c) => c.kind === 'definition').length,
    [baseCards],
  );
  const formulaCount = useMemo(
    () => baseCards.filter((c) => c.kind === 'formula').length,
    [baseCards],
  );
  const gotItCount = useMemo(
    () => baseCards.filter((c) => statuses[c.id] === 'got_it').length,
    [baseCards, statuses],
  );
  const needPracticeCount = useMemo(
    () => baseCards.filter((c) => statuses[c.id] === 'need_practice').length,
    [baseCards, statuses],
  );

  const deck = useMemo<FlashcardItem[]>(() => {
    const filtered = baseCards.filter((card) => {
      if (filter === 'definition') return card.kind === 'definition';
      if (filter === 'formula') return card.kind === 'formula';
      if (filter === 'need_practice') return statuses[card.id] === 'need_practice';
      return true;
    });
    if (!shuffledIds) return filtered;
    const orderMap = new Map(shuffledIds.map((id, idx) => [id, idx]));
    return [...filtered].sort(
      (a, b) => (orderMap.get(a.id) ?? 9999) - (orderMap.get(b.id) ?? 9999),
    );
  }, [baseCards, filter, statuses, shuffledIds]);

  const safeIndex = deck.length === 0 ? 0 : Math.min(currentIndex, deck.length - 1);
  const activeCard = deck[safeIndex] ?? null;

  useEffect(() => {
    if (currentIndex !== safeIndex) {
      setCurrentIndex(safeIndex);
      setIsFlipped(false);
    }
  }, [currentIndex, safeIndex]);

  useEffect(() => {
    if (filter === 'need_practice' && needPracticeCount === 0) {
      setFilter('all');
      setCurrentIndex(0);
      setIsFlipped(false);
    }
  }, [filter, needPracticeCount]);

  const goPrev = useCallback(() => {
    if (deck.length <= 1) return;
    setCurrentIndex((prev) => (prev - 1 + deck.length) % deck.length);
    setIsFlipped(false);
  }, [deck.length]);

  const goNext = useCallback(() => {
    if (deck.length <= 1) return;
    setCurrentIndex((prev) => (prev + 1) % deck.length);
    setIsFlipped(false);
  }, [deck.length]);

  const handleMark = useCallback(
    (status: FlashcardStatus) => {
      if (!activeCard) return;
      const next = { ...statuses, [activeCard.id]: status };
      setStatuses(next);
      saveStatuses(chapter.id, next);

      // Advance smoothly to the next card when reviewing a deck with multiple cards
      if (deck.length > 1 && !(filter === 'need_practice' && status === 'got_it')) {
        setCurrentIndex((prev) => (prev + 1) % deck.length);
      }
      setIsFlipped(false);
    },
    [activeCard, statuses, chapter.id, deck.length, filter],
  );

  const handleShuffle = () => {
    if (baseCards.length <= 1) return;
    setShuffledIds(shuffleArray(baseCards.map((c) => c.id)));
    setCurrentIndex(0);
    setIsFlipped(false);
  };

  const handleResetDeck = () => {
    setStatuses({});
    saveStatuses(chapter.id, {});
    setShuffledIds(null);
    setFilter('all');
    setCurrentIndex(0);
    setIsFlipped(false);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!activeCard) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeCard, goPrev, goNext]);

  if (baseCards.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 p-6 text-center space-y-2">
        <Layers className="w-6 h-6 text-slate-400 mx-auto" />
        <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
          No flashcards yet for this chapter
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Add key definitions or {isMath ? 'formulas' : 'key facts'} to Chapter {chapter.chapterNumber} to study them here.
        </p>
      </div>
    );
  }

  const masteredPct = Math.round((gotItCount / baseCards.length) * 100);
  const practicePct = Math.round((needPracticeCount / baseCards.length) * 100);
  const activeStatus = activeCard ? statuses[activeCard.id] : undefined;
  const hasAnyMalayalam = baseCards.some((c) => Boolean(c.backSubMl));

  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-3.5'}>
      {/* Filter row & quick actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setCurrentIndex(0);
              setIsFlipped(false);
            }}
            className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
              filter === 'all'
                ? 'bg-teal-700 text-white border-teal-700'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            All ({baseCards.length})
          </button>
          {defCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setFilter('definition');
                setCurrentIndex(0);
                setIsFlipped(false);
              }}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                filter === 'definition'
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Definitions ({defCount})
            </button>
          )}
          {formulaCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setFilter('formula');
                setCurrentIndex(0);
                setIsFlipped(false);
              }}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                filter === 'formula'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {formulaTabLabel} ({formulaCount})
            </button>
          )}
          {needPracticeCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setFilter('need_practice');
                setCurrentIndex(0);
                setIsFlipped(false);
              }}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                filter === 'need_practice'
                  ? 'bg-amber-700 text-white border-amber-700'
                  : 'border-amber-300 dark:border-amber-700/70 text-amber-800 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/40'
              }`}
            >
              Need Practice ({needPracticeCount})
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {hasAnyMalayalam && (
            <button
              type="button"
              onClick={() => setShowMalayalam((v) => !v)}
              title="Toggle Malayalam translation on card backs"
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                showMalayalam
                  ? 'border-teal-300 dark:border-teal-700/70 bg-teal-50/70 dark:bg-teal-950/30 text-teal-800 dark:text-teal-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Languages className="w-3 h-3" />
              ML
            </button>
          )}
          <button
            type="button"
            onClick={handleShuffle}
            disabled={baseCards.length <= 1}
            title="Shuffle deck"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
          >
            <Shuffle className="w-3 h-3" />
            {!compact && <span>Shuffle</span>}
          </button>
          <button
            type="button"
            onClick={handleResetDeck}
            title="Reset progress and order"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <RotateCcw className="w-3 h-3" />
            {!compact && <span>Reset</span>}
          </button>
        </div>
      </div>

      {/* Mastery progress bar */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span className="font-mono-num">
            Card {deck.length === 0 ? 0 : safeIndex + 1} of {deck.length}
            {shuffledIds ? ' · Shuffled' : ''}
          </span>
          <span className="flex items-center gap-2 font-mono-num">
            <span className="text-teal-700 dark:text-teal-400 font-medium">
              {gotItCount} got it
            </span>
            <span>·</span>
            <span className="text-amber-700 dark:text-amber-400 font-medium">
              {needPracticeCount} practice
            </span>
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex">
          {masteredPct > 0 && (
            <div
              className="h-full bg-teal-600 transition-all duration-300"
              style={{ width: `${masteredPct}%` }}
            />
          )}
          {practicePct > 0 && (
            <div
              className="h-full bg-amber-500 transition-all duration-300"
              style={{ width: `${practicePct}%` }}
            />
          )}
        </div>
      </div>

      {/* Active flip card */}
      {activeCard && (
        <button
          type="button"
          onClick={() => setIsFlipped((prev) => !prev)}
          aria-pressed={isFlipped}
          className={`w-full text-left rounded-xl border transition-all duration-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-500/60 flex flex-col justify-between ${
            compact ? 'min-h-[155px] p-4' : 'min-h-[195px] p-5'
          } ${
            isFlipped
              ? activeCard.kind === 'formula'
                ? 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-300 dark:border-amber-700/70'
                : 'bg-teal-50/70 dark:bg-teal-950/25 border-teal-300 dark:border-teal-700/70'
              : 'bg-slate-50 dark:bg-[#0D131A] border-slate-200 dark:border-slate-700 hover:border-teal-400 dark:hover:border-teal-600'
          }`}
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span
              className={`text-[10px] font-semibold uppercase tracking-wider ${
                activeCard.kind === 'formula'
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-teal-700 dark:text-teal-400'
              }`}
            >
              {activeCard.kind === 'formula'
                ? isMath
                  ? 'Formula'
                  : 'Key Fact'
                : 'Definition'}{' '}
              · {isFlipped ? 'Answer' : 'Prompt'}
            </span>
            {activeStatus && (
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                  activeStatus === 'got_it'
                    ? 'bg-teal-100 text-teal-800 dark:bg-teal-900/50 dark:text-teal-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300'
                }`}
              >
                {activeStatus === 'got_it' ? 'Got It' : 'Need Practice'}
              </span>
            )}
          </div>

          <div className="py-3 w-full">
            {!isFlipped ? (
              <div className="text-center space-y-1.5">
                <p
                  className={`font-display font-semibold text-slate-900 dark:text-slate-50 leading-snug ${
                    compact ? 'text-lg' : 'text-2xl'
                  }`}
                >
                  {activeCard.frontTitle}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {activeCard.kind === 'formula'
                    ? isMath
                      ? 'Recall the formula before flipping.'
                      : 'Recall this key fact before flipping.'
                    : 'Say the meaning in your own words, then flip to check.'}
                </p>
              </div>
            ) : (
              <div className="space-y-2 text-center">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {activeCard.frontTitle}
                </p>
                <p
                  className={`leading-relaxed text-slate-900 dark:text-slate-50 ${
                    activeCard.kind === 'formula'
                      ? `font-mono-num font-semibold ${compact ? 'text-base' : 'text-xl'}`
                      : compact
                        ? 'text-sm font-medium'
                        : 'text-base font-medium'
                  }`}
                >
                  {activeCard.backMain}
                </p>
                {activeCard.backNote && (
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {activeCard.backNote}
                  </p>
                )}
                {showMalayalam && activeCard.backSubMl && (
                  <p className="text-xs font-malayalam text-teal-800 dark:text-teal-300 pt-1">
                    {activeCard.backSubMl}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 w-full">
            <RotateCw className="w-3 h-3" />
            <span>{isFlipped ? 'Click to see prompt' : 'Click to flip · ← / → for Prev / Next'}</span>
          </div>
        </button>
      )}

      {/* Navigation & self-assessment controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={goPrev}
            disabled={deck.length <= 1}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Prev
          </button>
          <button
            type="button"
            onClick={goNext}
            disabled={deck.length <= 1}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
          >
            Next
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleMark('need_practice')}
            className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
              activeStatus === 'need_practice'
                ? 'bg-amber-600 text-white border-amber-600'
                : 'border-amber-300 dark:border-amber-700/70 text-amber-800 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/40'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Need Practice
          </button>
          <button
            type="button"
            onClick={() => handleMark('got_it')}
            className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
              activeStatus === 'got_it'
                ? 'bg-teal-700 text-white border-teal-700'
                : 'border-teal-600/40 text-teal-800 dark:text-teal-300 bg-teal-50/70 dark:bg-teal-950/30 hover:bg-teal-100 dark:hover:bg-teal-900/40'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Got It!
          </button>
        </div>
      </div>

      {/* All mastered banner */}
      {gotItCount === baseCards.length && baseCards.length > 0 && (
        <div className="rounded-lg bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 px-3 py-2 flex items-center justify-between gap-2 text-xs text-teal-800 dark:text-teal-300">
          <span className="flex items-center gap-1.5 font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            Awesome! You marked all {baseCards.length} flashcards as Got It!
          </span>
          <button
            type="button"
            onClick={handleResetDeck}
            className="text-teal-700 dark:text-teal-400 font-semibold underline shrink-0"
          >
            Practice again
          </button>
        </div>
      )}
    </div>
  );
}
