import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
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
import { claimAudioChannel, registerAudioChannel } from '../lib/audio-bus.ts';
import { isMathSubject } from '../lib/subjects.ts';
import { pickPreferredBrowserVoice } from '../lib/voice-models.ts';
import type { TextbookChapter } from '../types.ts';
import {
  get3DThemeLabel,
  resolve3DTheme,
  VideoLesson3DStage,
} from './VideoLesson3DStage.tsx';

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
  sceneIdx: number;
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

function trimForSpeech(text: string, maxChars = 240): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  const sliced = clean.slice(0, maxChars);
  const lastPeriod = Math.max(sliced.lastIndexOf('.'), sliced.lastIndexOf('!'), sliced.lastIndexOf('?'));
  if (lastPeriod > 90) return sliced.slice(0, lastPeriod + 1);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 90 ? sliced.slice(0, lastSpace) : sliced).trim()}.`;
}

function estimateDuration(text: string, minSec: number, maxSec: number): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(minSec, Math.min(maxSec, Math.round(words / 2.2) + 3));
}

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
  return URL.createObjectURL(blob);
}

function buildStoryboard(chapter: TextbookChapter): VideoScene[] {
  const isMath = isMathSubject(chapter.subject);
  const scenes: VideoScene[] = [];
  let seq = 0;

  // 1. Intro Scene
  const introNarration = trimForSpeech(
    `Welcome to ${chapter.subject}, Chapter ${chapter.chapterNumber}: ${chapter.title}. Let's learn this step by step with fun 2D animations!`,
  );
  scenes.push({
    id: 'intro',
    kind: 'intro',
    sceneIdx: seq++,
    label: 'Intro',
    durationSec: estimateDuration(introNarration, 6, 9),
    title: chapter.title,
    subtitle: `${chapter.subject} · Chapter ${chapter.chapterNumber} · Pages ${chapter.startPage}–${chapter.endPage}`,
    subtitleMl: chapter.malayalamSummary ? chapter.malayalamSummary.slice(0, 140) : undefined,
    caption: `${chapter.subject} Chapter ${chapter.chapterNumber}: ${chapter.title}`,
    narration: introNarration,
  });

  // 2. Overview / Big Idea Scene
  const overviewBullets = (Array.isArray(chapter.learningObjectives) ? chapter.learningObjectives : [])
    .filter((x) => typeof x === 'string' && x.trim())
    .slice(0, 4);
  const overviewSummary = String(chapter.summary ?? '').trim() || `Core ideas in ${chapter.title}.`;
  const overviewNarration = trimForSpeech(
    overviewBullets.length > 0
      ? `Here is the big idea. ${overviewSummary} Today we will cover: ${overviewBullets[0]}.`
      : `Here is the big idea. ${overviewSummary}`,
  );
  scenes.push({
    id: 'overview',
    kind: 'overview',
    sceneIdx: seq++,
    label: 'Big Idea',
    durationSec: estimateDuration(overviewNarration, 8, 13),
    title: 'The Big Idea',
    subtitle: overviewSummary,
    bullets: overviewBullets,
    caption: overviewSummary.length > 140 ? `${overviewSummary.slice(0, 137)}…` : overviewSummary,
    narration: overviewNarration,
  });

  // 3. Key Definitions Scenes (up to 4)
  (Array.isArray(chapter.keyDefinitions) ? chapter.keyDefinitions : [])
    .filter((d) => d && String(d.term ?? '').trim() && String(d.definitionEn ?? '').trim())
    .slice(0, 4)
    .forEach((def, idx) => {
      const term = String(def.term).trim();
      const defEn = String(def.definitionEn).trim();
      const narration = trimForSpeech(`${term}. ${defEn}`);
      scenes.push({
        id: `def-${idx}`,
        kind: 'definition',
        sceneIdx: seq++,
        label: `Concept ${idx + 1}`,
        durationSec: estimateDuration(narration, 7, 12),
        title: term,
        subtitle: defEn,
        subtitleMl: String(def.definitionMl ?? '').trim() || undefined,
        caption: `${term}: ${defEn}`,
        narration,
      });
    });

  // 4. Formulas / Key Facts Scene
  const formulaItems = (Array.isArray(chapter.formulas) ? chapter.formulas : [])
    .filter((f) => f && String(f.label ?? '').trim() && String(f.expression ?? '').trim())
    .slice(0, 4);
  if (formulaItems.length > 0) {
    const labelName = isMath ? 'Key Formulas' : 'Key Facts';
    const narration = trimForSpeech(
      `${labelName} to remember. ${formulaItems.slice(0, 3).map((f) => `${f.label}: ${f.expression}`).join('. ')}`,
    );
    scenes.push({
      id: 'formulas',
      kind: 'formulas',
      sceneIdx: seq++,
      label: isMath ? 'Formulas' : 'Key Facts',
      durationSec: estimateDuration(narration, 8, 14),
      title: isMath ? 'Key Formulas to Remember' : 'Important Facts & Rules',
      formulas: formulaItems,
      caption: formulaItems.map((f) => `${f.label}: ${f.expression}`).join(' · '),
      narration,
    });
  }

  // 5. Worked Examples (up to 3)
  (Array.isArray(chapter.workedExamples) ? chapter.workedExamples : [])
    .filter((ex) => ex && String(ex.problem ?? '').trim())
    .slice(0, 3)
    .forEach((ex, idx) => {
      const steps = Array.isArray(ex.steps) ? ex.steps.filter(Boolean).slice(0, 5) : [];
      const narration = trimForSpeech(
        `${ex.title}. ${ex.problem}. ${steps.slice(0, 2).join('. ')}. Answer: ${ex.answer}.`,
      );
      scenes.push({
        id: `ex-${idx}`,
        kind: 'example',
        sceneIdx: seq++,
        label: `Example ${idx + 1}`,
        durationSec: Math.max(9, Math.min(16, 6 + steps.length * 2)),
        title: String(ex.title || `Example ${idx + 1}`),
        example: {
          title: String(ex.title || `Example ${idx + 1}`),
          pageRef: String(ex.pageRef || ''),
          problem: String(ex.problem),
          steps,
          answer: String(ex.answer || ''),
        },
        caption: `${ex.problem} → Answer: ${ex.answer}`,
        narration,
      });
    });

  // 6. Recap Scene
  const defCount = Array.isArray(chapter.keyDefinitions) ? chapter.keyDefinitions.length : 0;
  const fmlCount = Array.isArray(chapter.formulas) ? chapter.formulas.length : 0;
  const exCount = Array.isArray(chapter.workedExamples) ? chapter.workedExamples.length : 0;
  const recapNarration = `Awesome work finishing the animated lesson for ${chapter.title}! Try the Flashcards or Practice Quiz next.`;
  scenes.push({
    id: 'recap',
    kind: 'recap',
    sceneIdx: seq++,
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
  const safeText = String(text ?? '').trim();
  if (!safeText) return [];
  const words = safeText.split(/\s+/);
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
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** Friendly 2D animated Teacher Meera character with breathing, blinking, arm gesture & talking mouth */
function drawTeacherMeera2D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  bottomY: number,
  scale: number,
  time: number,
  isPlaying: boolean,
  mode: 'wave' | 'point',
): void {
  ctx.save();
  const bob = Math.sin(time * 2.4) * (2.5 * scale);
  ctx.translate(cx, bottomY + bob);

  const s = scale;

  // Shoulders / Teal kurta with gold trim
  ctx.fillStyle = '#0F766E';
  drawRoundedRect(ctx, -28 * s, -54 * s, 56 * s, 56 * s, 20 * s);
  ctx.fill();
  ctx.strokeStyle = '#5EEAD4';
  ctx.lineWidth = Math.max(1, 1.8 * s);
  ctx.stroke();

  // Golden saree / dupatta sash
  ctx.strokeStyle = '#FBBF24';
  ctx.lineWidth = Math.max(2, 6 * s);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-18 * s, -52 * s);
  ctx.lineTo(18 * s, -6 * s);
  ctx.stroke();

  // Gesturing arm (waving or pointing toward board)
  ctx.save();
  ctx.translate(mode === 'wave' ? -24 * s : 24 * s, -40 * s);
  const armAngle =
    mode === 'wave'
      ? -0.75 + Math.sin(time * 6.2) * 0.28
      : -0.35 + Math.sin(time * 3.0) * 0.1;
  ctx.rotate(armAngle);
  ctx.strokeStyle = '#F1C29B';
  ctx.lineWidth = Math.max(3, 8 * s);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(mode === 'wave' ? -18 * s : 20 * s, -22 * s);
  ctx.stroke();
  // Pointer stick when pointing
  if (mode === 'point') {
    ctx.strokeStyle = '#FDE68A';
    ctx.lineWidth = Math.max(1.5, 2.8 * s);
    ctx.beginPath();
    ctx.moveTo(20 * s, -22 * s);
    ctx.lineTo(44 * s, -46 * s);
    ctx.stroke();
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(45 * s, -47 * s, 3 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Hair back
  ctx.fillStyle = '#1E1B18';
  ctx.beginPath();
  ctx.ellipse(0, -80 * s, 26 * s, 28 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Neck
  ctx.fillStyle = '#E5B086';
  ctx.fillRect(-6 * s, -62 * s, 12 * s, 12 * s);

  // Face
  ctx.fillStyle = '#F1C29B';
  ctx.beginPath();
  ctx.ellipse(0, -80 * s, 20 * s, 22 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hair front bangs + tiny flower clip
  ctx.fillStyle = '#1E1B18';
  ctx.beginPath();
  ctx.arc(0, -86 * s, 21 * s, Math.PI * 1.02, Math.PI * 1.98);
  ctx.fill();
  ctx.fillStyle = '#FDE68A';
  ctx.beginPath();
  ctx.arc(17 * s, -88 * s, 4 * s, 0, Math.PI * 2);
  ctx.fill();

  // Bindi
  ctx.fillStyle = '#E11D48';
  ctx.beginPath();
  ctx.arc(0, -86 * s, 2 * s, 0, Math.PI * 2);
  ctx.fill();

  // Blinking eyes
  const isBlink = time % 4.1 > 3.92;
  ctx.fillStyle = '#1E293B';
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = Math.max(1, 2 * s);
  if (isBlink) {
    ctx.beginPath();
    ctx.moveTo(-10 * s, -80 * s);
    ctx.lineTo(-4 * s, -80 * s);
    ctx.moveTo(4 * s, -80 * s);
    ctx.lineTo(10 * s, -80 * s);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(-7 * s, -80 * s, 2.6 * s, 0, Math.PI * 2);
    ctx.arc(7 * s, -80 * s, 2.6 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cheeks
  ctx.fillStyle = 'rgba(244, 114, 182, 0.25)';
  ctx.beginPath();
  ctx.arc(-11 * s, -73 * s, 3.6 * s, 0, Math.PI * 2);
  ctx.arc(11 * s, -73 * s, 3.6 * s, 0, Math.PI * 2);
  ctx.fill();

  // Smile / talking lip-sync mouth
  const talkOpen = isPlaying ? Math.abs(Math.sin(time * 9.5)) * 4.5 * s : 0;
  ctx.strokeStyle = '#9F1239';
  ctx.fillStyle = '#BE123C';
  ctx.lineWidth = Math.max(1.2, 2 * s);
  if (talkOpen > 1.2 * s) {
    ctx.beginPath();
    ctx.ellipse(0, -70 * s, 5.5 * s, talkOpen, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(0, -72 * s, 6 * s, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }

  ctx.restore();
}

/** Subject-aware 2D animated diagram drawn right inside the lesson canvas */
function drawSubjectDiagram2D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  time: number,
  p: number,
  subject: string,
  variant: number,
): void {
  const isMath = isMathSubject(subject);
  const isScience = subject.toLowerCase().includes('science');
  ctx.save();
  ctx.translate(cx, cy);

  if (isMath) {
    if (variant % 3 === 0) {
      // Animated Fraction Pie Chart filling slices smoothly
      const slices = 6;
      const filled = Math.max(1, Math.min(slices, Math.floor((p * 1.15) * slices) + 1));
      ctx.rotate(Math.sin(time * 0.6) * 0.06);
      for (let i = 0; i < slices; i += 1) {
        const a0 = -Math.PI / 2 + (i * Math.PI * 2) / slices;
        const a1 = a0 + (Math.PI * 2) / slices;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, radius, a0, a1);
        ctx.closePath();
        ctx.fillStyle = i < filled ? (i % 2 === 0 ? '#14B8A6' : '#F59E0B') : 'rgba(255,255,255,0.1)';
        ctx.fill();
        ctx.strokeStyle = '#0A2524';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${Math.max(11, Math.round(radius * 0.34))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${filled}/${slices}`, 0, radius + Math.max(14, radius * 0.34));
    } else if (variant % 3 === 1) {
      // Animated Place Value / Bar Chart rising blocks
      const vals = [0.32, 0.55, 0.85, 0.62];
      const colors = ['#5EEAD4', '#38BDF8', '#FBBF24', '#FB923C'];
      const bw = radius * 0.38;
      const gap = radius * 0.14;
      const totalW = vals.length * bw + (vals.length - 1) * gap;
      const baseLine = radius * 0.72;
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-totalW * 0.58, baseLine);
      ctx.lineTo(totalW * 0.58, baseLine);
      ctx.stroke();

      vals.forEach((v, i) => {
        const wave = 0.88 + Math.sin(time * 2.2 + i * 0.9) * 0.12;
        const bh = radius * 1.35 * v * easeOutCubic(p * 1.4 - i * 0.12) * wave;
        const bx = -totalW / 2 + i * (bw + gap);
        drawRoundedRect(ctx, bx, baseLine - bh, bw, Math.max(2, bh), 4);
        ctx.fillStyle = colors[i]!;
        ctx.fill();
      });
    } else {
      // Animated Number Line with Bouncing Hop Dot
      const lineW = radius * 2.1;
      ctx.strokeStyle = '#99F6E4';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-lineW / 2, radius * 0.35);
      ctx.lineTo(lineW / 2, radius * 0.35);
      ctx.stroke();

      const hops = 4;
      const segW = lineW / hops;
      for (let i = 0; i <= hops; i += 1) {
        const tx = -lineW / 2 + i * segW;
        ctx.beginPath();
        ctx.moveTo(tx, radius * 0.2);
        ctx.lineTo(tx, radius * 0.5);
        ctx.stroke();
      }
      // Animated hop arcs
      const progressHops = (time * 0.85) % hops;
      ctx.strokeStyle = '#FBBF24';
      ctx.lineWidth = 2.5;
      for (let h = 0; h < Math.floor(progressHops); h += 1) {
        const hx = -lineW / 2 + (h + 0.5) * segW;
        ctx.beginPath();
        ctx.arc(hx, radius * 0.35, segW * 0.5, Math.PI, 0, false);
        ctx.stroke();
      }
      // Bouncing dot
      const hopIdx = Math.floor(progressHops);
      const frac = progressHops - hopIdx;
      const dotX = -lineW / 2 + (hopIdx + frac) * segW;
      const dotY = radius * 0.35 - Math.sin(frac * Math.PI) * segW * 0.55;
      ctx.fillStyle = '#FDE68A';
      ctx.beginPath();
      ctx.arc(dotX, dotY, Math.max(4, radius * 0.14), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (isScience) {
    if (variant % 2 === 0) {
      // Orbiting 2D Atom Animation
      ctx.fillStyle = '#FBBF24';
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.22 * (0.94 + Math.sin(time * 4) * 0.08), 0, Math.PI * 2);
      ctx.fill();

      [0, Math.PI / 3, (2 * Math.PI) / 3].forEach((angle, i) => {
        ctx.save();
        ctx.rotate(angle);
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.72)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(0, 0, radius, radius * 0.36, 0, 0, Math.PI * 2);
        ctx.stroke();

        const eAng = time * (2.2 + i * 0.4) + i * 2.1;
        const ex = Math.cos(eAng) * radius;
        const ey = Math.sin(eAng) * radius * 0.36;
        ctx.fillStyle = i === 1 ? '#FDE68A' : '#5EEAD4';
        ctx.beginPath();
        ctx.arc(ex, ey, Math.max(3.5, radius * 0.11), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    } else {
      // Animated Sun + Sprouting Plant
      const grow = easeOutCubic(Math.min(1, p * 1.4));
      const sway = Math.sin(time * 2.1) * 0.08;
      // Sun top-right
      ctx.save();
      ctx.translate(radius * 0.58, -radius * 0.55);
      ctx.rotate(time * 0.6);
      ctx.fillStyle = '#FBBF24';
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FDE68A';
      ctx.lineWidth = 2;
      for (let r = 0; r < 8; r += 1) {
        const ra = (r * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ra) * radius * 0.27, Math.sin(ra) * radius * 0.27);
        ctx.lineTo(Math.cos(ra) * radius * 0.38, Math.sin(ra) * radius * 0.38);
        ctx.stroke();
      }
      ctx.restore();

      // Soil mound
      ctx.fillStyle = '#92400E';
      ctx.beginPath();
      ctx.ellipse(0, radius * 0.72, radius * 0.78, radius * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();

      // Stem + leaves
      ctx.save();
      ctx.translate(0, radius * 0.68);
      ctx.rotate(sway);
      const stemH = radius * 1.05 * grow;
      ctx.strokeStyle = '#4ADE80';
      ctx.lineWidth = Math.max(3, radius * 0.1);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -stemH);
      ctx.stroke();

      if (grow > 0.35) {
        ctx.fillStyle = '#22C55E';
        ctx.beginPath();
        ctx.ellipse(-radius * 0.28, -stemH * 0.58, radius * 0.28 * grow, radius * 0.14 * grow, -0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(radius * 0.28, -stemH * 0.78, radius * 0.26 * grow, radius * 0.13 * grow, 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  } else {
    // Animated Open Book + Orbiting Malayalam / Story Sparkles
    const flap = Math.sin(time * 2.2) * 0.14;
    ctx.fillStyle = 'rgba(253, 230, 138, 0.16)';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.95, 0, Math.PI * 2);
    ctx.fill();

    // Left page
    ctx.fillStyle = '#F8FAFC';
    drawRoundedRect(ctx, -radius * 0.78, -radius * 0.38, radius * 0.76, radius * 0.85, 6);
    ctx.fill();
    // Right page
    ctx.fillStyle = '#E2E8F0';
    drawRoundedRect(ctx, radius * 0.02, -radius * 0.38, radius * 0.76, radius * 0.85, 6);
    ctx.fill();
    // Turning page flap
    ctx.save();
    ctx.translate(0, -radius * 0.38);
    ctx.fillStyle = '#FEF3C7';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(radius * (0.28 + flap), -radius * 0.22, radius * (0.55 - Math.abs(flap)), 0);
    ctx.lineTo(radius * (0.55 - Math.abs(flap)), radius * 0.85);
    ctx.quadraticCurveTo(radius * (0.28 + flap), radius * 0.65, 0, radius * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Orbiting characters
    ['അ', 'ക', 'മ', '✦'].forEach((ch, i) => {
      const a = time * 1.1 + (i * Math.PI) / 2;
      ctx.fillStyle = '#FDE68A';
      ctx.font = `700 ${Math.max(12, Math.round(radius * 0.3))}px "Noto Sans Malayalam", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ch, Math.cos(a) * radius * 0.92, Math.sin(a) * radius * 0.78);
    });
  }

  ctx.restore();
}

/** 2D Celebration Confetti Burst */
function drawConfettiBurst2D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spread: number,
  t: number,
): void {
  if (t <= 0 || t >= 1) return;
  const colors = ['#FBBF24', '#5EEAD4', '#FB7185', '#38BDF8', '#A3E635'];
  ctx.save();
  ctx.globalAlpha = 1 - t * 0.85;
  for (let i = 0; i < 16; i += 1) {
    const angle = (i / 16) * Math.PI * 2;
    const dist = spread * easeOutCubic(t);
    const x = cx + Math.cos(angle) * dist;
    const y = cy + Math.sin(angle) * dist * 0.75 + t * t * spread * 0.35;
    ctx.fillStyle = colors[i % colors.length]!;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(t * 6 + i);
    ctx.fillRect(-3.5, -2.5, 7, 5);
    ctx.restore();
  }
  ctx.restore();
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
  isPlaying: boolean,
): void {
  const isMath = isMathSubject(chapter.subject);
  const p = reducedMotion ? 1 : clamp01(progress);
  const time = reducedMotion ? 0 : elapsedSec;
  const padX = Math.round(width * 0.06);
  const innerW = width - padX * 2;
  const scale = Math.min(width / 960, height / 540);
  const f = (px: number) => Math.max(10, Math.round(px * scale));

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

  // Subtle chalk grid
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
  ctx.font = `600 ${f(28)}px "Bricolage Grotesque", sans-serif`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  motifs.forEach((sym, i) => {
    const baseX = ((i + 0.5) / motifs.length) * width;
    const baseY = i % 2 === 0 ? height * 0.18 : height * 0.8;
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

  // Chalk sticks
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(padX + 16 * scale, height - ledgeH - 4 * scale, 26 * scale, 4 * scale);
  ctx.fillStyle = '#FCD34D';
  ctx.fillRect(padX + 50 * scale, height - ledgeH - 4 * scale, 18 * scale, 4 * scale);

  // Top frame header strip
  ctx.save();
  ctx.font = `600 ${f(14)}px "JetBrains Mono", monospace`;
  ctx.fillStyle = '#99F6E4';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(
    `${chapter.subject.toUpperCase()} · CH. ${chapter.chapterNumber}`,
    padX,
    Math.round(20 * scale),
  );
  ctx.fillStyle = '#FDE68A';
  ctx.textAlign = 'right';
  ctx.fillText(scene.label.toUpperCase(), width - padX, Math.round(20 * scale));
  ctx.restore();

  // Thin top rule
  const headerRuleY = Math.round(44 * scale);
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, headerRuleY);
  ctx.lineTo(width - padX, headerRuleY);
  ctx.stroke();
  ctx.restore();

  // SCENE 1: INTRO (Title + 2D Animated Teacher Meera + 2D Subject Diagram)
  if (scene.kind === 'intro') {
    const titleT = easeOutCubic((p - 0.08) / 0.35);
    const lineT = easeOutCubic((p - 0.25) / 0.28);
    const subT = easeOutCubic((p - 0.35) / 0.3);

    // 2D Teacher Meera waving on bottom-right
    drawTeacherMeera2D(
      ctx,
      width - padX - 72 * scale,
      height - ledgeH,
      scale * 1.18,
      time,
      isPlaying,
      'wave',
    );

    // 2D Animated Diagram on left-center top
    drawSubjectDiagram2D(
      ctx,
      padX + 68 * scale,
      height * 0.52,
      Math.max(26, 48 * scale),
      time,
      p,
      chapter.subject,
      0,
    );

    // Chapter badge box
    const contentCx = width * 0.5;
    const badgeText = `CHAPTER ${chapter.chapterNumber}`;
    ctx.save();
    ctx.globalAlpha = easeOutCubic(p / 0.22);
    ctx.font = `700 ${f(15)}px "JetBrains Mono", monospace`;
    const bw = ctx.measureText(badgeText).width + 32 * scale;
    const bh = 30 * scale;
    drawRoundedRect(ctx, contentCx - bw / 2, height * 0.2, bw, bh, 15 * scale);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.24)';
    ctx.fill();
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#FDE68A';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, contentCx, height * 0.2 + bh / 2);
    ctx.restore();

    // Title
    ctx.save();
    ctx.globalAlpha = titleT;
    ctx.font = `700 ${f(42)}px "Bricolage Grotesque", sans-serif`;
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const titleLines = wrapLines(ctx, scene.title, innerW * 0.62, 2);
    const startY = height * 0.34 + (1 - titleT) * (16 * scale);
    titleLines.forEach((line, i) => {
      ctx.fillText(line, contentCx, startY + i * f(50));
    });
    ctx.restore();

    // Sweeping underline
    const uw = Math.min(innerW * 0.45, 300 * scale) * lineT;
    const uy = startY + titleLines.length * f(50) + 8 * scale;
    ctx.save();
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = Math.max(2, 4 * scale);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(contentCx - uw / 2, uy);
    ctx.lineTo(contentCx + uw / 2, uy);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = subT;
    ctx.font = `500 ${f(18)}px "DM Sans", sans-serif`;
    ctx.fillStyle = '#CCFBF1';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(scene.subtitle ?? '', contentCx, uy + 20 * scale);
    ctx.restore();
    return;
  }

  // SCENE 2: BIG IDEA (Overview + Side 2D Diagram)
  if (scene.kind === 'overview') {
    const textW = innerW * 0.72;
    const titleT = easeOutCubic(p / 0.22);

    ctx.save();
    ctx.globalAlpha = titleT;
    ctx.font = `700 ${f(34)}px "Bricolage Grotesque", sans-serif`;
    ctx.fillStyle = '#FDE68A';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(scene.title, padX, height * 0.13);

    ctx.font = `500 ${f(19)}px "DM Sans", sans-serif`;
    ctx.fillStyle = '#F1F5F9';
    const summaryLines = wrapLines(ctx, scene.subtitle ?? '', textW, 3);
    summaryLines.forEach((line, i) => {
      ctx.fillText(line, padX, height * 0.24 + i * f(27));
    });
    ctx.restore();

    // Right-side 2D animated diagram + Teacher Meera mini guide
    drawSubjectDiagram2D(
      ctx,
      width - padX - innerW * 0.12,
      height * 0.4,
      Math.max(24, 46 * scale),
      time,
      p,
      chapter.subject,
      1,
    );
    drawTeacherMeera2D(
      ctx,
      width - padX - innerW * 0.12,
      height - ledgeH,
      scale * 0.85,
      time,
      isPlaying,
      'point',
    );

    const bullets = scene.bullets ?? [];
    const listTop = height * 0.24 + summaryLines.length * f(27) + 22 * scale;
    const rowH = Math.min(48 * scale, (height * 0.88 - listTop) / Math.max(1, bullets.length));
    bullets.forEach((b, i) => {
      const start = 0.18 + i * 0.14;
      const bt = easeOutCubic((p - start) / 0.2);
      if (bt <= 0) return;
      const by = listTop + i * rowH + (1 - bt) * (10 * scale);
      const rRadius = Math.max(1, 9 * scale * easeOutBack((p - start) / 0.22));

      ctx.save();
      ctx.globalAlpha = bt;
      drawRoundedRect(ctx, padX, by, textW, Math.max(18, rowH - 7 * scale), 9 * scale);
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(padX + 20 * scale, by + (rowH - 7 * scale) / 2, rRadius, 0, Math.PI * 2);
      ctx.fillStyle = '#14B8A6';
      ctx.fill();
      ctx.font = `700 ${f(11)}px "DM Sans", sans-serif`;
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✓', padX + 20 * scale, by + (rowH - 7 * scale) / 2 + 0.5);

      ctx.font = `500 ${f(16)}px "DM Sans", sans-serif`;
      ctx.fillStyle = '#F8FAFC';
      ctx.textAlign = 'left';
      const [line] = wrapLines(ctx, b, textW - 50 * scale, 1);
      ctx.fillText(line ?? b, padX + 38 * scale, by + (rowH - 7 * scale) / 2);
      ctx.restore();
    });
    return;
  }

  // SCENE 3: KEY DEFINITION (Card + Animated 2D Visual)
  if (scene.kind === 'definition') {
    const cardT = easeOutCubic(p / 0.25);
    const bodyT = easeOutCubic((p - 0.16) / 0.28);
    const mlT = easeOutCubic((p - 0.35) / 0.28);
    const cardW = innerW * 0.72;
    const cardY = height * 0.17;
    const cardH = height * 0.68;

    // Right side animated 2D visual matching subject
    drawSubjectDiagram2D(
      ctx,
      width - padX - innerW * 0.12,
      height * 0.51,
      Math.max(26, 52 * scale),
      time,
      p,
      chapter.subject,
      scene.sceneIdx,
    );

    ctx.save();
    ctx.globalAlpha = cardT;
    drawRoundedRect(ctx, padX, cardY, cardW, cardH, 16 * scale);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.6)';
    ctx.lineWidth = Math.max(1.5, 2 * scale);
    ctx.stroke();

    ctx.font = `700 ${f(12)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = '#5EEAD4';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('KEY DEFINITION', padX + 26 * scale, cardY + 22 * scale);

    ctx.font = `700 ${f(36)}px "Bricolage Grotesque", sans-serif`;
    ctx.fillStyle = '#FFFFFF';
    const termLines = wrapLines(ctx, scene.title, cardW - 52 * scale, 2);
    const termY = cardY + 48 * scale;
    termLines.forEach((line, i) => {
      ctx.fillText(line, padX + 26 * scale, termY + i * f(42));
    });

    const uw = Math.min(200 * scale, cardW * 0.5) * easeOutCubic((p - 0.1) / 0.25);
    const ruleY = termY + termLines.length * f(42) + 8 * scale;
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = Math.max(2, 3.5 * scale);
    ctx.beginPath();
    ctx.moveTo(padX + 26 * scale, ruleY);
    ctx.lineTo(padX + 26 * scale + uw, ruleY);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = bodyT;
    ctx.font = `500 ${f(21)}px "DM Sans", sans-serif`;
    ctx.fillStyle = '#E2E8F0';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const defLines = wrapLines(ctx, scene.subtitle ?? '', cardW - 52 * scale, 4);
    const defY = ruleY + 20 * scale + (1 - bodyT) * (10 * scale);
    defLines.forEach((line, i) => {
      ctx.fillText(line, padX + 26 * scale, defY + i * f(30));
    });
    ctx.restore();

    if (scene.subtitleMl) {
      ctx.save();
      ctx.globalAlpha = mlT;
      ctx.font = `500 ${f(16)}px "Noto Sans Malayalam", "DM Sans", sans-serif`;
      ctx.fillStyle = '#FDE68A';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      const mlLines = wrapLines(ctx, scene.subtitleMl, cardW - 52 * scale, 2);
      const mlY = Math.min(cardY + cardH - 50 * scale, defY + defLines.length * f(30) + 16 * scale);
      mlLines.forEach((line, i) => {
        ctx.fillText(line, padX + 26 * scale, mlY + i * f(23));
      });
      ctx.restore();
    }
    return;
  }

  // SCENE 4: FORMULAS / KEY FACTS
  if (scene.kind === 'formulas') {
    const items = scene.formulas ?? [];
    ctx.save();
    ctx.font = `700 ${f(32)}px "Bricolage Grotesque", sans-serif`;
    ctx.fillStyle = '#FDE68A';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(scene.title, padX, height * 0.13);
    ctx.restore();

    const cols = items.length > 2 ? 2 : 1;
    const rows = Math.ceil(items.length / cols);
    const gap = 16 * scale;
    const gridTop = height * 0.25;
    const gridH = height * 0.62;
    const boxW = (innerW - gap * (cols - 1)) / cols;
    const boxH = Math.min(126 * scale, (gridH - gap * (rows - 1)) / Math.max(1, rows));

    items.forEach((item, i) => {
      const start = 0.06 + i * 0.16;
      const t = easeOutCubic((p - start) / 0.22);
      if (t <= 0) return;

      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = padX + col * (boxW + gap);
      const y = gridTop + row * (boxH + gap) + (1 - t) * (14 * scale);

      ctx.save();
      ctx.globalAlpha = t;
      drawRoundedRect(ctx, x, y, boxW, boxH, 12 * scale);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Animated left glow accent bar
      const glowPulse = 0.5 + 0.5 * Math.sin(time * 3 + i);
      ctx.fillStyle = `rgba(94, 234, 212, ${0.45 + glowPulse * 0.45})`;
      drawRoundedRect(ctx, x + 6 * scale, y + 10 * scale, 4 * scale, boxH - 20 * scale, 2);
      ctx.fill();

      ctx.font = `600 ${f(13)}px "DM Sans", sans-serif`;
      ctx.fillStyle = '#99F6E4';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(item.label, x + 20 * scale, y + 14 * scale);

      ctx.font = `700 ${f(cols === 1 ? 24 : 19)}px "JetBrains Mono", monospace`;
      ctx.fillStyle = '#FFFFFF';
      const exprLines = wrapLines(ctx, item.expression, boxW - 36 * scale, 2);
      exprLines.forEach((line, li) => {
        ctx.fillText(line, x + 20 * scale, y + 36 * scale + li * f(24));
      });

      if (item.note && boxH > 88 * scale) {
        ctx.font = `400 ${f(12)}px "DM Sans", sans-serif`;
        ctx.fillStyle = '#CBD5E1';
        const [noteLine] = wrapLines(ctx, item.note, boxW - 36 * scale, 1);
        ctx.fillText(noteLine ?? item.note, x + 20 * scale, y + boxH - 22 * scale);
      }
      ctx.restore();
    });
    return;
  }

  // SCENE 5: WORKED EXAMPLE (Step-by-step animated whiteboard + Teacher Meera pointing + Confetti answer!)
  if (scene.kind === 'example' && scene.example) {
    const ex = scene.example;
    const boardW = innerW * 0.82;

    ctx.save();
    ctx.font = `700 ${f(26)}px "Bricolage Grotesque", sans-serif`;
    ctx.fillStyle = '#FDE68A';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(
      ex.pageRef ? `${ex.title}  (${ex.pageRef})` : ex.title,
      padX,
      height * 0.12,
    );

    // Problem card
    const probH = Math.round(62 * scale);
    const probY = height * 0.21;
    drawRoundedRect(ctx, padX, probY, boardW, probH, 11 * scale);
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = `600 ${f(18)}px "DM Sans", sans-serif`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    const probLines = wrapLines(ctx, ex.problem, boardW - 32 * scale, 2);
    if (probLines.length === 1) {
      ctx.fillText(probLines[0]!, padX + 16 * scale, probY + probH / 2);
    } else {
      ctx.fillText(probLines[0] ?? '', padX + 16 * scale, probY + probH * 0.34);
      ctx.fillText(probLines[1] ?? '', padX + 16 * scale, probY + probH * 0.7);
    }
    ctx.restore();

    // Animated Teacher Meera pointing on the right side
    drawTeacherMeera2D(
      ctx,
      width - padX - 46 * scale,
      height - ledgeH,
      scale * 0.9,
      time,
      isPlaying,
      'point',
    );

    const steps = ex.steps;
    const stepsTop = probY + probH + 16 * scale;
    const answerBoxH = 50 * scale;
    const availH = height - ledgeH - 20 * scale - answerBoxH - 12 * scale - stepsTop;
    const stepH = Math.min(46 * scale, Math.max(28 * scale, availH / Math.max(1, steps.length)));
    const perStepSpan = 0.62 / Math.max(1, steps.length);

    steps.forEach((stepText, idx) => {
      const start = 0.08 + idx * perStepSpan;
      const t = easeOutCubic((p - start) / Math.max(0.12, perStepSpan * 0.9));
      if (t <= 0) return;

      const sy = stepsTop + idx * stepH + (1 - t) * (10 * scale);
      ctx.save();
      ctx.globalAlpha = t;

      ctx.beginPath();
      ctx.arc(padX + 16 * scale, sy + stepH * 0.42, 12 * scale, 0, Math.PI * 2);
      ctx.fillStyle = '#0F766E';
      ctx.fill();
      ctx.font = `700 ${f(13)}px "JetBrains Mono", monospace`;
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(idx + 1), padX + 16 * scale, sy + stepH * 0.42 + 0.5);

      ctx.font = `500 ${f(18)}px "DM Sans", sans-serif`;
      ctx.fillStyle = '#F1F5F9';
      ctx.textAlign = 'left';
      const [sLine] = wrapLines(ctx, stepText, boardW - 50 * scale, 1);
      ctx.fillText(sLine ?? stepText, padX + 38 * scale, sy + stepH * 0.42);
      ctx.restore();
    });

    // Final answer pop-in + mini confetti burst
    const ansT = easeOutBack((p - 0.72) / 0.22);
    if (ansT > 0.01) {
      const ansY = height - ledgeH - 20 * scale - answerBoxH;
      const cx = padX + boardW / 2;
      const cy = ansY + answerBoxH / 2;
      ctx.save();
      ctx.globalAlpha = clamp01((p - 0.72) / 0.14);
      ctx.translate(cx, cy);
      ctx.scale(0.92 + 0.08 * ansT, 0.92 + 0.08 * ansT);
      drawRoundedRect(ctx, -boardW / 2, -answerBoxH / 2, boardW, answerBoxH, 12 * scale);
      ctx.fillStyle = 'rgba(20, 184, 166, 0.28)';
      ctx.fill();
      ctx.strokeStyle = '#5EEAD4';
      ctx.lineWidth = Math.max(2, 2.5 * scale);
      ctx.stroke();

      ctx.font = `700 ${f(20)}px "JetBrains Mono", monospace`;
      ctx.fillStyle = '#CCFBF1';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const [ansLine] = wrapLines(ctx, `Answer: ${ex.answer}`, boardW - 36 * scale, 1);
      ctx.fillText(ansLine ?? `Answer: ${ex.answer}`, 0, 1);
      ctx.restore();

      drawConfettiBurst2D(ctx, cx, cy, 90 * scale, clamp01((p - 0.74) / 0.24));
    }
    return;
  }

  // SCENE 6: RECAP (Celebration + Teacher Meera waving + Confetti)
  const ringT = easeOutCubic(p / 0.45);
  const cx = width / 2;
  const cy = height * 0.29;
  const radius = 44 * scale;

  drawConfettiBurst2D(ctx, cx, cy, 180 * scale, clamp01((p - 0.2) / 0.65));
  drawTeacherMeera2D(
    ctx,
    width - padX - 72 * scale,
    height - ledgeH,
    scale * 1.1,
    time,
    isPlaying,
    'wave',
  );
  drawSubjectDiagram2D(
    ctx,
    padX + 68 * scale,
    height * 0.56,
    Math.max(24, 42 * scale),
    time,
    p,
    chapter.subject,
    2,
  );

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ringT);
  ctx.strokeStyle = '#5EEAD4';
  ctx.lineWidth = Math.max(4, 6 * scale);
  ctx.lineCap = 'round';
  ctx.stroke();

  if (p > 0.26) {
    const checkT = easeOutBack((p - 0.26) / 0.26);
    ctx.font = `700 ${Math.round(f(40) * Math.max(0.1, checkT))}px "DM Sans", sans-serif`;
    ctx.fillStyle = '#FDE68A';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✓', cx, cy + 2);
  }
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = easeOutCubic((p - 0.14) / 0.28);
  ctx.font = `700 ${f(36)}px "Bricolage Grotesque", sans-serif`;
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(scene.title, width / 2, height * 0.43);
  ctx.restore();

  (scene.bullets ?? []).forEach((item, i) => {
    const bt = easeOutCubic((p - 0.28 - i * 0.14) / 0.22);
    if (bt <= 0) return;
    ctx.save();
    ctx.globalAlpha = bt;
    ctx.font = `500 ${f(19)}px "DM Sans", sans-serif`;
    ctx.fillStyle = '#CCFBF1';
    ctx.textAlign = 'center';
    ctx.fillText(`• ${item}`, width / 2, height * 0.56 + i * f(32));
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
  const ttsAbortRef = useRef<AbortController | null>(null);
  const narrationTokenRef = useRef<number>(0);
  const audioFinishedRef = useRef<boolean>(true);
  const audioDeadlineRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(false);
  const speedRef = useRef<number>(1);
  const voiceEnabledRef = useRef<boolean>(true);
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
  const [renderMode, setRenderMode] = useState<'2d' | '3d'>('2d');

  voiceEnabledRef.current = voiceEnabled;

  const resolvedVoiceId = useMemo(() => {
    if (voiceId) return voiceId;
    try {
      return window.localStorage.getItem('mathbuddy_voice_model_id_v3') ?? undefined;
    } catch {
      return undefined;
    }
  }, [voiceId]);

  const revokeCachedBlobUrls = useCallback(() => {
    for (const url of audioCacheRef.current.values()) {
      if (url.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // Ignore
        }
      }
    }
    audioCacheRef.current.clear();
  }, []);

  const stopAudio = useCallback(() => {
    narrationTokenRef.current += 1;
    if (ttsAbortRef.current) {
      try {
        ttsAbortRef.current.abort();
      } catch {
        // Ignore
      }
      ttsAbortRef.current = null;
    }
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.onended = null;
        audioRef.current.onerror = null;
        audioRef.current.src = '';
      } catch {
        // Ignore
      }
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    audioFinishedRef.current = true;
    audioDeadlineRef.current = 0;
    setAudioLoading(false);
  }, []);

  // Register on shared audio bus so Classroom / Flashcard audio immediately pauses Video Lesson
  useEffect(() => {
    const unregister = registerAudioChannel('video', () => {
      isPlayingRef.current = false;
      setIsPlaying(false);
      stopAudio();
    });
    return () => {
      unregister();
      stopAudio();
      revokeCachedBlobUrls();
    };
  }, [stopAudio, revokeCachedBlobUrls]);

  const fetchSceneAudioUrl = useCallback(
    async (scene: VideoScene, signal?: AbortSignal): Promise<string | 'browser'> => {
      const cacheKey = `${chapter.id}|${scene.id}|${resolvedVoiceId ?? 'default'}`;
      const existing = audioCacheRef.current.get(cacheKey);
      if (existing) return existing;

      try {
        const res = await authFetch('/api/tts/speak', {
          method: 'POST',
          signal,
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
        const blobUrl = base64ToBlobUrl(data.audioBase64, data.mimeType || 'audio/wav');
        audioCacheRef.current.set(cacheKey, blobUrl);
        return blobUrl;
      } catch {
        return 'browser';
      }
    },
    [chapter.id, resolvedVoiceId],
  );

  const playSceneNarration = useCallback(
    async (idx: number) => {
      // Stop any previous video audio AND claim exclusive app-wide audio channel
      stopAudio();
      claimAudioChannel('video');

      if (!voiceEnabledRef.current || !isPlayingRef.current) return;
      const scene = scenes[idx];
      if (!scene) return;

      const token = ++narrationTokenRef.current;
      const abortCtrl = new AbortController();
      ttsAbortRef.current = abortCtrl;

      audioFinishedRef.current = false;
      // Guaranteed safety watchdog so the video NEVER freezes on any scene
      audioDeadlineRef.current = performance.now() + (scene.durationSec + 5) * 1000;
      setAudioLoading(true);

      const urlOrFallback = await fetchSceneAudioUrl(scene, abortCtrl.signal);

      // Strict token guard: bail out if user paused, jumped scene, muted, or unmounted during fetch
      if (
        narrationTokenRef.current !== token ||
        !isPlayingRef.current ||
        !voiceEnabledRef.current ||
        sceneIndexRef.current !== idx
      ) {
        return;
      }
      setAudioLoading(false);

      if (urlOrFallback !== 'browser') {
        const audio = new Audio(urlOrFallback);
        audio.playbackRate = speedRef.current;
        audio.onloadedmetadata = () => {
          if (narrationTokenRef.current !== token) return;
          if (Number.isFinite(audio.duration) && audio.duration > 0) {
            audioDeadlineRef.current =
              performance.now() + ((audio.duration / speedRef.current) + 2) * 1000;
          }
        };
        audio.onended = () => {
          if (narrationTokenRef.current === token) {
            audioFinishedRef.current = true;
          }
        };
        audio.onerror = () => {
          if (narrationTokenRef.current === token) {
            audioFinishedRef.current = true;
          }
        };
        audioRef.current = audio;
        try {
          await audio.play();
        } catch {
          if (narrationTokenRef.current === token) {
            audioFinishedRef.current = true;
          }
        }
      } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(scene.narration);
          utter.lang = 'en-IN';
          utter.rate = Math.min(1.5, Math.max(0.7, 0.96 * speedRef.current));
          const preferred = pickPreferredBrowserVoice(
            window.speechSynthesis.getVoices(),
            'en-IN',
            'female',
          );
          if (preferred) utter.voice = preferred;
          utter.onend = () => {
            if (narrationTokenRef.current === token) {
              audioFinishedRef.current = true;
            }
          };
          utter.onerror = () => {
            if (narrationTokenRef.current === token) {
              audioFinishedRef.current = true;
            }
          };
          window.speechSynthesis.speak(utter);
        } catch {
          audioFinishedRef.current = true;
        }
      } else {
        audioFinishedRef.current = true;
      }

      // Silently pre-fetch next scene audio without touching playback state
      const nextScene = scenes[idx + 1];
      if (nextScene && narrationTokenRef.current === token) {
        void fetchSceneAudioUrl(nextScene);
      }
    },
    [scenes, fetchSceneAudioUrl, stopAudio],
  );

  // Reset cleanly when chapter changes
  useEffect(() => {
    stopAudio();
    revokeCachedBlobUrls();
    isPlayingRef.current = false;
    sceneIndexRef.current = 0;
    sceneElapsedRef.current = 0;
    totalElapsedRef.current = 0;
    setIsPlaying(false);
    setSceneIndex(0);
    setCurrentTime(0);
  }, [chapter.id, stopAudio, revokeCachedBlobUrls]);

  useEffect(() => {
    speedRef.current = speed;
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed]);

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
    try {
      renderSceneFrame(
        ctx,
        rect.width,
        rect.height,
        activeScene,
        prog,
        totalElapsedRef.current,
        chapter,
        reducedMotion,
        isPlayingRef.current,
      );
    } catch {
      // Never break the animation loop on unexpected scene content
    }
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

  // Main 60fps animation loop with guaranteed watchdog progression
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
          const pastWatchdog =
            audioDeadlineRef.current > 0 && now >= audioDeadlineRef.current;
          const readyToAdvance =
            !voiceEnabledRef.current || audioFinishedRef.current || pastWatchdog;

          if (reachedEnd && readyToAdvance) {
            if (sceneIndexRef.current < scenes.length - 1) {
              const nextIdx = sceneIndexRef.current + 1;
              sceneIndexRef.current = nextIdx;
              sceneElapsedRef.current = 0;
              setSceneIndex(nextIdx);
              if (voiceEnabledRef.current) {
                void playSceneNarration(nextIdx);
              }
            } else {
              // Finished entire video lesson cleanly
              sceneElapsedRef.current = activeScene.durationSec;
              isPlayingRef.current = false;
              setIsPlaying(false);
              stopAudio();
              setCurrentTime(totalDuration);
            }
          } else if (reachedEnd && !readyToAdvance) {
            // Hold visual on settled end frame briefly while teacher finishes speaking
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
  }, [scenes, sceneStarts, totalDuration, drawCurrentFrame, playSceneNarration, stopAudio]);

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
      if (shouldPlay && voiceEnabledRef.current) {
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

    claimAudioChannel('video');
    isPlayingRef.current = true;
    setIsPlaying(true);
    if (voiceEnabledRef.current) {
      void playSceneNarration(sceneIndexRef.current);
    }
  };

  const toggleVoice = () => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      voiceEnabledRef.current = next;
      if (!next) {
        stopAudio();
      } else if (isPlayingRef.current) {
        void playSceneNarration(sceneIndexRef.current);
      }
      return next;
    });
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

    if (sceneChanged && isPlayingRef.current && voiceEnabledRef.current) {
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
  const sceneStartSec = sceneStarts[sceneIndex] ?? 0;
  const sceneProgress = activeScene.durationSec > 0
    ? Math.max(0, Math.min(1, (currentTime - sceneStartSec) / activeScene.durationSec))
    : 0;
  const pct = totalDuration > 0 ? Math.min(100, (currentTime / totalDuration) * 100) : 0;
  const model3DTheme = resolve3DTheme(chapter.subject, chapter.visualMode);

  return (
    <div
      ref={wrapperRef}
      className={`flex flex-col rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-[#0A2524] shadow-sm ${
        isFullscreen ? 'fixed inset-0 z-50 rounded-none border-0' : ''
      }`}
    >
      {/* Animated 2D / 3D Viewport */}
      <div
        className={`relative w-full bg-[#0A2524] select-none ${
          renderMode === '2d' ? 'cursor-pointer' : ''
        } ${
          isFullscreen
            ? 'flex-1 min-h-0'
            : compact
              ? 'aspect-video max-h-[260px]'
              : 'aspect-video'
        }`}
        onClick={renderMode === '2d' ? togglePlay : undefined}
      >
        <canvas
          ref={canvasRef}
          className={`w-full h-full block ${renderMode === '2d' ? '' : 'hidden'}`}
        />

        {renderMode === '3d' && (
          <>
            <VideoLesson3DStage
              subject={chapter.subject}
              visualMode={chapter.visualMode}
              isPlaying={isPlaying}
              progress={sceneProgress}
              sceneIndex={sceneIndex}
              reducedMotion={reducedMotion}
              className="w-full h-full"
            />
            {/* Crisp synced 3D lesson info overlay */}
            <div className="pointer-events-none absolute top-3 left-3 max-w-[66%] rounded-lg bg-black/55 backdrop-blur-[3px] border border-white/15 px-3 py-2 text-white">
              <div className="text-[10px] font-mono-num uppercase tracking-wider text-teal-300">
                {get3DThemeLabel(model3DTheme)} · {activeScene.label}
              </div>
              <div className="font-display text-sm sm:text-base font-semibold leading-tight mt-0.5 truncate">
                {activeScene.title}
              </div>
            </div>
            <div className="pointer-events-none absolute top-12 right-3 px-2 py-0.5 rounded bg-black/45 text-[10px] text-amber-200/90">
              Drag to spin 3D
            </div>
          </>
        )}

        {/* Prominent 2D / 3D Animation Mode Toggle */}
        <div
          className="absolute top-3 right-3 z-20 flex items-center gap-0.5 p-0.5 rounded-lg bg-black/65 backdrop-blur-[3px] border border-white/20"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => setRenderMode('2d')}
            className={`px-2 py-1 text-[10px] font-semibold rounded-md transition-colors whitespace-nowrap ${
              renderMode === '2d'
                ? 'bg-teal-500 text-slate-950'
                : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            2D Video
          </button>
          <button
            type="button"
            onClick={() => setRenderMode('3d')}
            className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold rounded-md transition-colors whitespace-nowrap ${
              renderMode === '3d'
                ? 'bg-amber-400 text-slate-950'
                : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            <Box className="w-3 h-3" />
            3D Video
          </button>
        </div>

        {/* Center play button overlay when paused (2D mode) */}
        {!isPlaying && renderMode === '2d' && (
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
              onClick={toggleVoice}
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
