import { useEffect, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { GENERATED_IMAGES } from '../types.ts';

interface VisualDemoPanelProps {
  visualMode: string;
  chapterTitle: string;
  reducedMotion?: boolean;
}

export function VisualDemoPanel({ visualMode, chapterTitle, reducedMotion = false }: VisualDemoPanelProps) {
  const [playing, setPlaying] = useState(false);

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

  useEffect(() => {
    if (!playing || reducedMotion) return;
    const id = window.setInterval(() => {
      if (visualMode === 'fractions') {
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
  }, [playing, visualMode, fractionDenom, reducedMotion]);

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
  };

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
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
        <div className="flex flex-col items-center">
          <svg viewBox="0 0 220 220" className="w-52 h-52">
            {slices}
          </svg>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 font-mono-num">
            {fractionNum}/{fractionDenom} shaded = {Math.round((fractionNum / fractionDenom) * 100)}%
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
            Tap any pizza slice or move the sliders to see how fractions show equal parts of a whole.
          </p>
        </div>
      </div>
    );
  };

  const renderPercentGrid = () => (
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
        <div className="grid grid-cols-3 gap-3 text-center pt-2">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700">
            <div className="text-xs text-slate-500 dark:text-slate-400">Fraction</div>
            <div className="text-lg font-semibold font-mono-num">{percentVal}/100</div>
          </div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700">
            <div className="text-xs text-slate-500 dark:text-slate-400">Decimal</div>
            <div className="text-lg font-semibold font-mono-num">{(percentVal / 100).toFixed(2)}</div>
          </div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700">
            <div className="text-xs text-slate-500 dark:text-slate-400">Percent</div>
            <div className="text-lg font-semibold font-mono-num text-teal-700 dark:text-teal-400">{percentVal}%</div>
          </div>
        </div>
      </div>
    </div>
  );

  const renderIndianShop = () => {
    const prices = { mangoes: 120, bananas: 65, rice: 80 };
    const total =
      cart.mangoes * prices.mangoes + cart.bananas * prices.bananas + cart.rice * prices.rice;
    const change = paidNote - total;

    return (
      <div className="space-y-4">
        <div className="relative h-40 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
          <img
            src={GENERATED_IMAGES.indianShop}
            alt="Kerala neighborhood fruit and grocery shop"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent flex items-end p-4">
            <div className="text-white">
              <div className="font-display font-semibold text-lg">Maveli Stores · Virtual Indian Shop</div>
              <div className="text-xs text-slate-200">Choose items, pay with ₹ notes, and check your change</div>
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
        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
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
            <span>Bill: <strong>₹{total}</strong></span>
            <span className={change >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
              {change >= 0 ? `Change: ₹${change}` : `Need ₹${Math.abs(change)} more`}
            </span>
          </div>
        </div>
      </div>
    );
  };

  const renderMultiplicationArray = () => (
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
  );

  const renderAngleProtractor = () => {
    const rad = ((180 - angleDeg) * Math.PI) / 180;
    const cx = 120;
    const cy = 125;
    const len = 92;
    const tx = cx + len * Math.cos(rad);
    const ty = cy - len * Math.sin(rad);
    const kind =
      angleDeg < 90 ? 'Acute Angle' : angleDeg === 90 ? 'Right Angle' : angleDeg < 180 ? 'Obtuse Angle' : 'Straight Angle';

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
        <svg viewBox="0 0 240 150" className="w-full max-w-[280px] mx-auto">
          <path d="M 28 125 A 92 92 0 0 1 212 125" fill="none" stroke="#CBD5E1" strokeWidth="2" />
          <line x1={cx} y1={cy} x2={cx + len} y2={cy} stroke="#0F766E" strokeWidth="4" strokeLinecap="round" />
          <line x1={cx} y1={cy} x2={tx} y2={ty} stroke="#D97706" strokeWidth="4" strokeLinecap="round" />
          <circle cx={cx} cy={cy} r={5} fill="#0F172A" />
          <text x={cx - 18} y={cy - 18} fontSize="14" fontWeight="600" fill="#0F766E">{angleDeg}°</text>
        </svg>
        <div className="space-y-3">
          <div className="text-lg font-display font-semibold text-teal-800 dark:text-teal-300">
            {kind} · <span className="font-mono-num">{angleDeg}°</span>
          </div>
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
            Acute is smaller than 90°. Right is exactly 90° (square corner). Obtuse is between 90° and 180°.
          </p>
        </div>
      </div>
    );
  };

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

  const renderTimeTemp = () => {
    const hAngle = ((hourVal % 12) + minuteVal / 60) * 30;
    const mAngle = minuteVal * 6;
    const f = Math.round((tempC * 9) / 5 + 32);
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
          <div className="pt-2 border-t border-slate-200 dark:border-slate-700 text-sm font-mono-num">
            Thermometer: <strong>{tempC}°C</strong> = <strong>{f}°F</strong>
            <input type="range" min={0} max={100} value={tempC} onChange={(e) => setTempC(Number(e.target.value))} className="w-full mt-1 accent-rose-600" />
          </div>
        </div>
      </div>
    );
  };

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
            Remember the metric ladder: 1 L = 1,000 mL · 1 kg = 1,000 g · 1 km = 1,000 m.
          </p>
        </div>
      </div>
    );
  };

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
        <div className="pt-2 flex gap-4 text-xs">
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

  const content = (() => {
    switch (visualMode) {
      case 'fractions':
        return renderPizza();
      case 'percentage':
      case 'decimals':
        return renderPercentGrid();
      case 'money':
        return renderIndianShop();
      case 'multiplication':
      case 'division':
      case 'addition':
      case 'numbers':
        return renderMultiplicationArray();
      case 'geometry':
      case 'symmetry':
        return renderAngleProtractor();
      case 'area_volume':
        return renderAreaVolume();
      case 'time':
        return renderTimeTemp();
      case 'measurement':
        return renderMeasurement();
      case 'data':
        return renderDataBars();
      default:
        return renderPizza();
    }
  })();

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
            Interactive Visual Demonstration · {chapterTitle}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Animated teaching scene (not pre-recorded video) — drag controls or press Play
          </p>
        </div>
        <div className="flex items-center gap-2">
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
      {content}
    </div>
  );
}
