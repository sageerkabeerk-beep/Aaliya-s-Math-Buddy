import type { DefinitionItem, WorkedExample } from '../types.ts';
import { getSubjectLanguage, isMathSubject } from './subjects.ts';

export type BlackboardVisualKind =
  | 'place_value'
  | 'roman'
  | 'addition'
  | 'multiplication'
  | 'division'
  | 'fractions'
  | 'decimals'
  | 'percentage'
  | 'money'
  | 'measurement'
  | 'time'
  | 'temperature'
  | 'geometry'
  | 'area_volume'
  | 'symmetry'
  | 'data'
  | 'science_plant'
  | 'science_force'
  | 'language'
  | 'concept';

export interface BlackboardVisualSpec {
  kind: BlackboardVisualKind;
  title: string;
  subtitle: string;
  caption: string;
  // Optional numeric / domain payloads used by both SVG & 3D Canvas chalk renderers
  fraction?: { num: number; den: number; label?: string };
  operation?: { op: '+' | '-' | '×' | '÷'; a: number; b: number; result: number };
  arrayGrid?: { rows: number; cols: number; total: number };
  placeValueDigits?: string;
  roman?: { num: number; roman: string; breakdown: string[] };
  percent?: number;
  decimal?: { value: string; tenths: number; hundredths: number };
  money?: { items: Array<{ label: string; amount: number }>; total: number };
  measurement?: { liters: number; ml: number; unitLabel: string };
  clock?: { hour: number; minute: number; label: string };
  temperature?: { celsius: number; fahrenheit: number };
  geometry?: { shape: 'angle' | 'circle'; angleDeg: number; radius: number };
  areaVolume?: { length: number; breadth: number; height?: number };
  symmetry?: { pattern: number[]; step: number };
  bars?: Array<{ label: string; value: number }>;
  language?: { scriptName: string; featuredWord: string; glyphs: string[]; notes: string[] };
  science?: { topic: 'plant' | 'force'; labels: string[] };
  conceptNodes?: string[];
}

export interface BuildVisualInput {
  subject?: string;
  chapterNumber?: number;
  chapterTitle: string;
  visualMode?: string;
  blackboardLines?: string[];
  latestTeacherNote?: string;
  workedExamples?: WorkedExample[];
  keyDefinitions?: DefinitionItem[];
}

function toRomanString(num: number): { roman: string; breakdown: string[] } {
  const map: Array<[number, string]> = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let rem = Math.max(1, Math.min(3999, Math.round(num)));
  let roman = '';
  const breakdown: string[] = [];
  for (const [v, sym] of map) {
    while (rem >= v) {
      roman += sym;
      breakdown.push(`${sym}=${v}`);
      rem -= v;
    }
  }
  return { roman, breakdown };
}

function formatIndianNumber(n: number): string {
  return Math.round(n).toLocaleString('en-IN');
}

export function buildBlackboardVisualSpec(input: BuildVisualInput): BlackboardVisualSpec {
  const {
    subject = 'Mathematics',
    chapterNumber = 1,
    chapterTitle,
    visualMode = 'numbers',
    blackboardLines = [],
    latestTeacherNote = '',
    workedExamples = [],
    keyDefinitions = [],
  } = input;

  const combinedText = [
    ...blackboardLines,
    latestTeacherNote,
    workedExamples[0]?.problem ?? '',
    workedExamples[0]?.steps.join(' ') ?? '',
  ]
    .join(' ')
    .trim();

  const subjectLang = getSubjectLanguage(subject);
  if (subjectLang) {
    const nonAsciiMatches =
      [...blackboardLines, latestTeacherNote]
        .join(' ')
        .match(/[\u0900-\u0D7F][\u0900-\u0D7F\u200C\u200D]{1,18}/g) ?? [];
    const uniqueWords = Array.from(new Set(nonAsciiMatches)).slice(0, 4);
    const featuredWord = uniqueWords[0] || chapterTitle.split('(')[0]?.trim() || subjectLang.nativeName;
    const glyphs = Array.from(featuredWord).filter((ch) => !/\s/.test(ch)).slice(0, 6);
    return {
      kind: 'language',
      title: `${subjectLang.nativeName} Chalk Board`,
      subtitle: chapterTitle,
      caption: blackboardLines[0] || `Reading & script practice in ${subjectLang.englishName}`,
      language: {
        scriptName: subjectLang.scriptName,
        featuredWord,
        glyphs: glyphs.length > 0 ? glyphs : ['അ', 'ആ', 'ഇ', 'ഈ'],
        notes:
          uniqueWords.length > 0
            ? uniqueWords
            : blackboardLines.slice(0, 3),
      },
    };
  }

  if (!isMathSubject(subject) || visualMode === 'concept') {
    const lowerAll = `${chapterTitle} ${combinedText}`.toLowerCase();
    if (/plant|leaf|leaves|root|stem|flower|photosynthesis|chlorophyll|seed/.test(lowerAll)) {
      return {
        kind: 'science_plant',
        title: 'Photosynthesis & Plant Parts',
        subtitle: chapterTitle,
        caption: 'Sunlight + Water + CO₂ → Food (Glucose) + Oxygen',
        science: {
          topic: 'plant',
          labels: ['Sunlight', 'Leaf (Food)', 'Stem', 'Roots (Water)'],
        },
      };
    }
    if (/force|work|machine|lever|pulley|ramp|inclined|fulcrum|load|effort/.test(lowerAll)) {
      return {
        kind: 'science_force',
        title: 'Force & Simple Lever',
        subtitle: chapterTitle,
        caption: 'Effort × Distance balances Load around the Fulcrum',
        science: {
          topic: 'force',
          labels: ['Effort', 'Fulcrum', 'Load'],
        },
      };
    }
    const nodes =
      blackboardLines.length >= 2
        ? blackboardLines.slice(0, 4)
        : keyDefinitions.length > 0
          ? keyDefinitions.slice(0, 4).map((d) => d.term)
          : [chapterTitle, 'Key Idea', 'Real-Life Example', 'Summary'];
    return {
      kind: 'concept',
      title: 'Concept Map',
      subtitle: chapterTitle,
      caption: nodes[0] || chapterTitle,
      conceptNodes: nodes,
    };
  }

  // Mathematics: extract live patterns from teacher's blackboard lines & speech first!
  const fractionMatch = combinedText.match(/\b([1-9]\d?)\s*\/\s*([2-9]|1[0-2])\b/);
  const percentMatch = combinedText.match(/\b(\d{1,3})\s*%/);
  const angleMatch = combinedText.match(/\b(\d{2,3})\s*°/);
  const multMatch = combinedText.match(/\b(\d{1,2})\s*[×x*]\s*(\d{1,2})\b/);
  const addMatch = combinedText.match(/\b(\d{2,5})\s*\+\s*(\d{2,5})\b/);
  const subMatch = combinedText.match(/\b(\d{2,5})\s*[-−]\s*(\d{2,5})\b/);
  const tempMatch = combinedText.match(/\b(-?\d{1,3})\s*°\s*([CF])\b/i);
  const timeMatch = combinedText.match(/\b(1[0-2]|0?[1-9]):([0-5]\d)\b/);
  const decimalMatch = combinedText.match(/\b(\d{1,3}\.\d{1,2})\b/);
  const romanExplicit = combinedText.match(/\b(\d{1,4})\b/);

  // Explicit mode/chapter routing enhanced with live parsed values
  if (visualMode === 'fractions' || (fractionMatch && visualMode !== 'decimals')) {
    const den = fractionMatch ? Math.max(2, Math.min(12, Number(fractionMatch[2]))) : 8;
    const num = fractionMatch ? Math.max(1, Math.min(den, Number(fractionMatch[1]))) : 3;
    return {
      kind: 'fractions',
      title: `Fraction Model: ${num}/${den}`,
      subtitle: `${num} shaded out of ${den} equal parts`,
      caption: `Numerator = ${num} (parts taken) · Denominator = ${den} (total equal parts)`,
      fraction: { num, den },
    };
  }

  if (visualMode === 'percentage' || (percentMatch && visualMode !== 'decimals')) {
    const pct = Math.max(5, Math.min(100, Number(percentMatch?.[1] ?? 35)));
    return {
      kind: 'percentage',
      title: `${pct}% = ${pct}/100`,
      subtitle: '10 × 10 Hundred Grid',
      caption: `${pct} out of 100 equal squares shaded (${(pct / 100).toFixed(2)})`,
      percent: pct,
    };
  }

  if (visualMode === 'decimals' || (decimalMatch && chapterNumber === 7)) {
    const val = decimalMatch?.[1] ?? '0.45';
    const [, frac = '45'] = val.split('.');
    const padded = frac.padEnd(2, '0').slice(0, 2);
    const hundredths = Number(padded);
    return {
      kind: 'decimals',
      title: `Decimal Place Grid: ${val}`,
      subtitle: `${padded[0]} tenths + ${padded[1]} hundredths`,
      caption: `${val} = ${Number(padded[0])}/10 + ${Number(padded[1])}/100`,
      decimal: { value: val, tenths: Number(padded[0]), hundredths },
    };
  }

  if (chapterNumber === 2 || /roman/i.test(chapterTitle)) {
    const n = romanExplicit ? Math.max(1, Math.min(1999, Number(romanExplicit[1]))) : 146;
    const r = toRomanString(n);
    return {
      kind: 'roman',
      title: `Roman Numerals: ${n} = ${r.roman}`,
      subtitle: 'Symbol Addition & Subtraction',
      caption: r.breakdown.join(' + '),
      roman: { num: n, roman: r.roman, breakdown: r.breakdown.slice(0, 6) },
    };
  }

  if (chapterNumber === 5 || /factor|multiple|hcf|lcm/i.test(chapterTitle)) {
    const a = multMatch ? Math.max(2, Math.min(8, Number(multMatch[1]))) : 4;
    const b = multMatch ? Math.max(2, Math.min(9, Number(multMatch[2]))) : 6;
    return {
      kind: 'multiplication',
      title: `Factor & Array Grid: ${a} × ${b} = ${a * b}`,
      subtitle: `${a} and ${b} are factors of ${a * b}`,
      caption: `${a} rows of ${b} chalk dots = ${a * b} total`,
      arrayGrid: { rows: a, cols: b, total: a * b },
    };
  }

  if (visualMode === 'numbers' || chapterNumber === 1) {
    const bigNumMatch = combinedText.replace(/,/g, '').match(/\b(\d{5,8})\b/);
    const digits = (bigNumMatch?.[1] ?? '2457175').padStart(7, '0').slice(-7);
    return {
      kind: 'place_value',
      title: `Indian Place Value: ${formatIndianNumber(Number(digits))}`,
      subtitle: 'Lakhs | Thousands | Ones Periods',
      caption: 'Grouped 3-2-2 from right to left in Indian system',
      placeValueDigits: digits,
    };
  }

  if (visualMode === 'addition' || addMatch || subMatch) {
    if (subMatch && (!addMatch || combinedText.includes('-'))) {
      const x = Number(subMatch[1]);
      const y = Number(subMatch[2]);
      const a = Math.max(x, y);
      const b = Math.min(x, y);
      return {
        kind: 'addition',
        title: `Column Subtraction: ${a} − ${b}`,
        subtitle: 'Align Ones, Tens, Hundreds columns',
        caption: `${a} − ${b} = ${a - b}`,
        operation: { op: '-', a, b, result: a - b },
      };
    }
    const a = Number(addMatch?.[1] ?? 458);
    const b = Number(addMatch?.[2] ?? 275);
    return {
      kind: 'addition',
      title: `Column Addition: ${a} + ${b}`,
      subtitle: 'Add right-to-left with regrouping',
      caption: `${a} + ${b} = ${a + b}`,
      operation: { op: '+', a, b, result: a + b },
    };
  }

  if (visualMode === 'multiplication' || visualMode === 'division') {
    const rows = multMatch ? Math.max(2, Math.min(7, Number(multMatch[1]))) : 4;
    const cols = multMatch ? Math.max(2, Math.min(8, Number(multMatch[2]))) : 5;
    return {
      kind: 'multiplication',
      title: `Array Model: ${rows} × ${cols} = ${rows * cols}`,
      subtitle: `${rows} equal rows of ${cols}`,
      caption: `Also shows ${rows * cols} ÷ ${rows} = ${cols}`,
      arrayGrid: { rows, cols, total: rows * cols },
    };
  }

  if (visualMode === 'money') {
    const items = [
      { label: 'Notebooks (3)', amount: 180 },
      { label: 'Geometry Box', amount: 140 },
      { label: 'Pen Set', amount: 80 },
    ];
    return {
      kind: 'money',
      title: 'Cash Memo & Unitary Bar',
      subtitle: 'Rate × Quantity = Cost',
      caption: 'Total Bill = ₹400 · Change from ₹500 = ₹100',
      money: { items, total: 400 },
    };
  }

  if (visualMode === 'measurement') {
    return {
      kind: 'measurement',
      title: 'Metric Beaker & Scale',
      subtitle: '1 Litre = 1,000 mL · 1 m = 100 cm',
      caption: '2.25 L = 2,250 mL (2 L + 250 mL)',
      measurement: { liters: 2.25, ml: 2250, unitLabel: 'Litres → mL' },
    };
  }

  if (chapterNumber === 13 || tempMatch || /temperature|celsius|fahrenheit/i.test(chapterTitle)) {
    const c = tempMatch ? Number(tempMatch[1]) : 35;
    const f = Math.round((c * 9) / 5 + 32);
    return {
      kind: 'temperature',
      title: `Thermometer Scale: ${c}°C = ${f}°F`,
      subtitle: '°F = (°C × 9/5) + 32',
      caption: `Water freezes at 0°C (32°F) and boils at 100°C (212°F)`,
      temperature: { celsius: c, fahrenheit: f },
    };
  }

  if (visualMode === 'time') {
    const h = timeMatch ? Number(timeMatch[1]) : 3;
    const m = timeMatch ? Number(timeMatch[2]) : 15;
    return {
      kind: 'time',
      title: `Clock Reading: ${h}:${String(m).padStart(2, '0')}`,
      subtitle: 'Hour hand & Minute hand positions',
      caption: `1 hour = 60 minutes · Minute hand moves 6° per minute`,
      clock: { hour: h, minute: m, label: `${h}:${String(m).padStart(2, '0')}` },
    };
  }

  if (visualMode === 'geometry') {
    const deg = angleMatch ? Math.max(15, Math.min(175, Number(angleMatch[1]))) : 60;
    const isCircle = /circle|radius|diameter/i.test(combinedText);
    return {
      kind: 'geometry',
      title: isCircle ? 'Circle: Radius & Diameter' : `Angle Diagram: ${deg}°`,
      subtitle: isCircle
        ? 'Diameter = 2 × Radius'
        : deg < 90
          ? 'Acute Angle (< 90°)'
          : deg === 90
            ? 'Right Angle (90°)'
            : 'Obtuse Angle (> 90°)',
      caption: isCircle
        ? 'If Radius r = 4 cm, Diameter d = 8 cm'
        : `Measure from baseline ray 0° up to ${deg}°`,
      geometry: { shape: isCircle ? 'circle' : 'angle', angleDeg: deg, radius: 4 },
    };
  }

  if (visualMode === 'area_volume') {
    const l = multMatch ? Math.max(3, Math.min(10, Number(multMatch[1]))) : 6;
    const b = multMatch ? Math.max(2, Math.min(7, Number(multMatch[2]))) : 4;
    return {
      kind: 'area_volume',
      title: `Rectangle Grid: ${l} cm × ${b} cm`,
      subtitle: `Area = ${l * b} sq cm · Perimeter = ${2 * (l + b)} cm`,
      caption: `Count ${l * b} unit squares inside; boundary = 2 × (${l} + ${b})`,
      areaVolume: { length: l, breadth: b },
    };
  }

  if (visualMode === 'symmetry') {
    return {
      kind: 'symmetry',
      title: 'Mirror Symmetry & Pattern',
      subtitle: 'Line of Symmetry splits equal halves',
      caption: 'Number pattern rule: 5 → 11 → 17 → 23 (+6 each step)',
      symmetry: { pattern: [5, 11, 17, 23, 29], step: 6 },
    };
  }

  if (visualMode === 'data') {
    return {
      kind: 'data',
      title: 'Survey Bar Graph',
      subtitle: 'Comparing quantities visually',
      caption: 'Mango (18) is tallest · Banana (14) · Apple (10) · Guava (8)',
      bars: [
        { label: 'Mango', value: 18 },
        { label: 'Banana', value: 14 },
        { label: 'Apple', value: 10 },
        { label: 'Guava', value: 8 },
      ],
    };
  }

  return {
    kind: 'concept',
    title: 'Key Visual Summary',
    subtitle: chapterTitle,
    caption: blackboardLines[0] || chapterTitle,
    conceptNodes: blackboardLines.length > 0 ? blackboardLines.slice(0, 4) : [chapterTitle],
  };
}

/**
 * Draws a crisp chalk visual diagram directly onto the 3D blackboard CanvasTexture.
 */
export function drawCanvasBlackboardVisual(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  spec: BlackboardVisualSpec,
) {
  ctx.save();

  // Subtle chalk frame around visual area
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, w, h);

  // Header label
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 17px "DM Sans", sans-serif';
  ctx.fillText(spec.title, x + 14, y + 26, w - 28);

  ctx.fillStyle = 'rgba(241, 245, 249, 0.72)';
  ctx.font = '13px "JetBrains Mono", monospace';
  ctx.fillText(spec.subtitle, x + 14, y + 46, w - 28);

  const cx = x + w / 2;
  const cy = y + h / 2 + 14;

  switch (spec.kind) {
    case 'fractions': {
      const { num, den } = spec.fraction ?? { num: 3, den: 8 };
      const radius = Math.min(w, h) * 0.25;
      const pieCx = x + w * 0.34;
      const pieCy = cy + 4;
      for (let i = 0; i < den; i++) {
        const a0 = (i / den) * Math.PI * 2 - Math.PI / 2;
        const a1 = ((i + 1) / den) * Math.PI * 2 - Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(pieCx, pieCy);
        ctx.arc(pieCx, pieCy, radius, a0, a1);
        ctx.closePath();
        ctx.fillStyle = i < num ? 'rgba(94, 234, 212, 0.45)' : 'rgba(255, 255, 255, 0.06)';
        ctx.fill();
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      // Fraction stack on right
      const fx = x + w * 0.74;
      ctx.fillStyle = '#5eead4';
      ctx.font = 'bold 34px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(String(num), fx, cy - 10);
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(fx - 26, cy);
      ctx.lineTo(fx + 26, cy);
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(String(den), fx, cy + 34);
      ctx.textAlign = 'left';
      break;
    }

    case 'percentage':
    case 'decimals': {
      const filled =
        spec.kind === 'percentage'
          ? spec.percent ?? 35
          : spec.decimal?.hundredths ?? 45;
      const cell = Math.min((w - 50) / 10, (h - 90) / 10, 18);
      const gx = cx - cell * 5;
      const gy = y + 66;
      for (let r = 0; r < 10; r++) {
        for (let c = 0; c < 10; c++) {
          const idx = r * 10 + c;
          ctx.fillStyle = idx < filled ? 'rgba(252, 211, 77, 0.6)' : 'rgba(255, 255, 255, 0.06)';
          ctx.fillRect(gx + c * cell, gy + r * cell, cell - 2, cell - 2);
        }
      }
      break;
    }

    case 'addition': {
      const op = spec.operation ?? { op: '+', a: 458, b: 275, result: 733 };
      ctx.textAlign = 'right';
      ctx.font = 'bold 28px "JetBrains Mono", monospace';
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(String(op.a), cx + 70, y + 104);
      ctx.fillStyle = '#fde68a';
      ctx.fillText(`${op.op} ${op.b}`, cx + 70, y + 142);
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx - 75, y + 154);
      ctx.lineTo(cx + 76, y + 154);
      ctx.stroke();
      ctx.fillStyle = '#5eead4';
      ctx.fillText(String(op.result), cx + 70, y + 190);
      ctx.textAlign = 'left';
      break;
    }

    case 'multiplication':
    case 'division': {
      const { rows, cols } = spec.arrayGrid ?? { rows: 4, cols: 5 };
      const gapX = Math.min(28, (w - 60) / Math.max(cols, 1));
      const gapY = Math.min(26, (h - 105) / Math.max(rows, 1));
      const startX = cx - ((cols - 1) * gapX) / 2;
      const startY = y + 84;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          ctx.beginPath();
          ctx.arc(startX + c * gapX, startY + r * gapY, 6, 0, Math.PI * 2);
          ctx.fillStyle = r % 2 === 0 ? '#5eead4' : '#fde68a';
          ctx.fill();
        }
      }
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 18px "JetBrains Mono", monospace';
      ctx.fillText(`${rows} × ${cols} = ${rows * cols}`, cx, y + h - 22);
      ctx.textAlign = 'left';
      break;
    }

    case 'place_value': {
      const digits = (spec.placeValueDigits ?? '2457175').split('');
      const labels = ['TL', 'L', 'TTh', 'Th', 'H', 'T', 'O'];
      const bw = Math.min(44, (w - 36) / 7);
      const bx0 = cx - (bw * 7) / 2;
      digits.forEach((d, idx) => {
        const bx = bx0 + idx * bw;
        ctx.strokeStyle = 'rgba(255,255,255,0.4)';
        ctx.strokeRect(bx, y + 78, bw - 3, 74);
        ctx.fillStyle = '#fde68a';
        ctx.font = 'bold 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(labels[idx] ?? '', bx + (bw - 3) / 2, y + 98);
        ctx.fillStyle = '#5eead4';
        ctx.font = 'bold 24px "JetBrains Mono", monospace';
        ctx.fillText(d, bx + (bw - 3) / 2, y + 134);
      });
      ctx.textAlign = 'left';
      break;
    }

    case 'geometry': {
      const geom = spec.geometry ?? { shape: 'angle', angleDeg: 60, radius: 4 };
      if (geom.shape === 'circle') {
        const r = Math.min(w, h) * 0.27;
        ctx.strokeStyle = '#5eead4';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy + 6, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#fde68a';
        ctx.beginPath();
        ctx.moveTo(cx - r, cy + 6);
        ctx.lineTo(cx + r, cy + 6);
        ctx.stroke();
        ctx.fillStyle = '#fde68a';
        ctx.font = '14px "JetBrains Mono", monospace';
        ctx.fillText(`d = 2r`, cx - 22, cy - 4);
      } else {
        const vx = x + 55;
        const vy = y + h - 42;
        const len = Math.min(w - 110, 175);
        const rad = (geom.angleDeg * Math.PI) / 180;
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(vx, vy);
        ctx.lineTo(vx + len, vy);
        ctx.moveTo(vx, vy);
        ctx.lineTo(vx + Math.cos(rad) * len, vy - Math.sin(rad) * len);
        ctx.stroke();
        ctx.strokeStyle = '#5eead4';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(vx, vy, 46, -rad, 0);
        ctx.stroke();
        ctx.fillStyle = '#fde68a';
        ctx.font = 'bold 18px "JetBrains Mono", monospace';
        ctx.fillText(`${geom.angleDeg}°`, vx + 56, vy - 18);
      }
      break;
    }

    case 'area_volume': {
      const { length, breadth } = spec.areaVolume ?? { length: 6, breadth: 4 };
      const cell = Math.min((w - 80) / length, (h - 110) / breadth, 28);
      const rx = cx - (length * cell) / 2;
      const ry = y + 72;
      for (let r = 0; r < breadth; r++) {
        for (let c = 0; c < length; c++) {
          ctx.strokeStyle = 'rgba(94, 234, 212, 0.5)';
          ctx.strokeRect(rx + c * cell, ry + r * cell, cell, cell);
        }
      }
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(rx, ry, length * cell, breadth * cell);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '14px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${length} × ${breadth} = ${length * breadth} sq units`, cx, ry + breadth * cell + 24);
      ctx.textAlign = 'left';
      break;
    }

    case 'time': {
      const { hour, minute } = spec.clock ?? { hour: 3, minute: 15 };
      const r = Math.min(w, h) * 0.27;
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy + 4, r, 0, Math.PI * 2);
      ctx.stroke();
      const minAng = (minute / 60) * Math.PI * 2 - Math.PI / 2;
      const hrAng = (((hour % 12) + minute / 60) / 12) * Math.PI * 2 - Math.PI / 2;
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy + 4);
      ctx.lineTo(cx + Math.cos(hrAng) * (r * 0.55), cy + 4 + Math.sin(hrAng) * (r * 0.55));
      ctx.stroke();
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy + 4);
      ctx.lineTo(cx + Math.cos(minAng) * (r * 0.8), cy + 4 + Math.sin(minAng) * (r * 0.8));
      ctx.stroke();
      break;
    }

    case 'data': {
      const bars = spec.bars ?? [
        { label: 'A', value: 18 },
        { label: 'B', value: 14 },
        { label: 'C', value: 10 },
        { label: 'D', value: 8 },
      ];
      const maxVal = Math.max(...bars.map((b) => b.value), 1);
      const baseY = y + h - 38;
      const maxH = h - 108;
      const barW = Math.min(40, (w - 80) / bars.length - 12);
      bars.forEach((b, i) => {
        const bx = x + 40 + i * (barW + 14);
        const bh = (b.value / maxVal) * maxH;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(94, 234, 212, 0.65)' : 'rgba(253, 230, 138, 0.65)';
        ctx.fillRect(bx, baseY - bh, barW, bh);
        ctx.fillStyle = '#f8fafc';
        ctx.font = '12px "DM Sans", sans-serif';
        ctx.fillText(b.label.slice(0, 5), bx, baseY + 16);
      });
      break;
    }

    case 'science_plant': {
      const stemX = cx;
      const stemTop = y + 84;
      const stemBot = y + h - 32;
      ctx.strokeStyle = '#86efac';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(stemX, stemBot);
      ctx.lineTo(stemX, stemTop);
      ctx.stroke();
      // Leaves
      ctx.fillStyle = 'rgba(134, 239, 172, 0.45)';
      ctx.beginPath();
      ctx.ellipse(stemX - 34, cy, 28, 12, -0.35, 0, Math.PI * 2);
      ctx.ellipse(stemX + 34, cy + 12, 28, 12, 0.35, 0, Math.PI * 2);
      ctx.fill();
      // Sun
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(x + 48, y + 84, 18, 0, Math.PI * 2);
      ctx.fill();
      // Flower top
      ctx.strokeStyle = '#fda4af';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(stemX, stemTop - 10, 16, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'language': {
      const word = spec.language?.featuredWord ?? 'അക്ഷരം';
      ctx.strokeStyle = 'rgba(94, 234, 212, 0.4)';
      ctx.strokeRect(x + 28, y + 76, w - 56, h - 110);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 34px "DM Sans", sans-serif';
      ctx.fillText(word, cx, cy + 8, w - 70);
      ctx.fillStyle = '#5eead4';
      ctx.font = '15px "DM Sans", sans-serif';
      ctx.fillText(spec.language?.scriptName ?? '', cx, cy + 44, w - 70);
      ctx.textAlign = 'left';
      break;
    }

    default: {
      const nodes = (spec.conceptNodes ?? [spec.caption]).slice(0, 3);
      nodes.forEach((node, i) => {
        const ny = y + 80 + i * 52;
        ctx.strokeStyle = 'rgba(94, 234, 212, 0.5)';
        ctx.strokeRect(x + 24, ny, w - 48, 38);
        ctx.fillStyle = '#f8fafc';
        ctx.font = '15px "DM Sans", sans-serif';
        ctx.fillText(node, x + 36, ny + 24, w - 72);
      });
      break;
    }
  }

  ctx.restore();
}
