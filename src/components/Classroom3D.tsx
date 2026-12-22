import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  buildBlackboardVisualSpec,
  drawCanvasBlackboardVisual,
} from '../lib/blackboard-visuals.ts';

export type TeacherExpression =
  | 'welcoming'
  | 'explaining'
  | 'pointing'
  | 'encouraging'
  | 'celebrating';

type CameraPreset = 'classroom' | 'face' | 'board';

interface Classroom3DProps {
  teacherName: string;
  avatarStyle: 'classic_teal' | 'warm_amber' | 'academic_slate';
  subject?: string;
  chapterNumber?: number;
  chapterTitle: string;
  blackboardLines: string[];
  expression: TeacherExpression;
  isSpeaking: boolean;
  isWriting?: boolean;
  visualMode: string;
  reducedMotion?: boolean;
  /** Live audio RMS amplitude (0..1) driven by Web Audio AnalyserNode for lip-sync. */
  speechLevelRef?: MutableRefObject<number>;
  /** Optional wrapper classes to control sizing inside split single-view layouts. */
  containerClassName?: string;
  /** Expand teacher blackboard to full screen. */
  onExpandBoard?: () => void;
}

const AVATAR_PALETTES = {
  classic_teal: {
    garment: 0x0f6e68,
    drape: 0xc26d27,
    border: 0xd4af37,
    boardBg: '#163d3a',
    wallTint: '#f4efe6',
  },
  warm_amber: {
    garment: 0xa44a1f,
    drape: 0x0f6b64,
    border: 0xe3b95c,
    boardBg: '#1e3538',
    wallTint: '#f5ede2',
  },
  academic_slate: {
    garment: 0x2f4156,
    drape: 0x0f766e,
    border: 0xcfb27a,
    boardBg: '#192a36',
    wallTint: '#eff2f5',
  },
} as const;

const CAMERA_PRESETS: Record<CameraPreset, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  classroom: {
    pos: new THREE.Vector3(0.45, 1.72, 4.35),
    target: new THREE.Vector3(0.12, 1.38, -0.35),
  },
  face: {
    pos: new THREE.Vector3(-0.78, 1.62, 0.92),
    target: new THREE.Vector3(-1.08, 1.56, -0.18),
  },
  board: {
    pos: new THREE.Vector3(0.88, 1.66, 2.55),
    target: new THREE.Vector3(0.88, 1.62, -1.2),
  },
};

function createWoodTexture(
  baseHex: string,
  grainHex: string,
  planks: number,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  const plankH = 512 / planks;
  for (let p = 0; p < planks; p++) {
    const y0 = p * plankH;
    const toneShift = (Math.sin(p * 2.13) * 0.5 + 0.5) * 14 - 7;
    ctx.fillStyle = `rgba(${toneShift > 0 ? 255 : 40}, ${toneShift > 0 ? 230 : 22}, ${toneShift > 0 ? 190 : 10}, ${Math.abs(toneShift) / 140})`;
    ctx.fillRect(0, y0, 512, plankH);

    // Organic wood grain lines
    ctx.strokeStyle = grainHex;
    for (let g = 0; g < 18; g++) {
      const gy = y0 + (g + 0.5) * (plankH / 18);
      ctx.globalAlpha = 0.08 + (Math.sin(g * 1.7 + p) * 0.5 + 0.5) * 0.14;
      ctx.lineWidth = 1 + (g % 3) * 0.6;
      ctx.beginPath();
      for (let x = 0; x <= 512; x += 16) {
        const wave = Math.sin(x * 0.02 + p * 1.9 + g * 0.7) * 3.5;
        if (x === 0) ctx.moveTo(x, gy + wave);
        else ctx.lineTo(x, gy + wave);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Plank seam
    ctx.fillStyle = 'rgba(42, 24, 10, 0.28)';
    ctx.fillRect(0, y0, 512, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createPlasterWallTexture(tint: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#fcfaf6');
  grad.addColorStop(0.55, tint);
  grad.addColorStop(1, '#e5dfd3');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 600; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
    const px = Math.abs(x) * 512;
    const py = Math.abs(y) * 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(90,70,45,0.03)';
    ctx.fillRect(px, py, 3, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createFaceSkinTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Rich warm South Indian skin base
  const baseGrad = ctx.createLinearGradient(0, 0, 0, 512);
  baseGrad.addColorStop(0, '#c68860');
  baseGrad.addColorStop(0.45, '#cb8e66');
  baseGrad.addColorStop(0.8, '#bd7f58');
  baseGrad.addColorStop(1, '#b1724c');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle forehead highlight (UV front center ~x=256)
  const fh = ctx.createRadialGradient(256, 175, 10, 256, 175, 95);
  fh.addColorStop(0, 'rgba(255, 224, 198, 0.28)');
  fh.addColorStop(1, 'rgba(255, 224, 198, 0)');
  ctx.fillStyle = fh;
  ctx.fillRect(0, 0, 512, 512);

  // Warm soft cheek blush on both sides
  for (const cx of [196, 316]) {
    const blush = ctx.createRadialGradient(cx, 275, 6, cx, 275, 58);
    blush.addColorStop(0, 'rgba(195, 92, 82, 0.26)');
    blush.addColorStop(1, 'rgba(195, 92, 82, 0)');
    ctx.fillStyle = blush;
    ctx.fillRect(0, 0, 512, 512);
  }

  // Subtle under-eye & eye-socket warmth
  for (const ex of [214, 298]) {
    const socket = ctx.createRadialGradient(ex, 232, 4, ex, 232, 34);
    socket.addColorStop(0, 'rgba(92, 52, 36, 0.26)');
    socket.addColorStop(1, 'rgba(92, 52, 36, 0)');
    ctx.fillStyle = socket;
    ctx.fillRect(0, 0, 512, 512);
  }

  // Subtle chin shadow beneath mouth area
  const chinShade = ctx.createRadialGradient(256, 340, 6, 256, 340, 42);
  chinShade.addColorStop(0, 'rgba(96, 54, 34, 0.2)');
  chinShade.addColorStop(1, 'rgba(96, 54, 34, 0)');
  ctx.fillStyle = chinShade;
  ctx.fillRect(0, 0, 512, 512);

  // Delicate skin micro-texture
  for (let i = 0; i < 900; i++) {
    const x = Math.abs(Math.sin(i * 19.31) * 43758.5453) % 1;
    const y = Math.abs(Math.sin(i * 41.73) * 43758.5453) % 1;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,232,210,0.04)' : 'rgba(85,48,28,0.04)';
    ctx.fillRect(x * 512, y * 512, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createIrisTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const cx = 128;
  const cy = 128;

  // Deep brown outer limbal ring + warm hazel inner iris
  const irisGrad = ctx.createRadialGradient(cx, cy, 20, cx, cy, 120);
  irisGrad.addColorStop(0, '#120a07');
  irisGrad.addColorStop(0.32, '#1d100a');
  irisGrad.addColorStop(0.38, '#5c3317');
  irisGrad.addColorStop(0.75, '#3b1f0f');
  irisGrad.addColorStop(0.92, '#1a0d06');
  irisGrad.addColorStop(1, '#120804');
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 124, 0, Math.PI * 2);
  ctx.fill();

  // Radial iris fibers for realistic eye depth
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 64; i++) {
    const ang = (i / 64) * Math.PI * 2;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(180, 118, 62, 0.25)' : 'rgba(28, 14, 8, 0.35)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * 46, Math.sin(ang) * 46);
    ctx.lineTo(Math.cos(ang) * 108, Math.sin(ang) * 108);
    ctx.stroke();
  }
  ctx.restore();

  // Crisp pupil
  ctx.fillStyle = '#090605';
  ctx.beginPath();
  ctx.arc(cx, cy, 44, 0, Math.PI * 2);
  ctx.fill();

  // Soft catchlights
  ctx.fillStyle = 'rgba(255, 250, 240, 0.92)';
  ctx.beginPath();
  ctx.arc(cx + 30, cy - 28, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 250, 240, 0.55)';
  ctx.beginPath();
  ctx.arc(cx - 26, cy + 28, 7, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createFabricTexture(
  baseHex: string,
  stripeHex: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = stripeHex;
  for (let i = 0; i < 256; i += 6) {
    ctx.globalAlpha = i % 24 === 0 ? 0.14 : 0.05;
    ctx.lineWidth = i % 24 === 0 ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(32, 20, 12, 0.42)');
  grad.addColorStop(0.55, 'rgba(32, 20, 12, 0.16)');
  grad.addColorStop(1, 'rgba(32, 20, 12, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

function createWindowViewTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;
  const sky = ctx.createLinearGradient(0, 0, 0, 384);
  sky.addColorStop(0, '#a8d5f2');
  sky.addColorStop(0.58, '#e3f1fa');
  sky.addColorStop(0.82, '#fff4dc');
  sky.addColorStop(1, '#79a86d');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 256, 384);

  // Soft sunlit cloud wisps
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath();
  ctx.ellipse(85, 110, 62, 20, 0, 0, Math.PI * 2);
  ctx.ellipse(170, 150, 52, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  // Gentle Kerala palm silhouette in the distance
  ctx.strokeStyle = '#3b6240';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(195, 384);
  ctx.quadraticCurveTo(175, 290, 168, 225);
  ctx.stroke();

  ctx.fillStyle = '#3b6e44';
  for (let i = 0; i < 6; i++) {
    const angle = -2.6 + i * 0.52;
    ctx.save();
    ctx.translate(168, 225);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.ellipse(38, 0, 42, 7, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Soft sunlit hills
  ctx.fillStyle = '#6d9b61';
  ctx.beginPath();
  ctx.moveTo(0, 330);
  ctx.quadraticCurveTo(95, 285, 256, 338);
  ctx.lineTo(256, 384);
  ctx.lineTo(0, 384);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createClockFaceTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fffdf8';
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 20px "DM Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 1; i <= 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const tx = 128 + Math.cos(a) * 84;
    const ty = 128 + Math.sin(a) * 84;
    ctx.fillText(String(i), tx, ty);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createChartTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fffaf0';
  ctx.fillRect(0, 0, 256, 384);
  ctx.strokeStyle = '#0f766e';
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, 232, 360);

  ctx.fillStyle = '#0f766e';
  ctx.font = 'bold 20px "DM Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MATH FACTS', 128, 52);

  ctx.fillStyle = '#b45309';
  ctx.font = 'bold 14px "DM Sans", sans-serif';
  ctx.fillText('Place Value · India', 128, 78);

  const rows = [
    ['Crore', '1,00,00,000'],
    ['Lakh', '1,00,000'],
    ['Thousand', '1,000'],
    ['Hundred', '100'],
    ['Ten', '10'],
    ['One', '1'],
  ];
  ctx.textAlign = 'left';
  ctx.font = '14px "JetBrains Mono", monospace';
  rows.forEach(([k, v], i) => {
    const y = 122 + i * 38;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(15,118,110,0.08)' : 'rgba(217,119,6,0.07)';
    ctx.fillRect(28, y - 18, 200, 28);
    ctx.fillStyle = '#0f172a';
    ctx.fillText(k!, 38, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#0f766e';
    ctx.fillText(v!, 218, y);
    ctx.textAlign = 'left';
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function drawBlackboardTexture(
  canvas: HTMLCanvasElement,
  chapterTitle: string,
  lines: string[],
  teacherName: string,
  boardBg: string,
  isWriting = false,
  visualOpts?: { subject?: string; chapterNumber?: number; visualMode?: string },
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = boardBg;
  ctx.fillRect(0, 0, w, h);

  // Realistic slate dust smudges
  for (let i = 0; i < 16; i++) {
    const gx = (i * 173) % w;
    const gy = (i * 97) % h;
    const rad = 70 + (i % 4) * 38;
    const smudge = ctx.createRadialGradient(gx, gy, 4, gx, gy, rad);
    smudge.addColorStop(0, 'rgba(255,255,255,0.045)');
    smudge.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = smudge;
    ctx.fillRect(0, 0, w, h);
  }

  // Subtle chalk guide lines
  ctx.strokeStyle = 'rgba(255,255,255,0.032)';
  ctx.lineWidth = 1;
  for (let y = 26; y < h; y += 36) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, w - 40, h - 40);

  // Heading
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 32px "DM Sans", sans-serif';
  ctx.fillText(chapterTitle.slice(0, 44), 48, 72);

  ctx.fillStyle = isWriting ? '#99f6e4' : 'rgba(241,245,249,0.75)';
  ctx.font = '19px "JetBrains Mono", monospace';
  ctx.fillText(
    isWriting ? `${teacherName} is writing on the board...` : `${teacherName} · Classroom Blackboard`,
    48,
    106,
  );

  ctx.strokeStyle = 'rgba(253,230,138,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(48, 124);
  ctx.lineTo(w - 48, 124);
  ctx.stroke();

  // Chalk writing lines (left 55% of the blackboard)
  ctx.fillStyle = '#f8fafc';
  ctx.font = '21px "DM Sans", sans-serif';
  let y = 166;
  const maxLines = 7;
  const maxTextWidth = 524;
  const items =
    lines.length > 0 ? lines.slice(0, maxLines) : ['Ask me a question or press Next Step!'];

  for (let idx = 0; idx < items.length; idx++) {
    const raw = String(items[idx] ?? '').trim();
    if (!raw) continue;
    const prefix = `${idx + 1}. `;
    const words = `${prefix}${raw}`.split(/\s+/);
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxTextWidth && current) {
        ctx.fillText(current, 48, y);
        y += 28;
        current = word;
        if (y > h - 38) break;
      } else {
        current = test;
      }
    }
    if (current && y <= h - 38) {
      ctx.fillText(current, 48, y);
      y += 36;
    }
    if (y > h - 38) break;
  }

  // Chalk visual example diagram (right 39% of the blackboard)
  const visualSpec = buildBlackboardVisualSpec({
    subject: visualOpts?.subject,
    chapterNumber: visualOpts?.chapterNumber,
    chapterTitle,
    visualMode: visualOpts?.visualMode,
    blackboardLines: lines,
  });
  drawCanvasBlackboardVisual(ctx, 594, 146, w - 636, h - 186, visualSpec);
}

/** Smoothly sculpt a SphereGeometry into a realistic human female head contour. */
function buildSculptedHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.165, 36, 36);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Overall natural oval proportion (slightly taller than wide)
    x *= 0.87;
    y *= 1.12;
    z *= 0.96;

    // Taper lower jaw & chin gracefully
    if (y < -0.02) {
      const jawFactor = THREE.MathUtils.clamp((-y - 0.02) / 0.165, 0, 1);
      x *= 1 - jawFactor * 0.34;
      if (z > 0) {
        z += Math.pow(jawFactor, 1.5) * 0.018 * (1 - Math.abs(x) * 3.8);
      } else {
        z *= 1 - jawFactor * 0.18;
      }
    }

    // Slight cheekbones fullness
    const cheekMask =
      Math.exp(-Math.pow((y + 0.015) / 0.045, 2)) *
      Math.exp(-Math.pow((Math.abs(x) - 0.078) / 0.036, 2));
    if (z > 0.04) {
      z += cheekMask * 0.014;
      x += Math.sign(x) * cheekMask * 0.008;
    }

    // Gentle eye socket recesses so layered eyes sit naturally inside
    const eyeSocketL = Math.hypot((x + 0.048) * 1.15, (y - 0.026) * 1.45);
    const eyeSocketR = Math.hypot((x - 0.048) * 1.15, (y - 0.026) * 1.45);
    const eyeSocket = Math.min(eyeSocketL, eyeSocketR);
    if (z > 0.08 && eyeSocket < 0.044) {
      const depth = (1 - eyeSocket / 0.044);
      z -= depth * depth * 0.014;
    }

    // Slightly flatten front forehead
    if (y > 0.05 && z > 0.09) {
      z -= (y - 0.05) * 0.08;
    }

    // Slightly recess mouth cavity zone so sculpted lips & inner cavity integrate naturally
    if (z > 0.09 && Math.abs(x) < 0.046 && y < -0.04 && y > -0.095) {
      const m =
        (1 - Math.abs(x) / 0.046) *
        (1 - Math.abs(y + 0.068) / 0.028);
      z -= Math.max(0, m) * 0.015;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function Classroom3D({
  teacherName,
  avatarStyle,
  subject,
  chapterNumber,
  chapterTitle,
  blackboardLines,
  expression,
  isSpeaking,
  isWriting = false,
  visualMode,
  reducedMotion = false,
  speechLevelRef,
  containerClassName,
  onExpandBoard,
}: Classroom3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('classroom');
  const [hudOpen, setHudOpen] = useState(false);

  const presetRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: CAMERA_PRESETS.classroom.pos.clone(),
    target: CAMERA_PRESETS.classroom.target.clone(),
  });

  const stateRef = useRef({
    expression,
    isSpeaking,
    isWriting,
    reducedMotion,
    visualMode,
    avatarStyle,
  });

  const boardRef = useRef<{ canvas: HTMLCanvasElement; texture: THREE.CanvasTexture } | null>(null);
  const materialsRef = useRef<{
    garment: THREE.MeshPhysicalMaterial | null;
    drape: THREE.MeshPhysicalMaterial | null;
    border: THREE.MeshStandardMaterial | null;
    wallMat: THREE.MeshStandardMaterial | null;
    garmentTex?: THREE.CanvasTexture;
  }>({ garment: null, drape: null, border: null, wallMat: null });

  const selectPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    const p = CAMERA_PRESETS[preset];
    presetRef.current = {
      active: true,
      pos: p.pos.clone(),
      target: p.target.clone(),
    };
  };

  useEffect(() => {
    stateRef.current = { expression, isSpeaking, isWriting, reducedMotion, visualMode, avatarStyle };
    const palette = AVATAR_PALETTES[avatarStyle] ?? AVATAR_PALETTES.classic_teal;
    if (materialsRef.current.garment) {
      materialsRef.current.garment.color.setHex(palette.garment);
    }
    if (materialsRef.current.drape) {
      materialsRef.current.drape.color.setHex(palette.drape);
    }
    if (materialsRef.current.border) {
      materialsRef.current.border.color.setHex(palette.border);
    }
    if (boardRef.current) {
      drawBlackboardTexture(
        boardRef.current.canvas,
        chapterTitle,
        blackboardLines,
        teacherName,
        palette.boardBg,
        isWriting,
        { subject, chapterNumber, visualMode },
      );
      boardRef.current.texture.needsUpdate = true;
    }
    if (isWriting) {
      const p = CAMERA_PRESETS.board;
      setCameraPreset('board');
      presetRef.current = { active: true, pos: p.pos.clone(), target: p.target.clone() };
    }
  }, [
    expression,
    isSpeaking,
    isWriting,
    reducedMotion,
    visualMode,
    avatarStyle,
    subject,
    chapterNumber,
    chapterTitle,
    blackboardLines,
    teacherName,
  ]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 260);
    const palette = AVATAR_PALETTES[stateRef.current.avatarStyle] ?? AVATAR_PALETTES.classic_teal;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xefe9df);
    scene.fog = new THREE.Fog(0xefe9df, 9, 22);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.08, 40);
    camera.position.copy(CAMERA_PRESETS.classroom.pos);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(CAMERA_PRESETS.classroom.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 0.65;
    controls.maxDistance = 6.5;
    controls.minPolarAngle = Math.PI * 0.28;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.minAzimuthAngle = -Math.PI * 0.34;
    controls.maxAzimuthAngle = Math.PI * 0.34;
    controls.update();

    controls.addEventListener('start', () => {
      presetRef.current.active = false;
    });

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // Procedural texture bundle (disposed on unmount)
    const disposableTextures: THREE.Texture[] = [];
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      disposableTextures.push(t);
      return t;
    };

    const floorTex = trackTex(createWoodTexture('#b89268', '#6f4e2e', 8, maxAniso));
    floorTex.repeat.set(3, 2);
    const deskWoodTex = trackTex(createWoodTexture('#8a5a36', '#4c2f19', 4, maxAniso));
    const wallTex = trackTex(createPlasterWallTexture(palette.wallTint, maxAniso));
    const skinTex = trackTex(createFaceSkinTexture(maxAniso));
    const irisTex = trackTex(createIrisTexture(maxAniso));
    const fabricTex = trackTex(createFabricTexture('#e8e8e8', '#111111', maxAniso));
    const shadowTex = trackTex(createContactShadowTexture());
    const windowTex = trackTex(createWindowViewTexture(maxAniso));
    const clockTex = trackTex(createClockFaceTexture(maxAniso));
    const chartTex = trackTex(createChartTexture(maxAniso));

    // Warm sunlit classroom lighting rig (≤ 2 shadow casters)
    const hemiLight = new THREE.HemisphereLight(0xf3f7ff, 0xcebba0, 0.92);
    scene.add(hemiLight);

    // Sunlit window key light from left-front
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.95);
    keyLight.position.set(-2.8, 4.4, 4.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(768, 768);
    keyLight.shadow.camera.near = 0.8;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.left = -3.8;
    keyLight.shadow.camera.right = 4.2;
    keyLight.shadow.camera.top = 3.8;
    keyLight.shadow.camera.bottom = -1.2;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    // Soft cool bounce fill from right
    const fillLight = new THREE.DirectionalLight(0xd9e8ff, 0.65);
    fillLight.position.set(4.0, 2.8, 3.0);
    scene.add(fillLight);

    // Gentle warm-teal rim separating teacher hair/shoulders from wall
    const rimLight = new THREE.DirectionalLight(0x99f6e4, 0.55);
    rimLight.position.set(-2.0, 2.8, -2.5);
    scene.add(rimLight);

    // -----------------------------------------------------------------------
    // Realistic Warm Kerala Classroom Architecture
    // -----------------------------------------------------------------------
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.66,
      metalness: 0.03,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 12), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      roughness: 0.92,
      metalness: 0.0,
    });
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(16, 7), wallMat);
    backWall.position.set(0, 3.5, -1.6);
    backWall.receiveShadow = true;
    scene.add(backWall);

    // Left sunlit wall + framed window overlooking Kerala sky & palm
    const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(12, 7), wallMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-3.35, 3.5, 1.5);
    leftWall.receiveShadow = true;
    scene.add(leftWall);

    const teakMat = new THREE.MeshStandardMaterial({
      map: deskWoodTex,
      roughness: 0.52,
      metalness: 0.06,
    });

    // Wainscot wood paneling & baseboard along back wall
    const wainscot = new THREE.Mesh(new THREE.BoxGeometry(14, 0.78, 0.04), teakMat);
    wainscot.position.set(0, 0.39, -1.58);
    wainscot.receiveShadow = true;
    scene.add(wainscot);

    const wainscotRail = new THREE.Mesh(new THREE.BoxGeometry(14, 0.06, 0.08), teakMat);
    wainscotRail.position.set(0, 0.8, -1.56);
    scene.add(wainscotRail);

    // Framed Window on left wall
    const windowGroup = new THREE.Group();
    windowGroup.position.set(-3.31, 1.88, -0.1);
    windowGroup.rotation.y = Math.PI / 2;
    const winView = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1.9),
      new THREE.MeshBasicMaterial({ map: windowTex }),
    );
    windowGroup.add(winView);
    const frameH = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.09, 0.1), teakMat);
    const frameV = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.02, 0.1), teakMat);
    const fTop = frameH.clone();
    fTop.position.set(0, 0.97, 0.03);
    const fBot = frameH.clone();
    fBot.position.set(0, -0.97, 0.06);
    const fMidH = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.045, 0.05), teakMat);
    fMidH.position.set(0, 0, 0.03);
    const fL = frameV.clone();
    fL.position.set(-0.79, 0, 0.03);
    const fR = frameV.clone();
    fR.position.set(0.79, 0, 0.03);
    const fMidV = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.9, 0.05), teakMat);
    fMidV.position.set(0, 0, 0.03);
    windowGroup.add(fTop, fBot, fMidH, fL, fR, fMidV);
    scene.add(windowGroup);

    // Wall Analog Clock (above blackboard) with live moving hands
    const clockGroup = new THREE.Group();
    clockGroup.position.set(0.88, 3.04, -1.55);
    const clockRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.024, 12, 32),
      teakMat,
    );
    clockGroup.add(clockRim);
    const clockFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.23, 32),
      new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.4 }),
    );
    clockFace.position.z = 0.005;
    clockGroup.add(clockFace);
    const handMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35 });
    const hourHandPivot = new THREE.Group();
    hourHandPivot.position.z = 0.015;
    const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.11, 0.008), handMat);
    hourHand.position.y = 0.045;
    hourHandPivot.add(hourHand);
    const minHandPivot = new THREE.Group();
    minHandPivot.position.z = 0.02;
    const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.15, 0.008), handMat);
    minHand.position.y = 0.068;
    minHandPivot.add(minHand);
    const secHandPivot = new THREE.Group();
    secHandPivot.position.z = 0.024;
    const secHand = new THREE.Mesh(
      new THREE.BoxGeometry(0.006, 0.17, 0.006),
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.4 }),
    );
    secHand.position.y = 0.072;
    secHandPivot.add(secHand);
    clockGroup.add(hourHandPivot, minHandPivot, secHandPivot);
    scene.add(clockGroup);

    // Educational Place Value Chart on right wall
    const chartMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.76, 1.14),
      new THREE.MeshStandardMaterial({ map: chartTex, roughness: 0.78 }),
    );
    chartMesh.position.set(3.25, 2.02, -1.56);
    scene.add(chartMesh);
    const chartBar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.84, 12), teakMat);
    chartBar.rotation.z = Math.PI / 2;
    chartBar.position.set(3.25, 2.6, -1.55);
    scene.add(chartBar);

    // Framed Slate Blackboard
    const boardGroup = new THREE.Group();
    boardGroup.position.set(0.88, 1.66, -1.48);

    const boardCanvas = document.createElement('canvas');
    boardCanvas.width = 1024;
    boardCanvas.height = 576;
    drawBlackboardTexture(
      boardCanvas,
      chapterTitle,
      blackboardLines,
      teacherName,
      palette.boardBg,
      isWriting,
      { subject, chapterNumber, visualMode },
    );

    const boardTex = trackTex(new THREE.CanvasTexture(boardCanvas));
    boardTex.colorSpace = THREE.SRGBColorSpace;
    boardTex.anisotropy = maxAniso;
    boardRef.current = { canvas: boardCanvas, texture: boardTex };

    const boardSurface = new THREE.Mesh(
      new THREE.PlaneGeometry(3.45, 1.94),
      new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.88, metalness: 0.0 }),
    );
    boardSurface.position.z = 0.055;
    boardSurface.receiveShadow = true;
    boardGroup.add(boardSurface);

    const boardBack = new THREE.Mesh(new THREE.BoxGeometry(3.64, 2.13, 0.09), teakMat);
    boardBack.castShadow = true;
    boardGroup.add(boardBack);

    const chalkTray = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.06, 0.2), teakMat);
    chalkTray.position.set(0, -1.04, 0.11);
    chalkTray.castShadow = true;
    boardGroup.add(chalkTray);

    // Multi-colored chalk sticks + wooden eraser duster
    const chalkColors = [0xffffff, 0xfef08a, 0xbae6fd];
    chalkColors.forEach((col, i) => {
      const ch = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.015, 0.13, 10),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.95 }),
      );
      ch.rotation.z = Math.PI / 2;
      ch.position.set(-0.7 + i * 0.22, -0.995, 0.14);
      boardGroup.add(ch);
    });
    const dusterBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.045, 0.075),
      new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.65 }),
    );
    dusterBase.position.set(0.75, -0.988, 0.14);
    boardGroup.add(dusterBase);
    scene.add(boardGroup);

    // Potted Indoor Snake Plant in terracotta pot (left corner for warmth)
    const plantGroup = new THREE.Group();
    plantGroup.position.set(-2.55, 0, -1.05);
    const potShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.72, 0.72),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
    );
    potShadow.rotation.x = -Math.PI / 2;
    potShadow.position.y = 0.008;
    plantGroup.add(potShadow);
    const potProfile = [
      new THREE.Vector2(0.14, 0),
      new THREE.Vector2(0.19, 0.34),
      new THREE.Vector2(0.21, 0.38),
      new THREE.Vector2(0.18, 0.41),
      new THREE.Vector2(0.15, 0.36),
    ];
    const pot = new THREE.Mesh(
      new THREE.LatheGeometry(potProfile, 24),
      new THREE.MeshStandardMaterial({ color: 0xb45d3a, roughness: 0.78 }),
    );
    pot.castShadow = true;
    pot.receiveShadow = true;
    plantGroup.add(pot);
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x2f6a3f,
      roughness: 0.52,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2;
      const leafH = 0.48 + (i % 3) * 0.14;
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.055, leafH, 5), leafMat);
      leaf.scale.set(1, 1, 0.25);
      leaf.position.set(Math.cos(ang) * 0.075, 0.36 + leafH * 0.45, Math.sin(ang) * 0.075);
      leaf.rotation.y = -ang;
      leaf.rotation.z = -0.14 - (i % 2) * 0.08;
      leaf.castShadow = true;
      plantGroup.add(leaf);
    }
    scene.add(plantGroup);

    // Teacher Wooden Desk with math solids & stacked books
    const deskGroup = new THREE.Group();
    deskGroup.position.set(2.1, 0, 0.08);
    const deskShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 1.15),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
    );
    deskShadow.rotation.x = -Math.PI / 2;
    deskShadow.position.y = 0.008;
    deskGroup.add(deskShadow);
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.07, 0.66), teakMat);
    deskTop.position.y = 0.76;
    deskTop.castShadow = true;
    deskTop.receiveShadow = true;
    deskGroup.add(deskTop);
    const deskModesty = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.42, 0.04), teakMat);
    deskModesty.position.set(0, 0.52, -0.25);
    deskGroup.add(deskModesty);
    const legGeo = new THREE.BoxGeometry(0.06, 0.73, 0.06);
    for (const [lx, lz] of [
      [-0.51, -0.26],
      [0.51, -0.26],
      [-0.51, 0.26],
      [0.51, 0.26],
    ]) {
      const leg = new THREE.Mesh(legGeo, teakMat);
      leg.position.set(lx, 0.365, lz);
      leg.castShadow = true;
      deskGroup.add(leg);
    }
    // Stacked textbooks on desk
    const bookColors = [0x0f766e, 0x1e3a5f, 0xb45309];
    bookColors.forEach((c, idx) => {
      const book = new THREE.Mesh(
        new THREE.BoxGeometry(0.24 - idx * 0.015, 0.036, 0.18),
        new THREE.MeshStandardMaterial({ color: c, roughness: 0.65 }),
      );
      book.position.set(-0.34, 0.813 + idx * 0.036, 0.06);
      book.rotation.y = (idx - 1) * 0.09;
      book.castShadow = true;
      deskGroup.add(book);
    });
    // Brass bell accent
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      metalness: 0.88,
      roughness: 0.22,
    });
    const bellBase = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.016, 20), brassMat);
    bellBase.position.set(-0.08, 0.803, 0.16);
    const bellDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      brassMat,
    );
    bellDome.position.set(-0.08, 0.81, 0.16);
    deskGroup.add(bellBase, bellDome);
    scene.add(deskGroup);

    // Floating 3D geometric solids above right side of desk
    const solidsGroup = new THREE.Group();
    solidsGroup.position.set(2.38, 1.03, 0.04);
    const cubeSolid = new THREE.Mesh(
      new THREE.BoxGeometry(0.21, 0.21, 0.21),
      new THREE.MeshPhysicalMaterial({
        color: 0x0d9488,
        roughness: 0.28,
        metalness: 0.12,
        clearcoat: 0.5,
      }),
    );
    cubeSolid.position.set(-0.18, 0, 0);
    cubeSolid.castShadow = true;
    solidsGroup.add(cubeSolid);
    const pyramidSolid = new THREE.Mesh(
      new THREE.ConeGeometry(0.14, 0.26, 4),
      new THREE.MeshPhysicalMaterial({
        color: 0xd97706,
        roughness: 0.34,
        metalness: 0.12,
        clearcoat: 0.4,
      }),
    );
    pyramidSolid.position.set(0.18, 0.02, 0.04);
    pyramidSolid.castShadow = true;
    solidsGroup.add(pyramidSolid);
    scene.add(solidsGroup);

    // -----------------------------------------------------------------------
    // Realistic Articulated South Indian Female Teacher Model (grounded y=0)
    // -----------------------------------------------------------------------
    const teacher = new THREE.Group();
    teacher.position.set(-1.08, 0, -0.18);
    teacher.rotation.y = 0.28;

    const skinMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: skinTex,
      roughness: 0.62,
      metalness: 0.0,
      sheen: 0.22,
      sheenColor: new THREE.Color(0xffe1cb),
      sheenRoughness: 0.72,
    });
    const limbSkinMat = new THREE.MeshPhysicalMaterial({
      color: 0xc88962,
      roughness: 0.62,
      metalness: 0.0,
      sheen: 0.18,
      sheenColor: new THREE.Color(0xffe1cb),
      sheenRoughness: 0.75,
    });
    const hairMat = new THREE.MeshPhysicalMaterial({
      color: 0x171210,
      roughness: 0.48,
      metalness: 0.08,
      sheen: 0.42,
      sheenColor: new THREE.Color(0x3a2e2a),
      sheenRoughness: 0.45,
    });
    const garmentMat = new THREE.MeshPhysicalMaterial({
      color: palette.garment,
      map: fabricTex,
      roughness: 0.76,
      metalness: 0.04,
      sheen: 0.52,
      sheenRoughness: 0.68,
      sheenColor: new THREE.Color(0xffffff),
    });
    const drapeMat = new THREE.MeshPhysicalMaterial({
      color: palette.drape,
      map: fabricTex,
      roughness: 0.72,
      metalness: 0.06,
      sheen: 0.6,
      sheenRoughness: 0.6,
      sheenColor: new THREE.Color(0xffe8c2),
    });
    const borderMat = new THREE.MeshStandardMaterial({
      color: palette.border,
      metalness: 0.78,
      roughness: 0.28,
    });
    const lipMat = new THREE.MeshPhysicalMaterial({
      color: 0xa64b47,
      roughness: 0.36,
      metalness: 0.0,
      clearcoat: 0.35,
      clearcoatRoughness: 0.42,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xe0b748,
      metalness: 0.9,
      roughness: 0.2,
    });
    const shoeMat = new THREE.MeshStandardMaterial({
      color: 0x3b271a,
      roughness: 0.5,
      metalness: 0.1,
    });

    materialsRef.current = {
      garment: garmentMat,
      drape: drapeMat,
      border: borderMat,
      wallMat,
      garmentTex: fabricTex,
    };

    // Soft grounded contact shadow
    const teacherShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.15),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
    );
    teacherShadow.rotation.x = -Math.PI / 2;
    teacherShadow.position.y = 0.008;
    teacher.add(teacherShadow);

    // Sandals flush on y=0
    for (const sx of [-0.11, 0.11]) {
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.22), shoeMat);
      shoe.position.set(sx, 0.0225, 0.04);
      shoe.castShadow = true;
      teacher.add(shoe);
    }

    // Upper body torso breathing group
    const torsoGroup = new THREE.Group();
    teacher.add(torsoGroup);

    // Sculpted saree lower pleats + waist + upper blouse silhouette (LatheGeometry)
    const bodyProfile = [
      new THREE.Vector2(0.24, 0.04),
      new THREE.Vector2(0.23, 0.28),
      new THREE.Vector2(0.21, 0.62),
      new THREE.Vector2(0.20, 0.88),
      new THREE.Vector2(0.145, 1.04), // natural waist taper
      new THREE.Vector2(0.175, 1.24), // bust/chest
      new THREE.Vector2(0.205, 1.35), // shoulders
      new THREE.Vector2(0.11, 1.40), // collarbone
      new THREE.Vector2(0.062, 1.42),
    ];
    const bodyMesh = new THREE.Mesh(new THREE.LatheGeometry(bodyProfile, 32), garmentMat);
    bodyMesh.scale.set(1.06, 1.0, 0.78);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    torsoGroup.add(bodyMesh);

    // Gold zari hem border at bottom of saree/kurta
    const hemTrim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.015, 10, 32), borderMat);
    hemTrim.rotation.x = Math.PI / 2;
    hemTrim.scale.set(1.06, 0.78, 1);
    hemTrim.position.y = 0.07;
    torsoGroup.add(hemTrim);

    // Draped pallu/dupatta sweeping diagonally across torso over left shoulder
    const palluCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.15, 0.96, 0.14),
      new THREE.Vector3(0.05, 1.12, 0.17),
      new THREE.Vector3(-0.10, 1.28, 0.15),
      new THREE.Vector3(-0.17, 1.39, 0.04),
      new THREE.Vector3(-0.17, 1.22, -0.14),
      new THREE.Vector3(-0.16, 0.88, -0.16),
    ]);
    const palluMesh = new THREE.Mesh(
      new THREE.TubeGeometry(palluCurve, 28, 0.075, 12, false),
      drapeMat,
    );
    palluMesh.scale.set(1.08, 1.0, 0.42);
    palluMesh.castShadow = true;
    torsoGroup.add(palluMesh);

    // Metallic zari border along pallu
    const borderCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.18, 0.97, 0.16),
      new THREE.Vector3(0.08, 1.13, 0.19),
      new THREE.Vector3(-0.07, 1.29, 0.17),
      new THREE.Vector3(-0.14, 1.40, 0.06),
      new THREE.Vector3(-0.14, 1.22, -0.16),
    ]);
    const zariTrim = new THREE.Mesh(
      new THREE.TubeGeometry(borderCurve, 28, 0.011, 8, false),
      borderMat,
    );
    zariTrim.scale.set(1.08, 1.0, 0.42);
    torsoGroup.add(zariTrim);

    // Delicate gold necklace resting on collarbone
    const necklace = new THREE.Mesh(
      new THREE.TorusGeometry(0.078, 0.006, 8, 24, Math.PI),
      goldMat,
    );
    necklace.position.set(0, 1.395, 0.048);
    necklace.rotation.x = Math.PI * 0.52;
    necklace.rotation.z = Math.PI;
    torsoGroup.add(necklace);

    // -----------------------------------------------------------------------
    // Sculpted Head, Realistic Eyes, Eyebrows & Articulated Lip-Sync Rig
    // -----------------------------------------------------------------------
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.56, 0.01);
    torsoGroup.add(headGroup);

    // Smooth neck connecting collarbone to skull
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.062, 0.16, 20),
      limbSkinMat,
    );
    neck.position.set(0, -0.135, -0.01);
    neck.castShadow = true;
    headGroup.add(neck);

    // Anatomically sculpted head mesh
    const headGeo = buildSculptedHeadGeometry();
    const headMesh = new THREE.Mesh(headGeo, skinMat);
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    headGroup.add(headMesh);

    // Ears + small gold jhumka earrings
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 12), limbSkinMat);
      ear.scale.set(0.45, 1.15, 0.72);
      ear.position.set(side * 0.143, 0.004, -0.008);
      headGroup.add(ear);

      const stud = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 10), goldMat);
      stud.position.set(side * 0.148, -0.026, -0.004);
      const drop = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.024, 10), goldMat);
      drop.position.set(side * 0.148, -0.044, -0.004);
      headGroup.add(stud, drop);
    }

    // Sculpted 3D Nose (smooth bridge + soft rounded tip + nostril wings)
    const noseBridge = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.013, 0.042, 6, 10),
      limbSkinMat,
    );
    noseBridge.position.set(0, 0.005, 0.148);
    noseBridge.rotation.x = -0.32;
    noseBridge.scale.set(0.88, 1.0, 0.92);
    headGroup.add(noseBridge);
    const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.0155, 14, 12), limbSkinMat);
    noseTip.position.set(0, -0.018, 0.163);
    noseTip.scale.set(1.05, 0.82, 0.95);
    headGroup.add(noseTip);
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.01, 10, 10), limbSkinMat);
      wing.position.set(side * 0.013, -0.022, 0.153);
      wing.scale.set(1.0, 0.72, 0.9);
      headGroup.add(wing);
    }

    // Subtle maroon velvet bindi
    const bindi = new THREE.Mesh(
      new THREE.CircleGeometry(0.0095, 16),
      new THREE.MeshBasicMaterial({ color: 0x8b1e24 }),
    );
    bindi.position.set(0, 0.068, 0.154);
    headGroup.add(bindi);

    // Rich Hair Crown + Center Parting + Side Locks + Low Kerala Bun w/ Jasmine Garland
    const hairCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.166, 28, 22, 0, Math.PI * 2, 0, Math.PI * 0.6),
      hairMat,
    );
    hairCrown.scale.set(0.92, 1.12, 1.01);
    hairCrown.position.set(0, 0.018, -0.014);
    hairCrown.rotation.x = -0.36;
    hairCrown.castShadow = true;
    headGroup.add(hairCrown);

    // Soft side hair locks framing forehead and temples
    for (const side of [-1, 1]) {
      const lockCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.012, 0.158, 0.118),
        new THREE.Vector3(side * 0.082, 0.125, 0.116),
        new THREE.Vector3(side * 0.132, 0.055, 0.068),
        new THREE.Vector3(side * 0.138, -0.025, 0.015),
        new THREE.Vector3(side * 0.102, -0.078, -0.088),
      ]);
      const lock = new THREE.Mesh(new THREE.TubeGeometry(lockCurve, 20, 0.032, 10, false), hairMat);
      lock.scale.set(0.95, 1.0, 0.72);
      headGroup.add(lock);
    }

    // Low traditional Kerala hair bun
    const hairBun = new THREE.Mesh(new THREE.SphereGeometry(0.088, 20, 18), hairMat);
    hairBun.position.set(0, -0.032, -0.175);
    hairBun.scale.set(1.05, 0.94, 0.88);
    hairBun.castShadow = true;
    headGroup.add(hairBun);

    // Delicate white jasmine (mulla) garland framing the bun
    const jasmineMat = new THREE.MeshStandardMaterial({
      color: 0xfdfcf5,
      roughness: 0.7,
    });
    const jasmineGeo = new THREE.SphereGeometry(0.015, 8, 8);
    for (let i = 0; i < 9; i++) {
      const ang = -Math.PI * 0.42 + (i / 8) * Math.PI * 0.84;
      const bud = new THREE.Mesh(jasmineGeo, jasmineMat);
      bud.position.set(
        Math.sin(ang) * 0.088,
        -0.015 + Math.cos(ang) * 0.058,
        -0.145,
      );
      headGroup.add(bud);
    }

    // Layered 3D Eyes with radial iris texture, clearcoat cornea & eyelids
    const scleraMat = new THREE.MeshStandardMaterial({ color: 0xfaf7f2, roughness: 0.25 });
    const irisMat = new THREE.MeshPhysicalMaterial({
      map: irisTex,
      roughness: 0.08,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });
    const lashMat = new THREE.MeshStandardMaterial({ color: 0x150e0b, roughness: 0.45 });

    const leftEyeGroup = new THREE.Group();
    const rightEyeGroup = new THREE.Group();
    const eyeTargets: Array<{
      group: THREE.Group;
      pupil: THREE.Mesh;
      upperLid: THREE.Mesh;
      lowerLid: THREE.Mesh;
      brow: THREE.Mesh;
      side: number;
    }> = [];

    for (const [side, grp] of [
      [-1, leftEyeGroup],
      [1, rightEyeGroup],
    ] as const) {
      grp.position.set(side * 0.048, 0.025, 0.132);
      const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.024, 18, 16), scleraMat);
      eyeball.scale.set(1.08, 0.92, 0.88);
      grp.add(eyeball);

      const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.0138, 20), irisMat);
      pupil.position.set(0, 0, 0.0218);
      grp.add(pupil);

      // Upper eyelid shell for smooth blinking
      const upperLid = new THREE.Mesh(
        new THREE.SphereGeometry(0.0258, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
        limbSkinMat,
      );
      upperLid.scale.set(1.12, 0.98, 0.94);
      upperLid.rotation.x = -0.92; // open by default
      grp.add(upperLid);

      // Subtle lower eyelid shell (lifts gently on smile)
      const lowerLid = new THREE.Mesh(
        new THREE.SphereGeometry(0.0256, 18, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
        limbSkinMat,
      );
      lowerLid.scale.set(1.12, 0.95, 0.94);
      lowerLid.rotation.x = 0.86;
      grp.add(lowerLid);

      // Delicate upper eyelash/eyeliner curve
      const lashCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.022, 0.002, 0.014),
        new THREE.Vector3(0, 0.011, 0.023),
        new THREE.Vector3(0.022, 0.003, 0.014),
      ]);
      const lash = new THREE.Mesh(new THREE.TubeGeometry(lashCurve, 12, 0.0024, 6, false), lashMat);
      grp.add(lash);

      // Expressive arched eyebrow
      const browCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-side * 0.022, 0.002, 0.004),
        new THREE.Vector3(0, 0.011, 0.008),
        new THREE.Vector3(side * 0.026, -0.002, -0.004),
      ]);
      const brow = new THREE.Mesh(new THREE.TubeGeometry(browCurve, 12, 0.004, 8, false), hairMat);
      brow.position.set(0, 0.036, 0.012);
      grp.add(brow);

      headGroup.add(grp);
      eyeTargets.push({ group: grp, pupil, upperLid, lowerLid, brow, side });
    }

    // -----------------------------------------------------------------------
    // Articulated Mouth, Cavity, Teeth, Tongue, Lips & Jaw Pivot (Lip-Sync!)
    // -----------------------------------------------------------------------
    const mouthAnchor = new THREE.Group();
    mouthAnchor.position.set(0, -0.068, 0.132);
    headGroup.add(mouthAnchor);

    // Warm dark mouth interior cavity
    const mouthCavity = new THREE.Mesh(
      new THREE.SphereGeometry(0.024, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x3a1414 }),
    );
    mouthCavity.scale.set(1.25, 0.5, 0.55);
    mouthCavity.position.set(0, -0.002, -0.006);
    mouthAnchor.add(mouthCavity);

    // Upper teeth arch (subtle ivory)
    const teethMat = new THREE.MeshStandardMaterial({ color: 0xf6f2e9, roughness: 0.25 });
    const upperTeeth = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.009, 0.012), teethMat);
    upperTeeth.position.set(0, 0.006, 0.005);
    mouthAnchor.add(upperTeeth);

    // Tongue inside oral cavity
    const tongue = new THREE.Mesh(
      new THREE.SphereGeometry(0.016, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xb54f56, roughness: 0.45 }),
    );
    tongue.scale.set(1.15, 0.42, 0.9);
    tongue.position.set(0, -0.011, 0.002);
    mouthAnchor.add(tongue);

    // Sculpted Upper Lip (with classic cupid's bow curve)
    const upperLipCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.032, -0.001, -0.006),
      new THREE.Vector3(-0.014, 0.007, 0.008),
      new THREE.Vector3(0, 0.0045, 0.011),
      new THREE.Vector3(0.014, 0.007, 0.008),
      new THREE.Vector3(0.032, -0.001, -0.006),
    ]);
    const upperLip = new THREE.Mesh(
      new THREE.TubeGeometry(upperLipCurve, 18, 0.0062, 10, false),
      lipMat,
    );
    upperLip.position.set(0, 0.004, 0.005);
    mouthAnchor.add(upperLip);

    // Articulated Jaw Group (lower lip + lower teeth + subtle chin skin move together!)
    const jawGroup = new THREE.Group();
    jawGroup.position.set(0, 0.015, -0.075); // natural hinge near ear/TMJ
    headGroup.add(jawGroup);

    const lowerLipCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.03, 0.001, -0.005),
      new THREE.Vector3(-0.013, -0.006, 0.009),
      new THREE.Vector3(0, -0.0075, 0.012),
      new THREE.Vector3(0.013, -0.006, 0.009),
      new THREE.Vector3(0.03, 0.001, -0.005),
    ]);
    const lowerLip = new THREE.Mesh(
      new THREE.TubeGeometry(lowerLipCurve, 18, 0.0072, 10, false),
      lipMat,
    );
    lowerLip.position.set(0, -0.088, 0.212);
    jawGroup.add(lowerLip);

    const lowerTeeth = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.007, 0.01), teethMat);
    lowerTeeth.position.set(0, -0.082, 0.207);
    jawGroup.add(lowerTeeth);

    // -----------------------------------------------------------------------
    // Articulated Arms, Gold Bangles & Hands (Pointer + Grade 5 Textbook)
    // -----------------------------------------------------------------------
    // Right arm (gesturing & pointing at blackboard)
    const rightShoulder = new THREE.Group();
    rightShoulder.position.set(0.22, 1.32, 0);
    const rightSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.048, 0.25, 16),
      garmentMat,
    );
    rightSleeve.position.y = -0.12;
    rightSleeve.castShadow = true;
    rightShoulder.add(rightSleeve);

    const rightElbow = new THREE.Group();
    rightElbow.position.set(0, -0.25, 0);
    const rightForearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.031, 0.26, 14),
      limbSkinMat,
    );
    rightForearm.position.y = -0.13;
    rightForearm.castShadow = true;
    rightElbow.add(rightForearm);
    // Gold bangles on right wrist
    for (let b = 0; b < 2; b++) {
      const bangle = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.005, 8, 18), goldMat);
      bangle.rotation.x = Math.PI / 2;
      bangle.position.y = -0.225 - b * 0.012;
      rightElbow.add(bangle);
    }
    const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 10), limbSkinMat);
    rightHand.scale.set(0.9, 1.2, 0.6);
    rightHand.position.set(0, -0.28, 0.01);
    rightElbow.add(rightHand);

    // Sleek wooden blackboard pointer held by right hand
    const pointer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0085, 0.0045, 0.72, 10),
      new THREE.MeshStandardMaterial({ color: 0xb46924, roughness: 0.42 }),
    );
    pointer.position.set(0.01, -0.34, 0.31);
    pointer.rotation.x = Math.PI / 2.08;
    pointer.castShadow = true;
    rightElbow.add(pointer);

    rightShoulder.add(rightElbow);
    torsoGroup.add(rightShoulder);

    // Left arm (holding blue Mathematics Made Easy textbook)
    const leftShoulder = new THREE.Group();
    leftShoulder.position.set(-0.22, 1.32, 0);
    const leftSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.048, 0.25, 16),
      garmentMat,
    );
    leftSleeve.position.y = -0.12;
    leftSleeve.castShadow = true;
    leftShoulder.add(leftSleeve);

    const leftElbow = new THREE.Group();
    leftElbow.position.set(0, -0.25, 0);
    const leftForearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.031, 0.24, 14),
      limbSkinMat,
    );
    leftForearm.position.y = -0.12;
    leftElbow.add(leftForearm);
    const leftBangle = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.005, 8, 18), goldMat);
    leftBangle.rotation.x = Math.PI / 2;
    leftBangle.position.y = -0.21;
    leftElbow.add(leftBangle);
    const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 10), limbSkinMat);
    leftHand.scale.set(0.9, 1.15, 0.6);
    leftHand.position.set(0, -0.26, 0.015);
    leftElbow.add(leftHand);

    const textbook = new THREE.Mesh(
      new THREE.BoxGeometry(0.21, 0.27, 0.034),
      new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.6 }),
    );
    textbook.position.set(0.04, -0.26, 0.12);
    textbook.rotation.set(-0.36, 0.22, 0.08);
    textbook.castShadow = true;
    leftElbow.add(textbook);

    leftShoulder.add(leftElbow);
    torsoGroup.add(leftShoulder);

    scene.add(teacher);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    // Natural randomized blink controller
    let nextBlinkAt = 2.4;
    let blinkProgress = -1;
    let smoothAmp = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      if (document.hidden) {
        if (isSoftwareGl) frameId = window.setTimeout(tick, 250);
        else frameId = requestAnimationFrame(tick);
        return;
      }
      const delta = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      const { expression: expr, isSpeaking: speaking, isWriting: writing, reducedMotion: rm } = stateRef.current;
      const motionScale = rm ? 0.14 : 1.0;

      // Update analog classroom clock to real local time
      const now = new Date();
      const sec = now.getSeconds() + now.getMilliseconds() / 1000;
      const min = now.getMinutes() + sec / 60;
      const hr = (now.getHours() % 12) + min / 60;
      secHandPivot.rotation.z = -(sec / 60) * Math.PI * 2;
      minHandPivot.rotation.z = -(min / 60) * Math.PI * 2;
      hourHandPivot.rotation.z = -(hr / 12) * Math.PI * 2;

      // Smooth damped camera preset transitions (cancelled on manual drag)
      if (presetRef.current.active) {
        const p = presetRef.current.pos;
        const tgt = presetRef.current.target;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, p.x, 5.5, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, p.y, 5.5, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, p.z, 5.5, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, tgt.x, 5.5, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, tgt.y, 5.5, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, tgt.z, 5.5, delta);
        if (camera.position.distanceTo(p) < 0.015 && controls.target.distanceTo(tgt) < 0.015) {
          presetRef.current.active = false;
        }
      }
      controls.update();

      // Gentle breathing & organic weight shift
      torsoGroup.position.y = Math.sin(t * 1.65) * 0.008 * motionScale;
      torsoGroup.rotation.z = Math.sin(t * 0.55) * 0.012 * motionScale;

      // Compute real-time lip-sync speech amplitude (Web Audio AnalyserNode or fallback cadence)
      let targetAmp = 0;
      if (speaking) {
        const live = speechLevelRef?.current ?? 0;
        if (live > 0.015) {
          targetAmp = THREE.MathUtils.clamp(live * 1.45, 0.04, 1.0);
        } else {
          // Natural syllable-cadence oscillator for browser Web Speech fallback
          const syll =
            Math.max(0, Math.sin(t * 13.5)) * 0.58 +
            Math.max(0, Math.sin(t * 8.1 + 1.2)) * 0.34;
          const pause = Math.sin(t * 2.1) > -0.68 ? 1 : 0.12;
          targetAmp = THREE.MathUtils.clamp(syll * pause, 0, 0.92);
        }
      }
      smoothAmp = THREE.MathUtils.damp(smoothAmp, targetAmp * motionScale, 18, delta);

      // Viseme-like rounding/spread modulation synchronized with speech
      const vowelWave = speaking ? Math.sin(t * 5.8) : 0;
      const smileBase =
        expr === 'celebrating'
          ? 0.95
          : expr === 'welcoming' || expr === 'encouraging'
            ? 0.65
            : 0.25;

      // Articulated Jaw rotation (opens downward naturally when speaking!)
      jawGroup.rotation.x = THREE.MathUtils.damp(
        jawGroup.rotation.x,
        smoothAmp * 0.19,
        20,
        delta,
      );

      // Upper & lower lips articulation (open + vowel spread/round + smile lift)
      const lipWidth = 1.0 + smileBase * 0.12 + vowelWave * smoothAmp * 0.11;
      upperLip.scale.x = THREE.MathUtils.damp(upperLip.scale.x, lipWidth, 16, delta);
      lowerLip.scale.x = THREE.MathUtils.damp(lowerLip.scale.x, lipWidth, 16, delta);
      upperLip.position.y = THREE.MathUtils.damp(
        upperLip.position.y,
        0.004 + smoothAmp * 0.007 + smileBase * 0.002,
        16,
        delta,
      );
      upperLip.rotation.z = smileBase * 0.012;

      // Inner mouth cavity depth & tongue motion follow speech amplitude
      mouthCavity.scale.y = THREE.MathUtils.damp(
        mouthCavity.scale.y,
        0.22 + smoothAmp * 0.95,
        20,
        delta,
      );
      mouthCavity.scale.x = THREE.MathUtils.damp(
        mouthCavity.scale.x,
        1.15 + smoothAmp * 0.15 + smileBase * 0.12,
        16,
        delta,
      );
      upperTeeth.visible = smoothAmp > 0.14 || smileBase > 0.5;
      lowerTeeth.visible = smoothAmp > 0.28;
      tongue.position.y = -0.011 + Math.sin(t * 9.5) * smoothAmp * 0.0045;
      tongue.visible = smoothAmp > 0.16;

      // Natural blinking (irregular intervals)
      if (t >= nextBlinkAt && blinkProgress < 0) {
        blinkProgress = 0;
        nextBlinkAt = t + 2.6 + (Math.abs(Math.sin(t * 3.7)) * 2.2);
      }
      let lidClose = 0;
      if (blinkProgress >= 0) {
        blinkProgress += delta * 7.2;
        if (blinkProgress >= Math.PI) {
          blinkProgress = -1;
          lidClose = 0;
        } else {
          lidClose = Math.sin(blinkProgress);
        }
      }

      // Eye look saccades (glances toward blackboard when pointing, warm eye contact otherwise)
      const lookX =
        expr === 'pointing'
          ? 0.0045
          : Math.sin(t * 0.7) * 0.0018 * motionScale;
      const lookY =
        expr === 'pointing'
          ? 0.0015
          : Math.cos(t * 0.55) * 0.0012 * motionScale;

      // Eyebrow expression lift/tilt
      const targetBrowY =
        expr === 'celebrating'
          ? 0.044
          : expr === 'welcoming'
            ? 0.041
            : expr === 'encouraging'
              ? 0.039
              : 0.036 + smoothAmp * 0.004;

      for (const eye of eyeTargets) {
        eye.pupil.position.x = THREE.MathUtils.damp(eye.pupil.position.x, lookX, 8, delta);
        eye.pupil.position.y = THREE.MathUtils.damp(eye.pupil.position.y, lookY, 8, delta);
        eye.upperLid.rotation.x = THREE.MathUtils.lerp(-0.92, -0.02, lidClose);
        // Subtle smiling lower-lid squint
        eye.lowerLid.rotation.x = THREE.MathUtils.damp(
          eye.lowerLid.rotation.x,
          0.86 - smileBase * 0.14 - lidClose * 0.18,
          10,
          delta,
        );
        eye.brow.position.y = THREE.MathUtils.damp(eye.brow.position.y, targetBrowY, 9, delta);
        const browTilt =
          expr === 'encouraging'
            ? eye.side * 0.08
            : expr === 'explaining'
              ? -eye.side * 0.04
              : 0;
        eye.brow.rotation.z = THREE.MathUtils.damp(eye.brow.rotation.z, browTilt, 8, delta);
      }

      // Expressive head nods & turns (looks toward board when writing)
      const targetHeadY = writing
        ? -0.34
        : expr === 'pointing'
          ? -0.24
          : expr === 'welcoming'
            ? 0.06
            : Math.sin(t * 0.72) * 0.06 * motionScale;
      const targetHeadX = speaking
        ? (-0.015 + Math.sin(t * 4.6) * 0.025 + smoothAmp * 0.03) * motionScale
        : Math.sin(t * 1.1) * 0.014 * motionScale;
      const targetHeadZ = speaking ? Math.sin(t * 2.2) * 0.032 * motionScale : 0;

      headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, targetHeadY, 4.5, delta);
      headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, targetHeadX, 6.0, delta);
      headGroup.rotation.z = THREE.MathUtils.damp(headGroup.rotation.z, targetHeadZ, 5.0, delta);

      // Articulated arm & elbow gestures
      let rsZ = 0.22;
      let rsX = -0.28;
      let reX = -0.58;
      let lsZ = -0.14;
      let leX = -0.82;

      if (writing) {
        // Chalk writing strokes across the blackboard
        rsZ = 0.68 + Math.sin(t * 6.4) * 0.16 * motionScale;
        rsX = -1.08 + Math.cos(t * 9.2) * 0.09 * motionScale;
        reX = -0.44 + Math.sin(t * 11.5) * 0.12 * motionScale;
      } else if (expr === 'pointing') {
        rsZ = 0.56;
        rsX = -0.92;
        reX = -0.35 + Math.sin(t * 2.8) * 0.06 * motionScale;
      } else if (expr === 'celebrating') {
        rsZ = 1.48 + Math.sin(t * 5.2) * 0.14 * motionScale;
        rsX = -0.35;
        reX = -0.4;
        lsZ = -1.18 - Math.sin(t * 5.2) * 0.12 * motionScale;
        leX = -0.52;
      } else if (expr === 'welcoming') {
        rsZ = 0.88 + Math.sin(t * 3.8) * 0.16 * motionScale;
        rsX = -0.42;
        reX = -0.68;
      } else if (expr === 'explaining') {
        rsZ = 0.42 + Math.sin(t * 2.2) * 0.09 * motionScale;
        rsX = -0.64 + smoothAmp * 0.12;
        reX = -0.62 - Math.sin(t * 2.9) * 0.08 * motionScale;
      } else if (expr === 'encouraging') {
        rsZ = 0.34;
        rsX = -0.48;
        reX = -0.78 + Math.sin(t * 2.2) * 0.06 * motionScale;
      }

      rightShoulder.rotation.z = THREE.MathUtils.damp(rightShoulder.rotation.z, rsZ, 5, delta);
      rightShoulder.rotation.x = THREE.MathUtils.damp(rightShoulder.rotation.x, rsX, 5, delta);
      rightElbow.rotation.x = THREE.MathUtils.damp(rightElbow.rotation.x, reX, 5.5, delta);
      leftShoulder.rotation.z = THREE.MathUtils.damp(leftShoulder.rotation.z, lsZ, 5, delta);
      leftElbow.rotation.x = THREE.MathUtils.damp(leftElbow.rotation.x, leX, 5, delta);

      // Rotating math solids on desk
      cubeSolid.rotation.y += delta * 0.4 * motionScale;
      pyramidSolid.rotation.y -= delta * 0.32 * motionScale;

      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    const handleResize = () => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth, 260);
      const h = Math.max(container.clientHeight, 200);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    if (ro && container) ro.observe(container);

    tick();

    return () => {
      disposed = true;
      window.removeEventListener('resize', handleResize);
      ro?.disconnect();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.dispose();
      disposableTextures.forEach((t) => t.dispose());
      renderer.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material?.dispose();
        }
      });
    };
    // Scene initializes once per mount; dynamic updates go through refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className={
        containerClassName ??
        'relative w-full h-[360px] sm:h-[420px] lg:h-[460px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#EFE9DF]'
      }
    >
      <div ref={mountRef} className="w-full h-full" />

      {/* Minimal top-left static teacher badge */}
      <div className="absolute top-3 left-3 px-3 py-1 rounded-lg bg-[#0F172A]/80 text-white text-xs font-medium flex items-center gap-2 pointer-events-none">
        <span>{teacherName}</span>
        <span aria-hidden="true">·</span>
        <span className="capitalize">{isWriting ? 'Writing on Board' : expression}</span>
      </div>

      {/* Top-right Full Screen Blackboard button */}
      {onExpandBoard && (
        <button
          type="button"
          onClick={onExpandBoard}
          className="absolute top-3 right-3 px-3 py-1 rounded-lg bg-[#143E3B]/90 border border-amber-300/60 text-amber-200 text-xs font-semibold hover:bg-[#143E3B] transition-colors shadow-sm"
        >
          Full Screen Board
        </button>
      )}

      {/* Collapsible bottom cinema camera dock (no backdrop-blur over WebGL) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1">
        <button
          type="button"
          onClick={() => setHudOpen((v) => !v)}
          className="px-2.5 py-0.5 rounded-md bg-[#0F172A]/75 text-white text-[11px] font-medium hover:bg-[#0F172A]/90 transition-colors"
        >
          {hudOpen ? '▾ Hide View' : '▴ Camera Views'}
        </button>
        {hudOpen && (
          <div className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#0F172A]/85 text-white">
            {(
              [
                ['classroom', 'Classroom'],
                ['face', 'Teacher Face'],
                ['board', 'Blackboard'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => selectPreset(key)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  cameraPreset === key
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-200 hover:bg-white/15'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
