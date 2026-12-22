import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Captions,
  ChevronLeft,
  ChevronRight,
  Film,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { authFetch } from '../lib/appwrite.ts';
import { isMathSubject } from '../lib/subjects.ts';
import { pickPreferredBrowserVoice } from '../lib/voice-models.ts';
import type { TextbookChapter } from '../types.ts';

interface VideoLessonPlayerProps {
  chapter: TextbookChapter;
  compact?: boolean;
  voiceId?: string;
  reducedMotion?: boolean;
}

type SceneKind = 'intro' | 'overview' | 'definition' | 'formulas' | 'example' | 'recap';

interface VideoScene {
  id: string;
  kind: SceneKind;
  label: string;
  durationSec: number;
  title: string;
  subtitle?: string;
  subtitleMl?: string;
  bullets?: string[];
  formulas?: Array<{ label: string; expression: string; note?: string }>;
  example?: {
    title: string;
    pageRef: string;
    problem: string;
    steps: string[];
    answer: string;
  };
  caption: string;
  narration: string;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5] as const;

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function estimateDuration(text: string, minSec: number, maxSec: number): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(minSec, Math.min(maxSec, Math.round(words / 2.2) + 2));
}

function buildStoryboard(chapter: TextbookChapter): VideoScene[] {
  const isMath = isMathSubject(chapter.subject);
  const scenes: VideoScene[] = [];

  // 1. Intro Scene
  const introNarration = `Welcome to ${chapter.subject}, Chapter ${chapter.chapterNumber}: ${chapter.title}. Let's explore this chapter step by step using animated visuals.`;
  scenes.push({
    id: 'intro',
    kind: 'intro',
    label: 'Intro',
    durationSec: estimateDuration(introNarration, 6, 10),
    title: chapter.title,
    subtitle: `${chapter.subject} · Chapter ${chapter.chapterNumber} · Pages ${chapter.startPage}–${chapter.endPage}`,
    subtitleMl: chapter.malayalamSummary ? chapter.malayalamSummary.slice(0, 140) : undefined,
    caption: `${chapter.subject} Chapter ${chapter.chapterNumber}: ${chapter.title}`,
    narration: introNarration,
  });

  // 2. Overview / Big Idea Scene
  const overviewBullets = (chapter.learningObjectives ?? []).slice(0, 4);
  const overviewNarration = [
    chapter.summary,
    overviewBullets.length > 0 ? `Key goals: ${overviewBullets.slice(0, 2).join('. ')}.` : '',
  ]
    .filter(Boolean)
    .join(' ');
  scenes.push({
    id: 'overview',
    kind: 'overview',
    label: 'Big Idea',
    durationSec: estimateDuration(overviewNarration, 9, 16),
    title: 'The Big Idea',
    subtitle: chapter.summary,
    bullets: overviewBullets,
    caption: chapter.summary,
    narration: overviewNarration || `Let's understand the big idea of ${chapter.title}.`,
  });

  // 3. Key Definitions Scenes (up to 4)
  (chapter.keyDefinitions ?? []).slice(0, 4).forEach((def, idx) => {
    const narration = `${def.term}. ${def.definitionEn}`;
    scenes.push({
      id: `def-${idx}`,
      kind: 'definition',
      label: `Concept ${idx + 1}`,
      durationSec: estimateDuration(narration, 8, 14),
      title: def.term,
      subtitle: def.definitionEn,
      subtitleMl: def.definitionMl?.trim() || undefined,
      caption: `${def.term}: ${def.definitionEn}`,
      narration,
    });
  });

  // 4. Formulas / Key Facts Scene
  const formulaItems = (chapter.formulas ?? []).slice(0, 4);
  if (formulaItems.length > 0) {
    const labelName = isMath ? 'Key Formulas' : 'Key Facts';
    const narration = `${labelName} to remember. ${formulaItems
      .map((f) => `${f.label}: ${f.expression}`)
      .join('. ')}`;
    scenes.push({
      id: 'formulas',
      kind: 'formulas',
      label: isMath ? 'Formulas' : 'Key Facts',
      durationSec: estimateDuration(narration, 10, 18),
      title: isMath ? 'Key Formulas to Remember' : 'Important Facts & Rules',
      formulas: formulaItems,
      caption: formulaItems.map((f) => `${f.label}: ${f.expression}`).join(' · '),
      narration,
    });
  }

  // 5. Worked Examples (up to 3)
  (chapter.workedExamples ?? []).slice(0, 3).forEach((ex, idx) => {
    const narration = `${ex.title}. ${ex.problem}. ${ex.steps.slice(0, 4).join('. ')}. Final answer: ${ex.answer}.`;
    scenes.push({
      id: `ex-${idx}`,
      kind: 'example',
      label: `Example ${idx + 1}`,
      durationSec: Math.max(12, Math.min(22, 6 + ex.steps.length * 3)),
      title: ex.title,
      example: {
        title: ex.title,
        pageRef: ex.pageRef,
        problem: ex.problem,
        steps: ex.steps.slice(0, 5),
        answer: ex.answer,
      },
      caption: `${ex.problem} → Answer: ${ex.answer}`,
      narration,
    });
  });

  // 6. Recap Scene
  const defCount = chapter.keyDefinitions?.length ?? 0;
  const fmlCount = chapter.formulas?.length ?? 0;
  const exCount = chapter.workedExamples?.length ?? 0;
  const recapNarration = `Great job finishing the animated lesson for ${chapter.title}! Try the Flashcards or Practice Quiz next to make these ideas stick.`;
  scenes.push({
    id: 'recap',
    kind: 'recap',
    label: 'Recap',
    durationSec: 7,
    title: 'Lesson Recap Complete!',
    bullets: [
      `${defCount} key definition${defCount === 1 ? '' : 's'} explored`,
      `${fmlCount} ${isMath ? 'formula' : 'key fact'}${fmlCount === 1 ? '' : 's'} reviewed`,
      `${exCount} worked example${exCount === 1 ? '' : 's'} solved step by step`,
    ],
    caption: 'Awesome work! Review with Flashcards or test yourself in Practice mode.',
    narration: recapNarration,
  });

  return scenes;
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/);
  if (!text.trim()) return [];
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (lines.length >= maxLines - 1) {
        current = word;
        break;
      }
      current = word;
    }
  }
  if (current) {
    let last = current;
    if (ctx.measureText(last).width > maxWidth) {
      while (last.length > 3 && ctx.measureText(`${last}…`).width > maxWidth) {
        last = last.slice(0, -1);
      }
      last = `${last}…`;
    }
    lines.push(last);
  }
  return lines.slice(0, maxLines);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function renderSceneFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scene: VideoScene,
  progress: number,
  elapsedSec: number,
  chapter: TextbookChapter,
  reducedMotion: boolean,
): void {
  const isMath = isMathSubject(chapter.subject);
  const p = reducedMotion ? 1 : clamp01(progress);
  const time = reducedMotion ? 0 : elapsedSec;
  const padX = Math.round(width * 0.065);
  const innerW = width - padX * 2;
  const scale = Math.min(width / 960, height / 540);
  const f = (px: number) => Math.max(11, Math.round(px * scale));

  // Background chalkboard gradient
  const bg = ctx.createRadialGradient(
    width * 0.5,
    height * 0.38,
    width * 0.05,
    width * 0.5,
    height * 0.5,
    width * 0.72,
  );
  if (isMath) {
    bg.addColorStop(0, '#144540');
    bg.addColorStop(1, '#0A2524');
  } else if (chapter.subject.toLowerCase().includes('science')) {
    bg.addColorStop(0, '#153F52');
    bg.addColorStop(1, '#0B222E');
  } else {
    bg.addColorStop(0, '#2B3554');
    bg.addColorStop(1, '#12192B');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle grid / pattern
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
  ctx.lineWidth = 1;
  const step = Math.max(24, Math.round(42 * scale));
  for (let x = 0; x < width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y < height; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  ctx.restore();

  // Floating ambient subject symbols
  ctx.save();
  const motifs = isMath
    ? ['+', '−', '×', '÷', '=', '△', '○', '½']
    : chapter.subject.toLowerCase().includes('science')
      ? ['⚛', '✦', '◎', '◈', '○', '△']
      : ['അ', 'ക', 'മ', '✦', '○', '◈'];
  ctx.font = `600 ${f(30)}px "Bricolage Grotesque", sans-serif`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  motifs.forEach((sym, i) => {
    const baseX = ((i + 0.5) / motifs.length) * width;
    const baseY = i % 2 === 0 ? height * 0.19 : height * 0.8;
    const driftY = Math.sin(time * 0.7 + i * 1.4) * (10 * scale);
    const driftX = Math.cos(time * 0.5 + i * 0.9) * (6 * scale);
    ctx.fillText(sym, baseX + driftX, baseY + driftY);
  });
  ctx.restore();

  // Wooden chalk ledge bottom accent
  const ledgeH = Math.max(6, Math.round(10 * scale));
  const ledgeGrad = ctx.createLinearGradient(0, height - ledgeH, 0, height);
  ledgeGrad.addColorStop(0, '#9E7347');
  ledgeGrad.addColorStop(1, '#5D3E21');
  ctx.fillStyle = ledgeGrad;
  ctx.fillRect(0, height - ledgeH, width, ledgeH);

  // Small chalk sticks resting on ledge
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(padX + 16 * scale, height - ledgeH - 4 * scale, 26 * scale, 4 * scale);
  ctx.fillStyle = '#FCD34D';
  ctx.fillRect(padX + 50 * scale, height - ledgeH - 4 * scale, 18 * scale, 4 * scale);

  // Top frame header strip (chapter label + scene label)
  ctx.save();
  ctx.font = `600 ${f(14)}px "JetBrains Mono", monospace`;
  ctx.fillStyle = '#99F6E4';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(
    `${chapter.subject.toUpperCase()} · CH. ${chapter.chapterNumber}`,
    padX,
    Math.round(24 * scale),
  );
  ctx.fillStyle = '#FDE68A';
  ctx.textAlign = 'right';
  ctx.fillText(scene.label.toUpperCase(), width - padX, Math.round(24 * scale));
  ctx.restore();

  // Thin top rule
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  const headerRuleY = Math.round(48 * scale);
  ctx.beginPath();
  ctx.moveTo(padX, headerRuleY);
  ctx.lineTo(width - padX, headerRuleY);
  ctx.stroke();
  ctx.restore();

  // Scene-specific animation rendering
  if (scene.kind === 'intro') {
    const badgeAlpha = easeOutCubic(p / 0.25);
    const titleT = easeOutCubic((p - 0.1) / 0.35);
    const lineT = easeOutCubic((p - 0.32) / 0.3);
    const subT = easeOutCubic((p - 0.42) / 0.3);

    // Chapter badge box
    ctx.save();
    ctx.globalAlpha = badgeAlpha;
    const badgeText = `CHAPTER ${chapter.chapterNumber}`;
    ctx.font = `700 ${f(16)}px "JetBrains Mono", monospace`;
    const bw = ctx.measureText(badgeText).width + 36 * scale;
    const bh = 34 * scale;
    drawRoundedRect(ctx, width / 2 - bw / 2, height * 0.26, bw, bh, 17 * scale);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
    ctx.fill();
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#FDE68A';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, width / 2, height * 0.26 + bh / 2);
    ctx.restore();

    // Animated chapter title
    ctx.save();
    ctx.globalAlpha = titleT;
    ctx.font = `700 ${f(48)}px "Bricolage Grotesque", sans-serif`;
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const titleLines = wrapLines(ctx, scene.title, innerW * 0.9, 2);
    const startY = height * 0.38 + (1 - titleT) * (18 * scale);
    titleLines.forEach((line, i) => {
      ctx.fillText(line, width / 2, startY + i * f(56));
    });
    ctx.restore();

    // Sweeping chalk underline
    ctx.save();
    const uw = Math.min(innerW * 0.65, 380 * scale) * lineT;
    const uy = startY + titleLines.length * f(56) + 8 * scale;
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = Math.max(2, 4 * scale);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(width / 2 - uw / 2, uy);
    ctx.lineTo(width / 2 + uw / 2, uy);
    ctx.stroke();
    ctx.restore();

    // Subtitle & Malayalam line
    ctx.save();
    ctx.globalAlpha = subT;
    ctx.font = `500 ${f(20)}px "DM Sans", sans-serif`;
    ctx.fillStyle = '#CCFBF1';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(scene.subtitle ?? '', width / 2, uy + 22 * scale);

    if (scene.subtitleMl) {
      ctx.font = `500 ${f(16)}px "Noto Sans Malayalam", "DM Sans", sans-serif`;
      ctx.fillStyle = 'rgba(253, 230, 138, 0.9)';
      const mlLines = wrapLines(ctx, scene.subtitleMl, innerW * 0.85, 2);
      mlLines.forEach((line, i) => {
        ctx.fillText(line, width / 2, uy + 56 * scale + i * f(24));
      });
    }
    ctx.restore();
    return;
  }

  if (scene.kind === 'overview') {
    const titleT = easeOutCubic(p / 0.22);
    ctx.save();
    ctx.globalAlpha = titleT;
    ctx.font = `700 ${f(36)}px "Bricolage Grotesque", sans-serif`;
    ctx.fillStyle = '#FDE68A';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(scene.title, padX, height * 0.14);

    // Summary text
    ctx.font = `500 ${f(21)}px "DM Sans", sans-serif`;
    ctx.fillStyle = '#F1F5F9';
    const summaryLines = wrapLines(ctx, scene.subtitle ?? '', innerW, 3);
    summaryLines.forEach((line, i) => {
      ctx.fillText(line, padX, height * 0.25 + i * f(30));
    });
    ctx.restore();

    // Learning objectives animating in sequentially
    const bullets = scene.bullets ?? [];
    const listTop = height * 0.25 + summaryLines.length * f(30) + 28 * scale;
    const rowH = Math.min(54 * scale, (height * 0.88 - listTop) / Math.max(1, bullets.length));
    bullets.forEach((b, i) => {
      const start = 0.25 + i * 0.14;
      const bt = easeOutCubic((p - start) / 0.2);
      if (bt <= 0) return;
      const by = listTop + i * rowH + (1 - bt) * (12 * scale);

      ctx.save();
      ctx.globalAlpha = bt;
      drawRoundedRect(ctx, padX, by, innerW, rowH - 8 * scale, 10 * scale);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Animated check dot
      ctx.beginPath();
      ctx.arc(padX + 22 * scale, by + (rowH - 8 * scale) / 2, 10 * scale * easeOutBack((p - start) / 0.22), 0, Math.PI * 2);
      ctx.fillStyle = '#14B8A6';
      ctx.fill();
      ctx.font = `700 ${f(12)}px "DM Sans", sans-serif`;
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✓', padX + 22 * scale, by + (rowH - 8 * scale) / 2 + 0.5);

      ctx.font = `500 ${f(18)}px "DM Sans", sans-serif`;
      ctx.fillStyle = '#F8FAFC';
      ctx.textAlign = 'left';
      const [line] = wrapLines(ctx, b, innerW - 58 * scale, 1);
      ctx.fillText(line ?? b, padX + 44 * scale, by + (rowH - 8 * scale) / 2);
      ctx.restore();
    });
    return;
  }

  if (scene.kind === 'definition') {
    const cardT = easeOutCubic(p / 0.28);
    const bodyT = easeOutCubic((p - 0.22) / 0.32);
    const mlT = easeOutCubic((p - 0.45) / 0.3);
    const cardY = height * 0.19;
    const cardH = height * 0.64;

    ctx.save();
    ctx.globalAlpha = cardT;
    drawRoundedRect(ctx, padX, cardY, innerW, cardH, 18 * scale);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
    ctx.lineWidth = Math.max(1.5, 2 * scale);
    ctx.stroke();

    // Small tag
    ctx.font = `700 ${f(13)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = '#5EEAD4';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('KEY DEFINITION', width / 2, cardY + 26 * scale);

    // Term
    ctx.font = `700 ${f(42)}px "Bricolage Grotesque", sans-serif`;
    ctx.fillStyle = '#FFFFFF';
    const termLines = wrapLines(ctx, scene.title, innerW - 60 * scale, 2);
    const termY = cardY + 58 * scale;
    termLines.forEach((line, i) => {
      ctx.fillText(line, width / 2, termY + i * f(48));
    });

    // Sweeping underline
    const uw = Math.min(240 * scale, innerW * 0.45) * easeOutCubic((p - 0.15) / 0.28);
    const ruleY = termY + termLines.length * f(48) + 8 * scale;
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = Math.max(2, 3.5 * scale);
    ctx.beginPath();
    ctx.moveTo(width / 2 - uw / 2, ruleY);
    ctx.lineTo(width / 2 + uw / 2, ruleY);
    ctx.stroke();
    ctx.restore();

    // Definition text
    ctx.save();
    ctx.globalAlpha = bodyT;
    ctx.font = `500 ${f(23)}px "DM Sans", sans-serif`;
    ctx.fillStyle = '#E2E8F0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const defLines = wrapLines(ctx, scene.subtitle ?? '', innerW - 80 * scale, 4);
    const defY = ruleY + 24 * scale + (1 - bodyT) * (10 * scale);
    defLines.forEach((line, i) => {
      ctx.fillText(line, width / 2, defY + i * f(33));
    });
    ctx.restore();

    // Malayalam translation subtitle
    if (scene.subtitleMl) {
      ctx.save();
      ctx.globalAlpha = mlT;
      ctx.font = `500 ${f(18)}px "Noto Sans Malayalam", "DM Sans", sans-serif`;
      ctx.fillStyle = '#FDE68A';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const mlLines = wrapLines(ctx, scene.subtitleMl, innerW - 80 * scale, 2);
      const mlY = Math.min(cardY + cardH - 58 * scale, defY + defLines.length * f(33) + 18 * scale);
      mlLines.forEach((line, i) => {
        ctx.fillText(line, width / 2, mlY + i * f(26));
      });
      ctx.restore();
    }
    return;
  }

  if (scene.kind === 'formulas') {
    const items = scene.formulas ?? [];
    ctx.save();
    ctx.font = `700 ${f(34)}px "Bricolage Grotesque", sans-serif`;
    ctx.fillStyle = '#FDE68A';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(scene.title, padX, height * 0.14);
    ctx.restore();

    const cols = items.length > 2 ? 2 : 1;
    const rows = Math.ceil(items.length / cols);
    const gap = 18 * scale;
    const gridTop = height * 0.27;
    const gridH = height * 0.6;
    const boxW = (innerW - gap * (cols - 1)) / cols;
    const boxH = Math.min(130 * scale, (gridH - gap * (rows - 1)) / rows);

    items.forEach((item, i) => {
      const start = 0.08 + i * 0.18;
      const t = easeOutCubic((p - start) / 0.24);
      if (t <= 0) return;

      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = padX + col * (boxW + gap);
      const y = gridTop + row * (boxH + gap) + (1 - t) * (16 * scale);

      ctx.save();
      ctx.globalAlpha = t;
      drawRoundedRect(ctx, x, y, boxW, boxH, 14 * scale);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.6)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.font = `600 ${f(14)}px "DM Sans", sans-serif`;
      ctx.fillStyle = '#99F6E4';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(item.label, x + 18 * scale, y + 16 * scale);

      ctx.font = `700 ${f(cols === 1 ? 26 : 21)}px "JetBrains Mono", monospace`;
      ctx.fillStyle = '#FFFFFF';
      const exprLines = wrapLines(ctx, item.expression, boxW - 36 * scale, 2);
      exprLines.forEach((line, li) => {
        ctx.fillText(line, x + 18 * scale, y + 40 * scale + li * f(27));
      });

      if (item.note && boxH > 92 * scale) {
        ctx.font = `400 ${f(13)}px "DM Sans", sans-serif`;
        ctx.fillStyle = '#CBD5E1';
        const [noteLine] = wrapLines(ctx, item.note, boxW - 36 * scale, 1);
        ctx.fillText(noteLine ?? item.note, x + 18 * scale, y + boxH - 26 * scale);
      }
      ctx.restore();
    });
    return;
  }

  if (scene.kind === 'example' && scene.example) {
    const ex = scene.example;
    ctx.save();
    ctx.font = `700 ${f(28)}px "Bricolage Grotesque", sans-serif`;
    ctx.fillStyle = '#FDE68A';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`${ex.title}  (${ex.pageRef})`, padX, height * 0.13);

    // Problem card
    const probH = Math.round(66 * scale);
    const probY = height * 0.22;
    drawRoundedRect(ctx, padX, probY, innerW, probH, 12 * scale);
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = `600 ${f(19)}px "DM Sans", sans-serif`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    const probLines = wrapLines(ctx, ex.problem, innerW - 36 * scale, 2);
    if (probLines.length === 1) {
      ctx.fillText(probLines[0]!, padX + 18 * scale, probY + probH / 2);
    } else {
      ctx.fillText(probLines[0] ?? '', padX + 18 * scale, probY + probH * 0.34);
      ctx.fillText(probLines[1] ?? '', padX + 18 * scale, probY + probH * 0.7);
    }
    ctx.restore();

    // Animated step-by-step lines
    const steps = ex.steps;
    const stepsTop = probY + probH + 18 * scale;
    const answerBoxH = 54 * scale;
    const availH = height - ledgeH - 22 * scale - answerBoxH - 14 * scale - stepsTop;
    const stepH = Math.min(48 * scale, Math.max(30 * scale, availH / Math.max(1, steps.length)));
    const perStepSpan = 0.62 / Math.max(1, steps.length);

    steps.forEach((stepText, idx) => {
      const start = 0.1 + idx * perStepSpan;
      const t = easeOutCubic((p - start) / Math.max(0.12, perStepSpan * 0.9));
      if (t <= 0) return;

      const sy = stepsTop + idx * stepH + (1 - t) * (10 * scale);
      ctx.save();
      ctx.globalAlpha = t;

      // Number badge
      ctx.beginPath();
      ctx.arc(padX + 16 * scale, sy + stepH * 0.42, 13 * scale, 0, Math.PI * 2);
      ctx.fillStyle = '#0F766E';
      ctx.fill();
      ctx.font = `700 ${f(14)}px "JetBrains Mono", monospace`;
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(idx + 1), padX + 16 * scale, sy + stepH * 0.42 + 0.5);

      // Step text
      ctx.font = `500 ${f(19)}px "DM Sans", sans-serif`;
      ctx.fillStyle = '#F1F5F9';
      ctx.textAlign = 'left';
      const [sLine] = wrapLines(ctx, stepText, innerW - 52 * scale, 1);
      ctx.fillText(sLine ?? stepText, padX + 40 * scale, sy + stepH * 0.42);
      ctx.restore();
    });

    // Final answer pop-in
    const ansT = easeOutBack((p - 0.74) / 0.22);
    if (ansT > 0.01) {
      const ansY = height - ledgeH - 22 * scale - answerBoxH;
      ctx.save();
      ctx.globalAlpha = clamp01((p - 0.74) / 0.16);
      const cx = width / 2;
      const cy = ansY + answerBoxH / 2;
      ctx.translate(cx, cy);
      ctx.scale(0.92 + 0.08 * ansT, 0.92 + 0.08 * ansT);
      drawRoundedRect(ctx, -innerW / 2, -answerBoxH / 2, innerW, answerBoxH, 12 * scale);
      ctx.fillStyle = 'rgba(20, 184, 166, 0.26)';
      ctx.fill();
      ctx.strokeStyle = '#5EEAD4';
      ctx.lineWidth = Math.max(2, 2.5 * scale);
      ctx.stroke();

      ctx.font = `700 ${f(21)}px "JetBrains Mono", monospace`;
      ctx.fillStyle = '#CCFBF1';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const [ansLine] = wrapLines(ctx, `Answer: ${ex.answer}`, innerW - 40 * scale, 1);
      ctx.fillText(ansLine ?? `Answer: ${ex.answer}`, 0, 1);
      ctx.restore();
    }
    return;
  }

  // Recap Scene
  const ringT = easeOutCubic(p / 0.45);
  const cx = width / 2;
  const cy = height * 0.3;
  const radius = 46 * scale;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ringT);
  ctx.strokeStyle = '#5EEAD4';
  ctx.lineWidth = Math.max(4, 6 * scale);
  ctx.lineCap = 'round';
  ctx.stroke();

  if (p > 0.28) {
    const checkT = easeOutBack((p - 0.28) / 0.26);
    ctx.font = `700 ${Math.round(f(42) * checkT)}px "DM Sans", sans-serif`;
    ctx.fillStyle = '#FDE68A';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✓', cx, cy + 2);
  }
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = easeOutCubic((p - 0.16) / 0.3);
  ctx.font = `700 ${f(38)}px "Bricolage Grotesque", sans-serif`;
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(scene.title, width / 2, height * 0.44);
  ctx.restore();

  (scene.bullets ?? []).forEach((item, i) => {
    const bt = easeOutCubic((p - 0.3 - i * 0.14) / 0.22);
    if (bt <= 0) return;
    ctx.save();
    ctx.globalAlpha = bt;
    ctx.font = `500 ${f(20)}px "DM Sans", sans-serif`;
    ctx.fillStyle = '#CCFBF1';
    ctx.textAlign = 'center';
    ctx.fillText(`• ${item}`, width / 2, height * 0.57 + i * f(34));
    ctx.restore();
  });
}

export function VideoLessonPlayer({
  chapter,
  compact = false,
  voiceId,
  reducedMotion = false,
}: VideoLessonPlayerProps) {
  const scenes = useMemo(() => buildStoryboard(chapter), [chapter]);
  const totalDuration = useMemo(
    () => scenes.reduce((sum, s) => sum + s.durationSec, 0),
    [scenes],
  );
  const sceneStarts = useMemo(() => {
    const starts: number[] = [];
    let acc = 0;
    for (const s of scenes) {
      starts.push(acc);
      acc += s.durationSec;
    }
    return starts;
  }, [scenes]);

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const audioFinishedRef = useRef<boolean>(true);
  const isPlayingRef = useRef<boolean>(false);
  const speedRef = useRef<number>(1);
  const sceneIndexRef = useRef<number>(0);
  const sceneElapsedRef = useRef<number>(0);
  const totalElapsedRef = useRef<number>(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [sceneIndex, setSceneIndex] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [speed, setSpeed] = useState<number>(1);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [showCaptions, setShowCaptions] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);

  const resolvedVoiceId = useMemo(() => {
    if (voiceId) return voiceId;
    try {
      return window.localStorage.getItem('mathbuddy_voice_model_id_v3') ?? undefined;
    } catch {
      return undefined;
    }
  }, [voiceId]);

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    audioFinishedRef.current = true;
    setAudioLoading(false);
  }, []);

  const fetchSceneAudioUrl = useCallback(
    async (scene: VideoScene): Promise<string | 'browser' | null> => {
      const cacheKey = `${chapter.id}|${scene.id}|${resolvedVoiceId ?? 'default'}`;
      const existing = audioCacheRef.current.get(cacheKey);
      if (existing) return existing;

      try {
        const res = await authFetch('/api/tts/speak', {
          method: 'POST',
          body: JSON.stringify({
            text: scene.narration,
            language: 'en-IN',
            voiceId: resolvedVoiceId,
          }),
        });
        if (!res.ok) return 'browser';
        const data = (await res.json()) as {
          audioBase64?: string;
          mimeType?: string;
          fallback?: string;
        };
        if (data.fallback === 'browser' || !data.audioBase64) return 'browser';
        const mime = data.mimeType || 'audio/wav';
        const url = `data:${mime};base64,${data.audioBase64}`;
        audioCacheRef.current.set(cacheKey, url);
        return url;
      } catch {
        return 'browser';
      }
    },
    [chapter.id, resolvedVoiceId],
  );

  const playSceneNarration = useCallback(
    async (idx: number) => {
      stopAudio();
      if (!voiceEnabled) return;
      const scene = scenes[idx];
      if (!scene) return;

      audioFinishedRef.current = false;
      setAudioLoading(true);
      const urlOrFallback = await fetchSceneAudioUrl(scene);
      if (!isPlayingRef.current || sceneIndexRef.current !== idx) {
        setAudioLoading(false);
        return;
      }
      setAudioLoading(false);

      if (urlOrFallback && urlOrFallback !== 'browser') {
        const audio = new Audio(urlOrFallback);
        audio.playbackRate = speedRef.current;
        audio.onended = () => {
          audioFinishedRef.current = true;
        };
        audio.onerror = () => {
          audioFinishedRef.current = true;
        };
        audioRef.current = audio;
        audio.play().catch(() => {
          audioFinishedRef.current = true;
        });
      } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const utter = new SpeechSynthesisUtterance(scene.narration);
        utter.lang = 'en-IN';
        utter.rate = Math.min(1.5, Math.max(0.7, 0.96 * speedRef.current));
        const preferred = pickPreferredBrowserVoice(window.speechSynthesis.getVoices(), 'en-IN', 'female');
        if (preferred) utter.voice = preferred;
        utter.onend = () => {
          audioFinishedRef.current = true;
        };
        utter.onerror = () => {
          audioFinishedRef.current = true;
        };
        window.speechSynthesis.speak(utter);
      } else {
        audioFinishedRef.current = true;
      }

      // Pre-fetch next scene audio quietly for smooth transitions
      const nextScene = scenes[idx + 1];
      if (nextScene) {
        void fetchSceneAudioUrl(nextScene);
      }
    },
    [scenes, voiceEnabled, fetchSceneAudioUrl, stopAudio],
  );

  // Reset when chapter changes
  useEffect(() => {
    stopAudio();
    isPlayingRef.current = false;
    sceneIndexRef.current = 0;
    sceneElapsedRef.current = 0;
    totalElapsedRef.current = 0;
    setIsPlaying(false);
    setSceneIndex(0);
    setCurrentTime(0);
    audioCacheRef.current.clear();
  }, [chapter.id, stopAudio]);

  // Cleanup on unmount
  useEffect(() => () => stopAudio(), [stopAudio]);

  useEffect(() => {
    speedRef.current = speed;
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed]);

  useEffect(() => {
    if (!voiceEnabled) {
      stopAudio();
    } else if (isPlayingRef.current) {
      void playSceneNarration(sceneIndexRef.current);
    }
  }, [voiceEnabled, stopAudio, playSceneNarration]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const drawCurrentFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const activeScene = scenes[sceneIndexRef.current] ?? scenes[0];
    if (!activeScene) return;

    const prog = activeScene.durationSec > 0
      ? sceneElapsedRef.current / activeScene.durationSec
      : 1;
    renderSceneFrame(
      ctx,
      rect.width,
      rect.height,
      activeScene,
      prog,
      totalElapsedRef.current,
      chapter,
      reducedMotion,
    );
  }, [scenes, chapter, reducedMotion]);

  // Keep canvas crisp on resize
  useEffect(() => {
    drawCurrentFrame();
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => drawCurrentFrame());
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [drawCurrentFrame]);

  // Main 60fps animation loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let lastUiSync = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      if (isPlayingRef.current) {
        const scaledDt = dt * speedRef.current;
        totalElapsedRef.current += scaledDt;
        const activeScene = scenes[sceneIndexRef.current];
        if (activeScene) {
          sceneElapsedRef.current += scaledDt;
          const reachedEnd = sceneElapsedRef.current >= activeScene.durationSec;

          if (reachedEnd && audioFinishedRef.current) {
            if (sceneIndexRef.current < scenes.length - 1) {
              const nextIdx = sceneIndexRef.current + 1;
              sceneIndexRef.current = nextIdx;
              sceneElapsedRef.current = 0;
              setSceneIndex(nextIdx);
              if (voiceEnabled) {
                void playSceneNarration(nextIdx);
              }
            } else {
              // Finished entire video lesson
              sceneElapsedRef.current = activeScene.durationSec;
              isPlayingRef.current = false;
              setIsPlaying(false);
              stopAudio();
            }
          } else if (reachedEnd && !audioFinishedRef.current) {
            // Keep visual settled on end frame while teacher finishes speaking
            sceneElapsedRef.current = activeScene.durationSec;
          }
        }

        if (now - lastUiSync > 120) {
          const base = sceneStarts[sceneIndexRef.current] ?? 0;
          setCurrentTime(Math.min(totalDuration, base + sceneElapsedRef.current));
          lastUiSync = now;
        }
      }

      drawCurrentFrame();
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [scenes, sceneStarts, totalDuration, drawCurrentFrame, voiceEnabled, playSceneNarration, stopAudio]);

  const jumpToScene = useCallback(
    (idx: number, autoStart?: boolean) => {
      const clamped = Math.max(0, Math.min(scenes.length - 1, idx));
      sceneIndexRef.current = clamped;
      sceneElapsedRef.current = 0;
      setSceneIndex(clamped);
      setCurrentTime(sceneStarts[clamped] ?? 0);
      drawCurrentFrame();

      const shouldPlay = autoStart !== undefined ? autoStart : isPlayingRef.current;
      isPlayingRef.current = shouldPlay;
      setIsPlaying(shouldPlay);
      if (shouldPlay) {
        void playSceneNarration(clamped);
      } else {
        stopAudio();
      }
    },
    [scenes.length, sceneStarts, drawCurrentFrame, playSceneNarration, stopAudio],
  );

  const togglePlay = () => {
    if (isPlayingRef.current) {
      isPlayingRef.current = false;
      setIsPlaying(false);
      stopAudio();
      return;
    }

    const active = scenes[sceneIndexRef.current];
    if (
      active &&
      sceneIndexRef.current === scenes.length - 1 &&
      sceneElapsedRef.current >= active.durationSec - 0.1
    ) {
      jumpToScene(0, true);
      return;
    }

    isPlayingRef.current = true;
    setIsPlaying(true);
    void playSceneNarration(sceneIndexRef.current);
  };

  const handleScrub = (rawSec: number) => {
    const target = Math.max(0, Math.min(totalDuration, rawSec));
    let foundIdx = 0;
    for (let i = 0; i < scenes.length; i += 1) {
      const start = sceneStarts[i] ?? 0;
      const end = start + scenes[i]!.durationSec;
      if (target >= start && target <= end) {
        foundIdx = i;
        break;
      }
    }
    const offset = Math.max(0, target - (sceneStarts[foundIdx] ?? 0));
    const sceneChanged = foundIdx !== sceneIndexRef.current;
    sceneIndexRef.current = foundIdx;
    sceneElapsedRef.current = offset;
    setSceneIndex(foundIdx);
    setCurrentTime(target);
    drawCurrentFrame();

    if (sceneChanged && isPlayingRef.current) {
      void playSceneNarration(foundIdx);
    }
  };

  const toggleFullscreen = async () => {
    const el = wrapperRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen denial in restricted iframes
    }
  };

  const activeScene = scenes[sceneIndex] ?? scenes[0]!;
  const pct = totalDuration > 0 ? Math.min(100, (currentTime / totalDuration) * 100) : 0;

  return (
    <div
      ref={wrapperRef}
      className={`flex flex-col rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-[#0A2524] shadow-sm ${
        isFullscreen ? 'fixed inset-0 z-50 rounded-none border-0' : ''
      }`}
    >
      {/* Animated Canvas Viewport */}
      <div
        className={`relative w-full bg-[#0A2524] cursor-pointer select-none ${
          isFullscreen
            ? 'flex-1 min-h-0'
            : compact
              ? 'aspect-video max-h-[260px]'
              : 'aspect-video'
        }`}
        onClick={togglePlay}
      >
        <canvas ref={canvasRef} className="w-full h-full block" />

        {/* Subtle center play button overlay when paused */}
        {!isPlaying && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/15 transition-opacity">
            <span className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-teal-600/95 text-white shadow-lg ring-4 ring-white/25">
              <Play className="w-6 h-6 ml-0.5 fill-current" />
            </span>
          </div>
        )}

        {/* Loading voice indicator */}
        {audioLoading && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-md bg-black/60 text-[11px] font-medium text-teal-100">
            Preparing teacher voice…
          </div>
        )}

        {/* Captions overlay */}
        {showCaptions && activeScene && (
          <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex justify-center">
            <p className="max-w-[92%] text-center px-3 py-1.5 rounded-lg bg-black/65 text-white text-xs sm:text-sm leading-snug backdrop-blur-[2px]">
              {activeScene.caption}
            </p>
          </div>
        )}
      </div>

      {/* Player controls bar */}
      <div className="bg-[#0F172A] text-slate-100 px-3 py-2.5 space-y-2 shrink-0">
        {/* Timeline scrubber with scene markers */}
        <div className="relative flex items-center gap-2">
          <span className="text-[11px] font-mono-num text-slate-300 w-9 shrink-0">
            {formatTime(currentTime)}
          </span>
          <div className="relative flex-1 h-4 flex items-center">
            <div className="w-full h-1.5 rounded-full bg-slate-700 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-teal-400 to-amber-400 transition-[width] duration-75"
                style={{ width: `${pct}%` }}
              />
            </div>
            {/* Scene markers */}
            {sceneStarts.slice(1).map((start, i) => {
              const leftPct = totalDuration > 0 ? (start / totalDuration) * 100 : 0;
              return (
                <span
                  key={scenes[i + 1]?.id ?? i}
                  style={{ left: `${leftPct}%` }}
                  className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-white/60"
                />
              );
            })}
            <input
              type="range"
              aria-label="Seek animated lesson timeline"
              min={0}
              max={totalDuration}
              step={0.1}
              value={currentTime}
              onChange={(e) => handleScrub(Number(e.target.value))}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
          </div>
          <span className="text-[11px] font-mono-num text-slate-400 w-9 text-right shrink-0">
            {formatTime(totalDuration)}
          </span>
        </div>

        {/* Buttons row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={togglePlay}
              title={isPlaying ? 'Pause' : 'Play'}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-500 text-white transition-colors"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>
            <button
              type="button"
              onClick={() => jumpToScene(0, true)}
              title="Restart lesson"
              className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => jumpToScene(sceneIndex - 1)}
              disabled={sceneIndex === 0}
              title="Previous scene"
              className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-35 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => jumpToScene(sceneIndex + 1)}
              disabled={sceneIndex >= scenes.length - 1}
              title="Next scene"
              className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-35 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="hidden sm:inline-flex items-center gap-1 ml-1.5 text-[11px] text-slate-300 truncate max-w-[150px]">
              <Film className="w-3 h-3 text-amber-400 shrink-0" />
              {sceneIndex + 1}/{scenes.length}: {activeScene.label}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <select
              aria-label="Playback speed"
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              className="px-1.5 py-1 text-[11px] font-mono-num rounded-md bg-slate-800 border border-slate-700 text-slate-200 focus:outline-none focus:ring-1 focus:ring-teal-500"
            >
              {SPEED_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}x
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setVoiceEnabled((v) => !v)}
              title={voiceEnabled ? 'Mute narration' : 'Enable voice narration'}
              className={`p-1.5 rounded-lg transition-colors ${
                voiceEnabled
                  ? 'text-teal-300 bg-teal-950/60 hover:bg-teal-900/60'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setShowCaptions((v) => !v)}
              title={showCaptions ? 'Hide captions' : 'Show captions'}
              className={`p-1.5 rounded-lg transition-colors ${
                showCaptions
                  ? 'text-amber-300 bg-amber-950/50 hover:bg-amber-900/50'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Captions className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Scene strip selector */}
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          {scenes.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => jumpToScene(idx)}
              className={`px-2 py-0.5 text-[10px] font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                idx === sceneIndex
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : idx < sceneIndex
                    ? 'bg-teal-900/70 text-teal-200 hover:bg-teal-800'
                    : 'bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-slate-200'
              }`}
            >
              {idx + 1}. {s.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
