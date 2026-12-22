import { useEffect, useState } from 'react';
import { Box, ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react';
import { isMathSubject } from '../lib/subjects.ts';
import {
  GENERATED_IMAGES,
  type DefinitionItem,
  type WorkedExample,
} from '../types.ts';
import {
  get3DThemeLabel,
  resolve3DTheme,
  VideoLesson3DStage,
} from './VideoLesson3DStage.tsx';

interface VisualDemoPanelProps {
  subject?: string;
  visualMode: string;
  chapterTitle: string;
  chapterNumber?: number;
  summary?: string;
  learningObjectives?: string[];
  keyDefinitions?: DefinitionItem[];
  workedExamples?: WorkedExample[];
  reducedMotion?: boolean;
}

const ROMAN_MAP: Array<[number, string]> = [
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

function toRomanParts(num: number): { roman: string; parts: Array<{ val: number; sym: string; isSub: boolean }> } {
  let remaining = Math.max(1, Math.min(1000, Math.round(num)));
  let roman = '';
  const parts: Array<{ val: number; sym: string; isSub: boolean }> = [];
  for (const [val, sym] of ROMAN_MAP) {
    while (remaining >= val) {
      roman += sym;
      parts.push({ val, sym, isSub: sym.length === 2 });
      remaining -= val;
    }
  }
  return { roman, parts };
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

function formatIndian(n: number): string {
  return Math.round(n).toLocaleString('en-IN');
}

function formatIntl(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

export function VisualDemoPanel({
  subject = 'Mathematics',
  visualMode,
  chapterTitle,
  chapterNumber,
  summary = '',
  learningObjectives = [],
  keyDefinitions = [],
  workedExamples = [],
  reducedMotion = false,
}: VisualDemoPanelProps) {
  const isMath = isMathSubject(subject);
  const [playing, setPlaying] = useState(false);
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');

  // Interactive parameters across visualizers
  const [fractionDenom, setFractionDenom] = useState(8);
  const [fractionNum, setFractionNum] = useState(3);
  const [percentVal, setPercentVal] = useState(35);
  const [arrRows, setArrRows] = useState(4);
  const [arrCols, setArrCols] = useState(5);
  const [angleDeg, setAngleDeg] = useState(60);
  const [rectL, setRectL] = useState(8);
  const [rectB, setRectB] = useState(5);
  const [hourVal, setHourVal] = useState(15);
  const [minuteVal, setMinuteVal] = useState(15);
  const [tempC, setTempC] = useState(30);
  const [cart, setCart] = useState<{ mangoes: number; bananas: number; rice: number }>({
    mangoes: 1,
    bananas: 1,
    rice: 0,
  });
  const [paidNote, setPaidNote] = useState(500);
  const [measureLiters, setMeasureLiters] = useState(2.25);

  // New chapter-specific visual states
  const [pvNumber, setPvNumber] = useState(2457175);
  const [romanNum, setRomanNum] = useState(146);
  const [addSubOp, setAddSubOp] = useState<'add' | 'sub'>('add');
  const [addA, setAddA] = useState(458);
  const [addB, setAddB] = useState(275);
  const [multTab, setMultTab] = useState<'array' | 'dmas'>('array');
  const [dmasStep, setDmasStep] = useState(0);
  const [factorA, setFactorA] = useState(4);
  const [factorB, setFactorB] = useState(6);
  const [unitBaseQty, setUnitBaseQty] = useState(3);
  const [unitBaseTotal, setUnitBaseTotal] = useState(84000);
  const [unitTargetQty, setUnitTargetQty] = useState(7);
  const [patternStart, setPatternStart] = useState(5);
  const [patternStep, setPatternStep] = useState(6);
  const [mirrorFold, setMirrorFold] = useState(false);

  // Step-by-step worked example stepper
  const [exampleIdx, setExampleIdx] = useState(0);
  const [revealedSteps, setRevealedSteps] = useState(1);

  useEffect(() => {
    setExampleIdx(0);
    setRevealedSteps(1);
    setPlaying(false);
  }, [chapterNumber, visualMode]);

  useEffect(() => {
    if (!playing || reducedMotion) return;
    const id = window.setInterval(() => {
      if (chapterNumber === 2) {
        setRomanNum((n) => (n >= 900 ? 109 : n + 75));
      } else if (chapterNumber === 4 && multTab === 'dmas') {
        setDmasStep((s) => (s >= 3 ? 0 : s + 1));
      } else if (chapterNumber === 8) {
        setUnitTargetQty((q) => (q >= 10 ? 2 : q + 1));
      } else if (chapterNumber === 13) {
        setTempC((t) => (t >= 95 ? 0 : t + 10));
      } else if (chapterNumber === 16 || visualMode === 'symmetry') {
        setMirrorFold((f) => !f);
      } else if (visualMode === 'fractions') {
        setFractionNum((n) => (n >= fractionDenom ? 1 : n + 1));
      } else if (visualMode === 'percentage' || visualMode === 'decimals') {
        setPercentVal((v) => (v >= 95 ? 10 : v + 10));
      } else if (visualMode === 'geometry') {
        setAngleDeg((a) => (a >= 165 ? 25 : a + 15));
      } else if (visualMode === 'time') {
        setMinuteVal((m) => (m >= 45 ? 0 : m + 15));
      } else if (visualMode === 'multiplication' || visualMode === 'division') {
        setArrRows((r) => (r >= 6 ? 2 : r + 1));
      } else {
        setRectL((l) => (l >= 10 ? 4 : l + 1));
      }
    }, 1100);
    return () => clearInterval(id);
  }, [playing, visualMode, fractionDenom, reducedMotion, chapterNumber, multTab]);

  const handleReset = () => {
    setPlaying(false);
    setFractionDenom(8);
    setFractionNum(3);
    setPercentVal(35);
    setArrRows(4);
    setArrCols(5);
    setAngleDeg(60);
    setRectL(8);
    setRectB(5);
    setHourVal(15);
    setMinuteVal(15);
    setTempC(30);
    setCart({ mangoes: 1, bananas: 1, rice: 0 });
    setPaidNote(500);
    setMeasureLiters(2.25);
    setPvNumber(2457175);
    setRomanNum(146);
    setAddSubOp('add');
    setAddA(458);
    setAddB(275);
    setMultTab('array');
    setDmasStep(0);
    setFactorA(4);
    setFactorB(6);
    setUnitBaseQty(3);
    setUnitBaseTotal(84000);
    setUnitTargetQty(7);
    setPatternStart(5);
    setPatternStep(6);
    setMirrorFold(false);
    setRevealedSteps(1);
  };

  // --- Ch. 1: Place Value House ---
  const renderPlaceValueHouse = () => {
    const padded = String(Math.max(0, Math.min(99999999, Math.round(pvNumber)))).padStart(8, '0');
    const labels = [
      { name: 'C', full: 'Crores', color: 'bg-rose-600' },
      { name: 'TL', full: 'Ten Lakhs', color: 'bg-amber-600' },
      { name: 'L', full: 'Lakhs', color: 'bg-amber-500' },
      { name: 'TTh', full: 'Ten Th.', color: 'bg-teal-700' },
      { name: 'Th', full: 'Thousands', color: 'bg-teal-600' },
      { name: 'H', full: 'Hundreds', color: 'bg-sky-600' },
      { name: 'T', full: 'Tens', color: 'bg-indigo-600' },
      { name: 'O', full: 'Ones', color: 'bg-slate-600' },
    ];
    const expanded = padded
      .split('')
      .map((ch, idx) => {
        const d = Number(ch);
        if (d === 0) return null;
        return formatIndian(d * 10 ** (7 - idx));
      })
      .filter(Boolean)
      .join(' + ');

    const round10 = Math.round(pvNumber / 10) * 10;
    const round100 = Math.round(pvNumber / 100) * 100;
    const round1000 = Math.round(pvNumber / 1000) * 1000;

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500 dark:text-slate-400">Textbook examples:</span>
          {[
            [2457175, '24,57,175'],
            [3215150, '32,15,150'],
            [73123058, '7,31,23,058'],
            [17874, '17,874'],
          ].map(([val, lbl]) => (
            <button
              key={val}
              type="button"
              onClick={() => setPvNumber(Number(val))}
              className={`px-2.5 py-1 rounded-md text-xs font-mono-num border transition-colors ${
                pvNumber === val
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-8 gap-1.5 text-center">
          {labels.map((col, idx) => (
            <div key={col.name} className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700">
              <div className={`${col.color} text-white text-[11px] font-semibold py-1`} title={col.full}>
                {col.name}
              </div>
              <div className="py-2.5 text-lg font-bold font-mono-num bg-white dark:bg-[#0D131A]">
                {padded[idx]}
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/70 dark:border-teal-800">
            <div className="text-slate-500 dark:text-slate-400">Indian System (3-2-2-2)</div>
            <div className="text-base font-bold font-mono-num text-teal-800 dark:text-teal-300">{formatIndian(pvNumber)}</div>
          </div>
          <div className="p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800">
            <div className="text-slate-500 dark:text-slate-400">International System (3-3-3)</div>
            <div className="text-base font-bold font-mono-num text-amber-800 dark:text-amber-300">{formatIntl(pvNumber)}</div>
          </div>
        </div>

        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs space-y-1.5">
          <div>
            <span className="font-semibold text-slate-700 dark:text-slate-200">Expanded Form: </span>
            <span className="font-mono-num text-slate-600 dark:text-slate-300">{expanded || '0'}</span>
          </div>
          <div className="flex flex-wrap gap-4 text-slate-600 dark:text-slate-300 font-mono-num">
            <span>Nearest 10: <strong>{formatIndian(round10)}</strong></span>
            <span>Nearest 100: <strong>{formatIndian(round100)}</strong></span>
            <span>Nearest 1,000: <strong>{formatIndian(round1000)}</strong></span>
          </div>
        </div>
      </div>
    );
  };

  // --- Ch. 2: Roman Numerals Builder ---
  const renderRomanBuilder = () => {
    const { roman, parts } = toRomanParts(romanNum);
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-7 gap-1.5 text-center">
          {[
            ['I', '1'],
            ['V', '5'],
            ['X', '10'],
            ['L', '50'],
            ['C', '100'],
            ['D', '500'],
            ['M', '1000'],
          ].map(([sym, val]) => (
            <div key={sym} className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60">
              <div className="text-base font-bold text-teal-700 dark:text-teal-400">{sym}</div>
              <div className="text-[11px] font-mono-num text-slate-500">{val}</div>
            </div>
          ))}
        </div>

        <div className="p-4 rounded-xl bg-amber-50/60 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/70 text-center space-y-2">
          <div className="text-xs text-slate-500 dark:text-slate-400">Slide to build any Roman numeral (1–1,000)</div>
          <div className="text-3xl font-display font-bold tracking-wider text-slate-900 dark:text-slate-50">
            {roman} <span className="text-teal-700 dark:text-teal-400 font-mono-num text-2xl">= {romanNum}</span>
          </div>
          <div className="flex flex-wrap justify-center gap-1.5 pt-1">
            {parts.map((p, i) => (
              <span
                key={i}
                className={`px-2 py-1 rounded text-xs font-mono-num font-semibold ${
                  p.isSub
                    ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-300/60'
                    : 'bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 border border-teal-300/60'
                }`}
              >
                {p.sym} ({p.isSub ? 'subtract: ' : ''}{p.val})
              </span>
            ))}
          </div>
        </div>

        <input
          type="range"
          min={1}
          max={1000}
          value={romanNum}
          onChange={(e) => setRomanNum(Number(e.target.value))}
          className="w-full accent-teal-700"
        />

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500">Textbook examples:</span>
          {[
            [109, '109 (p.22)'],
            [146, '146 (CXLVI)'],
            [476, '476 (Aryabhata)'],
            [550, '550 (DL)'],
            [864, '864 (p.22)'],
          ].map(([v, label]) => (
            <button
              key={v}
              type="button"
              onClick={() => setRomanNum(Number(v))}
              className={`px-2.5 py-1 rounded-md border font-mono-num ${
                romanNum === v
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    );
  };

  // --- Ch. 3: Column Addition / Subtraction with Carry & Borrow ---
  const renderAddSubVisual = () => {
    const big = Math.max(addA, addB);
    const small = Math.min(addA, addB);
    const result = addSubOp === 'add' ? big + small : big - small;
    const pad = (n: number) => String(n).padStart(4, ' ').split('');
    const rowTop = pad(big);
    const rowBot = pad(small);
    const rowRes = pad(result);

    // Compute carry digits for addition
    const carries = ['', '', '', ''];
    if (addSubOp === 'add') {
      let c = 0;
      for (let i = 3; i >= 1; i--) {
        const d1 = Number(rowTop[i].trim() || '0');
        const d2 = Number(rowBot[i].trim() || '0');
        const s = d1 + d2 + c;
        c = Math.floor(s / 10);
        if (c > 0) carries[i - 1] = `+${c}`;
      }
    }

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 font-mono-num">
          <div className="grid grid-cols-5 text-center text-[11px] text-slate-400 mb-1">
            <span />
            <span>Th</span>
            <span>H</span>
            <span>T</span>
            <span>O</span>
          </div>
          {addSubOp === 'add' && (
            <div className="grid grid-cols-5 text-center text-xs font-bold text-amber-600 h-5">
              <span />
              {carries.map((c, i) => (
                <span key={i}>{c}</span>
              ))}
            </div>
          )}
          <div className="grid grid-cols-5 text-center text-xl font-semibold">
            <span />
            {rowTop.map((d, i) => (
              <span key={i}>{d}</span>
            ))}
          </div>
          <div className="grid grid-cols-5 text-center text-xl font-semibold pb-1.5 border-b-2 border-slate-800 dark:border-slate-200">
            <span className="text-teal-700 dark:text-teal-400">{addSubOp === 'add' ? '+' : '−'}</span>
            {rowBot.map((d, i) => (
              <span key={i}>{d}</span>
            ))}
          </div>
          <div className="grid grid-cols-5 text-center text-xl font-bold text-teal-800 dark:text-teal-300 pt-1.5">
            <span />
            {rowRes.map((d, i) => (
              <span key={i}>{d}</span>
            ))}
          </div>
          {addSubOp === 'sub' && (
            <div className="mt-3 text-[11px] text-center text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 rounded py-1">
              Check: {result} + {small} = {result + small} ✓
            </div>
          )}
        </div>

        <div className="space-y-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setAddSubOp('add')}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-lg border ${
                addSubOp === 'add'
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'border-slate-200 dark:border-slate-700'
              }`}
            >
              Addition (Carry)
            </button>
            <button
              type="button"
              onClick={() => setAddSubOp('sub')}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-lg border ${
                addSubOp === 'sub'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'border-slate-200 dark:border-slate-700'
              }`}
            >
              Subtraction (Check)
            </button>
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">First number: <strong className="font-mono-num">{big}</strong></label>
            <input type="range" min={100} max={999} value={addA} onChange={(e) => setAddA(Number(e.target.value))} className="w-full accent-teal-700" />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Second number: <strong className="font-mono-num">{small}</strong></label>
            <input type="range" min={50} max={900} value={addB} onChange={(e) => setAddB(Number(e.target.value))} className="w-full accent-amber-600" />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Line up digits from Ones (right) to Thousands (left). In addition, amber numbers show regrouped carries!
          </p>
        </div>
      </div>
    );
  };

  // --- Ch. 5: Factors & Multiples LCM Grid ---
  const renderFactorsMultiples = () => {
    const lcm = (factorA * factorB) / gcd(factorA, factorB);
    const hcf = gcd(factorA, factorB);
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-10 gap-1">
          {Array.from({ length: 40 }).map((_, i) => {
            const n = i + 1;
            const mA = n % factorA === 0;
            const mB = n % factorB === 0;
            return (
              <div
                key={n}
                className={`py-1.5 text-center text-xs font-mono-num rounded font-semibold transition-colors ${
                  mA && mB
                    ? 'bg-amber-500 text-white ring-2 ring-amber-700/40'
                    : mA
                      ? 'bg-teal-700 text-white'
                      : mB
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                {n}
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-teal-700" /> Multiples of {factorA}</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-sky-600" /> Multiples of {factorB}</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-amber-500" /> Common Multiples (LCM = <strong className="font-mono-num">{lcm}</strong>)</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs mb-1">First number: <strong className="font-mono-num">{factorA}</strong></label>
            <input type="range" min={2} max={10} value={factorA} onChange={(e) => setFactorA(Number(e.target.value))} className="w-full accent-teal-700" />
          </div>
          <div>
            <label className="block text-xs mb-1">Second number: <strong className="font-mono-num">{factorB}</strong></label>
            <input type="range" min={2} max={10} value={factorB} onChange={(e) => setFactorB(Number(e.target.value))} className="w-full accent-sky-600" />
          </div>
        </div>
        <div className="text-xs font-mono-num text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700">
          HCF({factorA}, {factorB}) = <strong>{hcf}</strong> · LCM({factorA}, {factorB}) = <strong>{lcm}</strong> · Check: {hcf} × {lcm} = <strong>{hcf * lcm}</strong> = {factorA} × {factorB} ✓
        </div>
      </div>
    );
  };

  // --- Ch. 6: Fractions Pizza ---
  const renderPizza = () => {
    const cx = 110;
    const cy = 110;
    const r = 90;
    const slices = [];
    for (let i = 0; i < fractionDenom; i++) {
      const a0 = (i / fractionDenom) * Math.PI * 2 - Math.PI / 2;
      const a1 = ((i + 1) / fractionDenom) * Math.PI * 2 - Math.PI / 2;
      const x0 = cx + r * Math.cos(a0);
      const y0 = cy + r * Math.sin(a0);
      const x1 = cx + r * Math.cos(a1);
      const y1 = cy + r * Math.sin(a1);
      const large = a1 - a0 > Math.PI ? 1 : 0;
      const filled = i < fractionNum;
      slices.push(
        <path
          key={i}
          d={`M ${cx} ${cy} L ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1} Z`}
          fill={filled ? '#0F766E' : '#E2E8F0'}
          stroke="#FFFFFF"
          strokeWidth="2.5"
          className="cursor-pointer transition-colors"
          onClick={() => setFractionNum(i + 1)}
        />,
      );
    }
    const g = gcd(fractionNum, fractionDenom);
    const lowNum = fractionNum / g;
    const lowDen = fractionDenom / g;
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
        <div className="flex flex-col items-center">
          <svg viewBox="0 0 220 220" className="w-52 h-52">
            {slices}
          </svg>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 font-mono-num">
            {fractionNum}/{fractionDenom}
            {g > 1 && fractionNum > 0 ? ` = ${lowNum}/${lowDen} (lowest)` : ''} = {Math.round((fractionNum / fractionDenom) * 100)}%
          </p>
        </div>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
              Total equal slices (Denominator): <span className="font-mono-num">{fractionDenom}</span>
            </label>
            <input
              type="range"
              min={2}
              max={12}
              value={fractionDenom}
              onChange={(e) => {
                const d = Number(e.target.value);
                setFractionDenom(d);
                if (fractionNum > d) setFractionNum(d);
              }}
              className="w-full accent-teal-700"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
              Selected slices (Numerator): <span className="font-mono-num">{fractionNum}</span>
            </label>
            <input
              type="range"
              min={0}
              max={fractionDenom}
              value={fractionNum}
              onChange={(e) => setFractionNum(Number(e.target.value))}
              className="w-full accent-amber-600"
            />
          </div>
          <div className="w-full flex h-9 rounded-lg overflow-hidden border border-slate-300 dark:border-slate-700">
            {Array.from({ length: fractionDenom }).map((_, i) => (
              <div
                key={i}
                className={`flex-1 border-r last:border-r-0 border-white/60 transition-colors ${
                  i < fractionNum ? 'bg-teal-700' : 'bg-slate-100 dark:bg-slate-800'
                }`}
              />
            ))}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tap any pizza slice or move the sliders to see equal parts, equivalent fractions, and lowest terms.
          </p>
        </div>
      </div>
    );
  };

  // --- Ch. 7 & Ch. 10: Decimal / Percent 100-Grid ---
  const renderPercentGrid = () => {
    const dec = (percentVal / 100).toFixed(2);
    const tenths = Math.floor(percentVal / 10);
    const hundredths = percentVal % 10;
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
        <div className="grid grid-cols-10 gap-1 w-full max-w-[260px] mx-auto">
          {Array.from({ length: 100 }).map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setPercentVal(i + 1)}
              aria-label={`Square ${i + 1}`}
              className={`aspect-square rounded-[2px] border border-slate-200/70 dark:border-slate-700/70 transition-colors ${
                i < percentVal ? 'bg-teal-700' : 'bg-slate-100 dark:bg-slate-800'
              }`}
            />
          ))}
        </div>
        <div className="space-y-4">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
            Shaded squares out of 100: <span className="font-mono-num">{percentVal}</span>
          </label>
          <input
            type="range"
            min={1}
            max={100}
            value={percentVal}
            onChange={(e) => setPercentVal(Number(e.target.value))}
            className="w-full accent-teal-700"
          />
          <div className="grid grid-cols-3 gap-3 text-center pt-1">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700">
              <div className="text-xs text-slate-500 dark:text-slate-400">Fraction</div>
              <div className="text-lg font-semibold font-mono-num">{percentVal}/100</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700">
              <div className="text-xs text-slate-500 dark:text-slate-400">Decimal</div>
              <div className="text-lg font-semibold font-mono-num">{dec}</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700">
              <div className="text-xs text-slate-500 dark:text-slate-400">Percent</div>
              <div className="text-lg font-semibold font-mono-num text-teal-700 dark:text-teal-400">{percentVal}%</div>
            </div>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            Place value: 0 ones · {tenths} tenths ({tenths}/10) · {hundredths} hundredths ({hundredths}/100)
          </p>
        </div>
      </div>
    );
  };

  // --- Ch. 8: Unitary Method Bar Diagram ---
  const renderUnitaryMethod = () => {
    const unitVal = Math.round(unitBaseTotal / unitBaseQty);
    const targetTotal = unitVal * unitTargetQty;
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="text-slate-500">Textbook examples:</span>
          <button
            type="button"
            onClick={() => {
              setUnitBaseQty(3);
              setUnitBaseTotal(84000);
              setUnitTargetQty(7);
            }}
            className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Mr Bhasin Salary (p. 97)
          </button>
          <button
            type="button"
            onClick={() => {
              setUnitBaseQty(7);
              setUnitBaseTotal(35);
              setUnitTargetQty(10);
            }}
            className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Factory Toys (p. 98)
          </button>
          <button
            type="button"
            onClick={() => {
              setUnitBaseQty(6);
              setUnitBaseTotal(72);
              setUnitTargetQty(12);
            }}
            className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Samosas (p. 96)
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-center">
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Step 1 · Given (Many)</div>
            <div className="flex justify-center gap-1 flex-wrap">
              {Array.from({ length: Math.min(unitBaseQty, 8) }).map((_, i) => (
                <div key={i} className="w-6 h-6 rounded bg-slate-400/70 text-[10px] text-white flex items-center justify-center font-mono-num">
                  1
                </div>
              ))}
            </div>
            <div className="text-sm font-mono-num font-bold">{unitBaseQty} units = {formatIndian(unitBaseTotal)}</div>
          </div>

          <div className="p-3 rounded-xl border-2 border-amber-500/70 bg-amber-50/70 dark:bg-amber-950/30 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">Step 2 · Divide to Find 1</div>
            <div className="w-10 h-10 mx-auto rounded-lg bg-amber-500 text-white font-bold flex items-center justify-center text-sm font-mono-num">
              1
            </div>
            <div className="text-sm font-mono-num font-bold text-amber-800 dark:text-amber-300">
              {formatIndian(unitBaseTotal)} ÷ {unitBaseQty} = {formatIndian(unitVal)}
            </div>
          </div>

          <div className="p-3 rounded-xl border-2 border-teal-600/70 bg-teal-50/70 dark:bg-teal-950/30 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-teal-700 dark:text-teal-400">Step 3 · Multiply for {unitTargetQty}</div>
            <div className="flex justify-center gap-1 flex-wrap">
              {Array.from({ length: Math.min(unitTargetQty, 10) }).map((_, i) => (
                <div key={i} className="w-5 h-5 rounded bg-teal-700 text-[9px] text-white flex items-center justify-center font-mono-num">
                  1
                </div>
              ))}
            </div>
            <div className="text-sm font-mono-num font-bold text-teal-800 dark:text-teal-300">
              {formatIndian(unitVal)} × {unitTargetQty} = {formatIndian(targetTotal)}
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs text-slate-500 mb-1">
            Find value for how many units? <strong className="font-mono-num">{unitTargetQty}</strong>
          </label>
          <input
            type="range"
            min={1}
            max={12}
            value={unitTargetQty}
            onChange={(e) => setUnitTargetQty(Number(e.target.value))}
            className="w-full accent-teal-700"
          />
        </div>
      </div>
    );
  };

  // --- Ch. 9: Indian Shop & Itemized Bill ---
  const renderIndianShop = () => {
    const prices = { mangoes: 120, bananas: 65, rice: 80 };
    const lineItems = [
      { name: 'Mangoes (kg)', qty: cart.mangoes, rate: prices.mangoes },
      { name: 'Bananas (doz)', qty: cart.bananas, rate: prices.bananas },
      { name: 'Rice (kg)', qty: cart.rice, rate: prices.rice },
    ].filter((i) => i.qty > 0);
    const total =
      cart.mangoes * prices.mangoes + cart.bananas * prices.bananas + cart.rice * prices.rice;
    const change = paidNote - total;

    return (
      <div className="space-y-4">
        <div className="relative h-36 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
          <img
            src={GENERATED_IMAGES.indianShop}
            alt="Kerala neighborhood fruit and grocery shop"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent flex items-end p-4">
            <div className="text-white">
              <div className="font-display font-semibold text-lg">Maveli Stores · Virtual Indian Shop &amp; Bill</div>
              <div className="text-xs text-slate-200">Pick items to see a real itemized bill (Qty × Rate = Amount)</div>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {([
            ['mangoes', 'Mangoes (₹120/kg)'],
            ['bananas', 'Bananas (₹65/doz)'],
            ['rice', 'Rice (₹80/kg)'],
          ] as const).map(([key, label]) => (
            <div
              key={key}
              className="flex items-center justify-between px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700"
            >
              <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{label}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCart((c) => ({ ...c, [key]: Math.max(0, c[key] - 1) }))}
                  className="w-7 h-7 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-semibold"
                >
                  −
                </button>
                <span className="w-5 text-center font-mono-num text-sm">{cart[key]}</span>
                <button
                  type="button"
                  onClick={() => setCart((c) => ({ ...c, [key]: Math.min(5, c[key] + 1) }))}
                  className="w-7 h-7 rounded bg-teal-700 text-white hover:bg-teal-800 font-semibold"
                >
                  +
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Live Cash Memo Table */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-xs">
          <div className="grid grid-cols-12 bg-slate-100 dark:bg-slate-800 font-semibold px-3 py-1.5">
            <span className="col-span-5">Particulars</span>
            <span className="col-span-2 text-right">Qty</span>
            <span className="col-span-2 text-right">Rate</span>
            <span className="col-span-3 text-right">Amount</span>
          </div>
          {lineItems.length === 0 ? (
            <div className="px-3 py-2.5 text-slate-400">Add an item above to generate the bill.</div>
          ) : (
            lineItems.map((it) => (
              <div key={it.name} className="grid grid-cols-12 px-3 py-1.5 border-t border-slate-100 dark:border-slate-800 font-mono-num">
                <span className="col-span-5 font-sans">{it.name}</span>
                <span className="col-span-2 text-right">{it.qty}</span>
                <span className="col-span-2 text-right">₹{it.rate}</span>
                <span className="col-span-3 text-right font-semibold">₹{it.qty * it.rate}.00</span>
              </div>
            ))
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">Note paid:</span>
            {[100, 200, 500, 1000].map((note) => (
              <button
                key={note}
                type="button"
                onClick={() => setPaidNote(note)}
                className={`px-3 py-1 rounded-md text-xs font-mono-num font-medium transition-colors ${
                  paidNote === note
                    ? 'bg-teal-700 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                ₹{note}
              </button>
            ))}
          </div>
          <div className="text-sm font-mono-num flex items-center gap-4">
            <span>Total: <strong>₹{total}.00</strong></span>
            <span className={change >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
              {change >= 0 ? `Change: ₹${change}.00` : `Need ₹${Math.abs(change)} more`}
            </span>
          </div>
        </div>
      </div>
    );
  };

  // --- Ch. 4: Multiplication Array + DMAS Stepper ---
  const renderMultiplicationArray = () => {
    const dmasSteps = [
      { label: 'Original Expression', expr: '8 + 12 ÷ 4 × 2 − 1', note: 'Follow D → M → A → S order!' },
      { label: 'D · Divide first (12 ÷ 4 = 3)', expr: '8 + 3 × 2 − 1', note: '12 ÷ 4 becomes 3' },
      { label: 'M · Multiply next (3 × 2 = 6)', expr: '8 + 6 − 1', note: '3 × 2 becomes 6' },
      { label: 'A & S · Add then Subtract', expr: '14 − 1 = 13', note: 'Final Answer: 13 (Textbook p. 40) ✓' },
    ];

    return (
      <div className="space-y-4">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setMultTab('array')}
            className={`px-3 py-1 text-xs font-semibold rounded-lg border ${
              multTab === 'array' ? 'bg-teal-700 text-white border-teal-700' : 'border-slate-200 dark:border-slate-700'
            }`}
          >
            Equal Groups Array
          </button>
          <button
            type="button"
            onClick={() => setMultTab('dmas')}
            className={`px-3 py-1 text-xs font-semibold rounded-lg border ${
              multTab === 'dmas' ? 'bg-amber-600 text-white border-amber-600' : 'border-slate-200 dark:border-slate-700'
            }`}
          >
            DMAS Rule Stepper (p. 40)
          </button>
        </div>

        {multTab === 'array' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
            <div className="flex flex-col items-center">
              <div
                className="grid gap-1.5 p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                style={{ gridTemplateColumns: `repeat(${arrCols}, minmax(0, 1fr))` }}
              >
                {Array.from({ length: arrRows * arrCols }).map((_, i) => (
                  <div
                    key={i}
                    className="w-6 h-6 rounded-full bg-amber-500/90 border border-amber-700/40"
                    title={`Item ${i + 1}`}
                  />
                ))}
              </div>
              <p className="mt-2 text-sm font-mono-num text-slate-700 dark:text-slate-200">
                {arrRows} rows × {arrCols} chocolates = {arrRows * arrCols}
              </p>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">
                  Equal groups / Rows: <span className="font-mono-num">{arrRows}</span>
                </label>
                <input type="range" min={1} max={7} value={arrRows} onChange={(e) => setArrRows(Number(e.target.value))} className="w-full accent-teal-700" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">
                  Chocolates per group: <span className="font-mono-num">{arrCols}</span>
                </label>
                <input type="range" min={1} max={8} value={arrCols} onChange={(e) => setArrCols(Number(e.target.value))} className="w-full accent-amber-600" />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Repeated addition: {Array.from({ length: arrRows }).map(() => arrCols).join(' + ')} = {arrRows * arrCols}.
                Division check: {arrRows * arrCols} ÷ {arrRows} = {arrCols}.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {dmasSteps.map((s, idx) => (
              <button
                key={s.label}
                type="button"
                onClick={() => setDmasStep(idx)}
                className={`w-full text-left p-3 rounded-lg border transition-colors ${
                  idx <= dmasStep
                    ? 'bg-teal-50/80 dark:bg-teal-950/30 border-teal-500/60'
                    : 'bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 opacity-55'
                }`}
              >
                <div className="text-[11px] font-semibold text-teal-800 dark:text-teal-300">{s.label}</div>
                <div className="text-lg font-mono-num font-bold mt-0.5">{s.expr}</div>
                <div className="text-xs text-slate-500">{s.note}</div>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  // --- Ch. 14: Geometry Angle Protractor ---
  const renderAngleProtractor = () => {
    const rad = ((180 - angleDeg) * Math.PI) / 180;
    const cx = 120;
    const cy = 125;
    const len = 92;
    const tx = cx + len * Math.cos(rad);
    const ty = cy - len * Math.sin(rad);
    const kind =
      angleDeg < 90 ? 'Acute Angle' : angleDeg === 90 ? 'Right Angle' : angleDeg < 180 ? 'Obtuse Angle' : 'Straight Angle';
    const example =
      angleDeg < 90 ? 'Like an open slice of pizza' : angleDeg === 90 ? 'Like the corner of a notebook' : angleDeg < 180 ? 'Like a widely opened hand fan' : 'Like a flat straight ruler';

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
        <svg viewBox="0 0 240 150" className="w-full max-w-[280px] mx-auto">
          <path d="M 28 125 A 92 92 0 0 1 212 125" fill="none" stroke="#CBD5E1" strokeWidth="2" />
          <path
            d={`M ${cx} ${cy} L ${cx + 55} ${cy} A 55 55 0 0 0 ${cx + 55 * Math.cos(rad)} ${cy - 55 * Math.sin(rad)} Z`}
            fill="#0F766E33"
          />
          <line x1={cx} y1={cy} x2={cx + len} y2={cy} stroke="#0F766E" strokeWidth="4" strokeLinecap="round" />
          <line x1={cx} y1={cy} x2={tx} y2={ty} stroke="#D97706" strokeWidth="4" strokeLinecap="round" />
          <circle cx={cx} cy={cy} r={5} fill="#0F172A" />
          <text x={cx - 18} y={cy - 18} fontSize="14" fontWeight="600" fill="#0F766E">{angleDeg}°</text>
        </svg>
        <div className="space-y-3">
          <div className="text-lg font-display font-semibold text-teal-800 dark:text-teal-300">
            {kind} · <span className="font-mono-num">{angleDeg}°</span>
          </div>
          <div className="text-xs font-medium text-amber-700 dark:text-amber-400">{example}</div>
          <input
            type="range"
            min={10}
            max={180}
            step={5}
            value={angleDeg}
            onChange={(e) => setAngleDeg(Number(e.target.value))}
            className="w-full accent-amber-600"
          />
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Acute &lt; 90° · Right = 90° (square corner) · Obtuse is between 90° and 180° · Straight = 180°.
          </p>
        </div>
      </div>
    );
  };

  // --- Ch. 15: Perimeter & Area ---
  const renderAreaVolume = () => (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
      <div className="flex flex-col items-center">
        <div
          className="grid border-2 border-amber-600 bg-teal-50 dark:bg-teal-950/30 p-0.5 gap-0.5"
          style={{ gridTemplateColumns: `repeat(${rectL}, 18px)` }}
        >
          {Array.from({ length: rectL * rectB }).map((_, i) => (
            <div key={i} className="w-[18px] h-[18px] bg-teal-600/80 rounded-[1px]" />
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          Amber fence = Perimeter · Teal floor tiles = Area
        </p>
      </div>
      <div className="space-y-3">
        <div>
          <label className="block text-sm font-medium mb-1">Length: <span className="font-mono-num">{rectL} m</span></label>
          <input type="range" min={2} max={12} value={rectL} onChange={(e) => setRectL(Number(e.target.value))} className="w-full accent-teal-700" />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Breadth: <span className="font-mono-num">{rectB} m</span></label>
          <input type="range" min={2} max={8} value={rectB} onChange={(e) => setRectB(Number(e.target.value))} className="w-full accent-amber-600" />
        </div>
        <div className="grid grid-cols-2 gap-3 text-sm pt-2">
          <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 font-mono-num">
            Perimeter: <strong>{2 * (rectL + rectB)} m</strong>
          </div>
          <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 font-mono-num">
            Area: <strong>{rectL * rectB} sq m</strong>
          </div>
        </div>
      </div>
    </div>
  );

  // --- Ch. 16: Mirror Symmetry & Growing Number Pattern ---
  const renderSymmetryAndPatterns = () => {
    const seq = [0, 1, 2, 3, 4, 5].map((i) => patternStart + i * patternStep);
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
        <div className="flex flex-col items-center space-y-2">
          <svg viewBox="0 0 200 140" className="w-48 h-36">
            <line x1="100" y1="10" x2="100" y2="130" stroke="#D97706" strokeWidth="2.5" strokeDasharray="5 4" />
            <g>
              <path d="M 100 40 C 60 15, 25 40, 42 75 C 25 100, 62 125, 100 100 Z" fill="#0F766E" opacity="0.88" />
              <circle cx="62" cy="60" r="7" fill="#FDE68A" />
            </g>
            <g style={{ transformOrigin: '100px 70px', transform: mirrorFold ? 'scaleX(-1)' : 'scaleX(1)', transition: 'transform 0.45s ease' }}>
              <path d="M 100 40 C 140 15, 175 40, 158 75 C 175 100, 138 125, 100 100 Z" fill="#0F766E" opacity="0.55" />
              <circle cx="138" cy="60" r="7" fill="#FDE68A" />
            </g>
          </svg>
          <button
            type="button"
            onClick={() => setMirrorFold((f) => !f)}
            className="px-3 py-1 rounded-md text-xs font-medium bg-amber-600 text-white hover:bg-amber-700"
          >
            {mirrorFold ? 'Unfold Wings' : 'Fold Along Mirror Line'}
          </button>
        </div>
        <div className="space-y-3">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">Number Pattern Jumps (+{patternStep})</div>
          <div className="flex flex-wrap items-center gap-1.5 font-mono-num">
            {seq.map((n, i) => (
              <span
                key={i}
                className={`px-2.5 py-1.5 rounded-lg text-sm font-bold ${
                  i === seq.length - 1
                    ? 'bg-teal-700 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                }`}
              >
                {n}
              </span>
            ))}
          </div>
          <div>
            <label className="block text-xs text-slate-500">Jump (+step): <strong className="font-mono-num">+{patternStep}</strong></label>
            <input type="range" min={2} max={12} value={patternStep} onChange={(e) => setPatternStep(Number(e.target.value))} className="w-full accent-teal-700" />
          </div>
          <div>
            <label className="block text-xs text-slate-500">Start number: <strong className="font-mono-num">{patternStart}</strong></label>
            <input type="range" min={1} max={15} value={patternStart} onChange={(e) => setPatternStart(Number(e.target.value))} className="w-full accent-amber-600" />
          </div>
        </div>
      </div>
    );
  };

  // --- Ch. 12: Time Clock ---
  const renderClock = () => {
    const hAngle = ((hourVal % 12) + minuteVal / 60) * 30;
    const mAngle = minuteVal * 6;
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
        <svg viewBox="0 0 180 180" className="w-44 h-44 mx-auto">
          <circle cx="90" cy="90" r="78" fill="white" stroke="#0F766E" strokeWidth="4" />
          {[12, 3, 6, 9].map((n, i) => {
            const ang = (i * 90 - 90) * (Math.PI / 180);
            return (
              <text key={n} x={90 + 60 * Math.cos(ang)} y={95 + 60 * Math.sin(ang)} textAnchor="middle" fontSize="14" fontWeight="600" fill="#0F172A">
                {n}
              </text>
            );
          })}
          <line x1="90" y1="90" x2={90 + 38 * Math.sin((hAngle * Math.PI) / 180)} y2={90 - 38 * Math.cos((hAngle * Math.PI) / 180)} stroke="#0F172A" strokeWidth="5" strokeLinecap="round" />
          <line x1="90" y1="90" x2={90 + 54 * Math.sin((mAngle * Math.PI) / 180)} y2={90 - 54 * Math.cos((mAngle * Math.PI) / 180)} stroke="#D97706" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="90" cy="90" r="4.5" fill="#0F766E" />
        </svg>
        <div className="space-y-3">
          <div className="text-sm font-mono-num">
            24-hour: <strong>{String(hourVal).padStart(2, '0')}:{String(minuteVal).padStart(2, '0')}</strong> · 12-hour:{' '}
            <strong>
              {((hourVal + 11) % 12) + 1}:{String(minuteVal).padStart(2, '0')} {hourVal >= 12 ? 'PM' : 'AM'}
            </strong>
          </div>
          <label className="block text-xs text-slate-500">Hour (0–23)</label>
          <input type="range" min={0} max={23} value={hourVal} onChange={(e) => setHourVal(Number(e.target.value))} className="w-full accent-teal-700" />
          <label className="block text-xs text-slate-500">Minutes</label>
          <input type="range" min={0} max={55} step={5} value={minuteVal} onChange={(e) => setMinuteVal(Number(e.target.value))} className="w-full accent-amber-600" />
          <p className="text-xs text-slate-500">For PM times after 12:59, add 12 to convert to 24-hour railway time!</p>
        </div>
      </div>
    );
  };

  // --- Ch. 13: Thermometer ---
  const renderThermometer = () => {
    const f = Math.round((tempC * 9) / 5 + 32);
    const fillColor = tempC <= 10 ? '#0284C7' : tempC <= 32 ? '#0F766E' : tempC <= 45 ? '#D97706' : '#E11D48';
    const label =
      tempC === 0
        ? 'Water freezes (0°C)'
        : tempC === 37
          ? 'Normal human body (37°C)'
          : tempC === 100
            ? 'Water boils (100°C)'
            : tempC >= 28 && tempC <= 34
              ? 'Warm Trivandrum afternoon'
              : tempC < 20
                ? 'Cool hill-station weather'
                : 'Hot water / sunny day';
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
        <div className="flex flex-col items-center">
          <div className="relative w-12 h-40 rounded-t-full border-2 border-slate-400 bg-slate-100 dark:bg-slate-900 overflow-hidden flex items-end justify-center">
            <div className="w-6 rounded-t-full transition-all duration-300" style={{ height: `${Math.max(8, tempC)}%`, backgroundColor: fillColor }} />
          </div>
          <div className="w-16 h-16 -mt-2 rounded-full border-2 border-slate-400 transition-colors" style={{ backgroundColor: fillColor }} />
        </div>
        <div className="space-y-3">
          <div className="text-2xl font-mono-num font-bold">
            {tempC}°C = <span style={{ color: fillColor }}>{f}°F</span>
          </div>
          <div className="text-xs font-medium text-slate-600 dark:text-slate-300">{label}</div>
          <input type="range" min={0} max={100} value={tempC} onChange={(e) => setTempC(Number(e.target.value))} className="w-full accent-rose-600" />
          <div className="flex flex-wrap gap-2 text-xs">
            {[
              [0, 'Freezing 0°C'],
              [30, 'Afternoon 30°C'],
              [37, 'Body 37°C'],
              [100, 'Boiling 100°C'],
            ].map(([v, txt]) => (
              <button
                key={v}
                type="button"
                onClick={() => setTempC(Number(v))}
                className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {txt}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  };

  // --- Ch. 11: Measurement ---
  const renderMeasurement = () => {
    const ml = Math.round(measureLiters * 1000);
    const pct = Math.min(100, Math.round((measureLiters / 5) * 100));
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
        <div className="flex flex-col items-center">
          <div className="relative w-28 h-44 rounded-b-xl border-2 border-slate-400 dark:border-slate-500 overflow-hidden bg-slate-50 dark:bg-slate-900">
            <div
              className="absolute bottom-0 left-0 right-0 bg-teal-600/80 transition-all duration-300"
              style={{ height: `${pct}%` }}
            />
          </div>
          <div className="mt-2 font-mono-num text-sm">{measureLiters.toFixed(2)} L = {ml} mL</div>
        </div>
        <div className="space-y-3">
          <label className="block text-sm font-medium">Water jug volume (0.25 L – 5.00 L)</label>
          <input
            type="range"
            min={0.25}
            max={5}
            step={0.25}
            value={measureLiters}
            onChange={(e) => setMeasureLiters(Number(e.target.value))}
            className="w-full accent-teal-700"
          />
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Metric ladder: 1 L = 1,000 mL · 1 kg = 1,000 g · 1 km = 1,000 m.
          </p>
        </div>
      </div>
    );
  };

  // --- Ch. 17: Data Handling ---
  const renderDataBars = () => {
    const items = [
      { label: 'Mango', count: arrCols * 4 },
      { label: 'Banana', count: arrRows * 4 },
      { label: 'Apple', count: 12 },
      { label: 'Orange', count: 8 },
    ];
    const max = Math.max(...items.map((x) => x.count), 20);
    return (
      <div className="space-y-3">
        <div className="text-xs text-slate-500 dark:text-slate-400">Class 5 Favorite Fruits (1 block = 4 students)</div>
        {items.map((item) => (
          <div key={item.label} className="flex items-center gap-3">
            <span className="w-20 text-sm font-medium">{item.label}</span>
            <div className="flex-1 h-7 bg-slate-100 dark:bg-slate-800 rounded overflow-hidden">
              <div
                className="h-full bg-teal-700 transition-all duration-300 flex items-center justify-end pr-2 text-xs text-white font-mono-num"
                style={{ width: `${Math.round((item.count / max) * 100)}%` }}
              >
                {item.count}
              </div>
            </div>
          </div>
        ))}
        <div className="pt-2 flex flex-wrap gap-4 text-xs">
          <label className="flex items-center gap-2">
            Mango stars:
            <input type="range" min={1} max={7} value={arrCols} onChange={(e) => setArrCols(Number(e.target.value))} className="accent-teal-700" />
          </label>
          <label className="flex items-center gap-2">
            Banana stars:
            <input type="range" min={1} max={7} value={arrRows} onChange={(e) => setArrRows(Number(e.target.value))} className="accent-amber-600" />
          </label>
        </div>
      </div>
    );
  };

  const renderConceptExplorer = () => (
    <div className="space-y-4">
      <div className="p-4 rounded-xl bg-teal-50/70 dark:bg-teal-950/25 border border-teal-200 dark:border-teal-800">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-teal-800 dark:text-teal-300 mb-1">
          {subject} · Chapter Overview
        </div>
        <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
          {summary || `Explore key ideas, vocabulary, and examples for ${chapterTitle}.`}
        </p>
      </div>

      {learningObjectives.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            What We Will Learn
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {learningObjectives.map((obj, idx) => (
              <div
                key={idx}
                className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80 text-xs text-slate-700 dark:text-slate-200"
              >
                <span className="w-5 h-5 rounded-full bg-teal-700 text-white font-semibold flex items-center justify-center shrink-0">
                  {idx + 1}
                </span>
                <span className="leading-relaxed">{obj}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {keyDefinitions.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Key Terms &amp; Meanings
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {keyDefinitions.map((def) => (
              <div
                key={def.term}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D131A]"
              >
                <div className="text-xs font-semibold text-teal-800 dark:text-teal-300">
                  {def.term}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                  {def.definitionEn}
                </p>
                {def.definitionMl && (
                  <p className="text-[11px] font-malayalam text-slate-500 dark:text-slate-400 mt-1">
                    {def.definitionMl}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const content = (() => {
    if (!isMath || visualMode === 'concept') return renderConceptExplorer();

    if (chapterNumber === 1) return renderPlaceValueHouse();
    if (chapterNumber === 2) return renderRomanBuilder();
    if (chapterNumber === 3) return renderAddSubVisual();
    if (chapterNumber === 4) return renderMultiplicationArray();
    if (chapterNumber === 5) return renderFactorsMultiples();
    if (chapterNumber === 8) return renderUnitaryMethod();
    if (chapterNumber === 13) return renderThermometer();

    switch (visualMode) {
      case 'numbers':
        return renderPlaceValueHouse();
      case 'addition':
        return renderAddSubVisual();
      case 'fractions':
        return renderPizza();
      case 'percentage':
      case 'decimals':
        return renderPercentGrid();
      case 'money':
        return renderIndianShop();
      case 'multiplication':
      case 'division':
        return renderMultiplicationArray();
      case 'geometry':
        return renderAngleProtractor();
      case 'symmetry':
        return renderSymmetryAndPatterns();
      case 'area_volume':
        return renderAreaVolume();
      case 'time':
        return renderClock();
      case 'measurement':
        return renderMeasurement();
      case 'data':
        return renderDataBars();
      default:
        return renderPizza();
    }
  })();

  const activeExample = workedExamples[exampleIdx];

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
            Interactive Visual Example · {chapterTitle}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Drag sliders, tap buttons, or press Play to see how it works
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-200/75 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('2d')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                viewMode === '2d'
                  ? 'bg-white dark:bg-[#151E29] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              2D Visual
            </button>
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                viewMode === '3d'
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              3D Animation
            </button>
          </div>
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            disabled={reducedMotion}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap"
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {playing ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      {viewMode === '3d' ? (
        <div className="space-y-2.5">
          <div className="relative w-full h-[260px] sm:h-[300px] rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-[#0D2D2B]">
            <VideoLesson3DStage
              subject={subject}
              visualMode={visualMode}
              isPlaying={playing}
              progress={playing ? 0.85 : 0.65}
              reducedMotion={reducedMotion}
            />
            <div className="pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-md bg-black/55 text-xs font-medium text-teal-100">
              {get3DThemeLabel(resolve3DTheme(subject, visualMode))}
            </div>
            <div className="pointer-events-none absolute bottom-3 right-3 px-2.5 py-1 rounded-md bg-black/55 text-[11px] text-amber-200">
              Drag with mouse or touch to spin!
            </div>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Spin the 3D model to explore {chapterTitle} from every angle. Press <strong>Play</strong> to speed up the animation or switch back to <strong>2D Visual</strong> for interactive sliders!
          </p>
        </div>
      ) : (
        content
      )}

      {/* Step-by-step Textbook Worked Example */}
      {activeExample && (
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                Step-by-Step Worked Example · {activeExample.pageRef}
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{activeExample.title}</div>
            </div>
            {workedExamples.length > 1 && (
              <div className="flex items-center gap-1 text-xs font-mono-num">
                <button
                  type="button"
                  onClick={() => {
                    setExampleIdx((i) => (i - 1 + workedExamples.length) % workedExamples.length);
                    setRevealedSteps(1);
                  }}
                  className="p-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  aria-label="Previous example"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-1.5">{exampleIdx + 1}/{workedExamples.length}</span>
                <button
                  type="button"
                  onClick={() => {
                    setExampleIdx((i) => (i + 1) % workedExamples.length);
                    setRevealedSteps(1);
                  }}
                  className="p-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  aria-label="Next example"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <p className="text-sm font-medium text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-900/50 rounded-lg p-3 border border-slate-200/70 dark:border-slate-800">
            {activeExample.problem}
          </p>

          <ol className="space-y-1.5 text-sm">
            {activeExample.steps.slice(0, revealedSteps).map((st, idx) => (
              <li
                key={idx}
                className="flex gap-2.5 p-2 rounded-lg bg-teal-50/60 dark:bg-teal-950/25 border border-teal-200/60 dark:border-teal-800/60"
              >
                <span className="w-5 h-5 rounded-full bg-teal-700 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span className="text-slate-700 dark:text-slate-200">{st}</span>
              </li>
            ))}
          </ol>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {revealedSteps < activeExample.steps.length ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRevealedSteps((n) => Math.min(activeExample.steps.length, n + 1))}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-600 text-white hover:bg-amber-700"
                >
                  Show Next Step ({revealedSteps}/{activeExample.steps.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRevealedSteps(activeExample.steps.length)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Show All
                </button>
              </div>
            ) : (
              <div className="text-sm font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-lg px-3 py-1.5">
                Answer: {activeExample.answer}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
