import type { BlackboardVisualSpec } from '../lib/blackboard-visuals.ts';

interface BlackboardVisualSketchProps {
  spec: BlackboardVisualSpec;
  compact?: boolean;
  onAskAboutDiagram?: (prompt: string) => void;
}

export function BlackboardVisualSketch({
  spec,
  compact = false,
  onAskAboutDiagram,
}: BlackboardVisualSketchProps) {
  const svgClass = compact ? 'w-full h-36' : 'w-full h-56 sm:h-64';

  const renderGraphic = () => {
    switch (spec.kind) {
      case 'fractions': {
        const { num, den } = spec.fraction ?? { num: 3, den: 8 };
        const cx = 105;
        const cy = 90;
        const r = 64;
        const slices = Array.from({ length: den }, (_, i) => {
          const a0 = (i / den) * Math.PI * 2 - Math.PI / 2;
          const a1 = ((i + 1) / den) * Math.PI * 2 - Math.PI / 2;
          const x0 = cx + Math.cos(a0) * r;
          const y0 = cy + Math.sin(a0) * r;
          const x1 = cx + Math.cos(a1) * r;
          const y1 = cy + Math.sin(a1) * r;
          const largeArc = a1 - a0 > Math.PI ? 1 : 0;
          const d = `M ${cx} ${cy} L ${x0.toFixed(1)} ${y0.toFixed(1)} A ${r} ${r} 0 ${largeArc} 1 ${x1.toFixed(1)} ${y1.toFixed(1)} Z`;
          return (
            <path
              key={i}
              d={d}
              fill={i < num ? 'rgba(94, 234, 212, 0.36)' : 'rgba(255,255,255,0.04)'}
              stroke="#F8FAFC"
              strokeWidth="2"
            />
          );
        });

        const barX = 205;
        const barW = 132;
        const segW = barW / den;

        return (
          <svg viewBox="0 0 360 180" className={svgClass} role="img" aria-label={spec.title}>
            {slices}
            <text x={cx} y={172} textAnchor="middle" fill="#FDE68A" fontSize="13" fontFamily="monospace">
              Pie: {num} of {den} slices
            </text>

            <text x={271} y={44} textAnchor="middle" fill="#5EEAD4" fontSize="28" fontWeight="bold" fontFamily="monospace">
              {num}
            </text>
            <line x1={244} y1={54} x2={298} y2={54} stroke="#FDE68A" strokeWidth="3" strokeLinecap="round" />
            <text x={271} y={80} textAnchor="middle" fill="#F8FAFC" fontSize="28" fontWeight="bold" fontFamily="monospace">
              {den}
            </text>

            {Array.from({ length: den }, (_, i) => (
              <rect
                key={i}
                x={barX + i * segW}
                y={104}
                width={segW}
                height={28}
                fill={i < num ? 'rgba(252, 211, 77, 0.45)' : 'rgba(255,255,255,0.05)'}
                stroke="#F8FAFC"
                strokeWidth="1.6"
              />
            ))}
            <text x={271} y={152} textAnchor="middle" fill="#CBD5E1" fontSize="12">
              Fraction Strip Model
            </text>
          </svg>
        );
      }

      case 'percentage':
      case 'decimals': {
        const filled =
          spec.kind === 'percentage' ? spec.percent ?? 35 : spec.decimal?.hundredths ?? 45;
        const cell = 13;
        const gx = 28;
        const gy = 22;
        return (
          <svg viewBox="0 0 360 180" className={svgClass} role="img" aria-label={spec.title}>
            {Array.from({ length: 100 }, (_, idx) => {
              const r = Math.floor(idx / 10);
              const c = idx % 10;
              return (
                <rect
                  key={idx}
                  x={gx + c * cell}
                  y={gy + r * cell}
                  width={cell - 2}
                  height={cell - 2}
                  rx="1.5"
                  fill={idx < filled ? 'rgba(252, 211, 77, 0.65)' : 'rgba(255,255,255,0.08)'}
                  stroke="rgba(255,255,255,0.22)"
                  strokeWidth="0.7"
                />
              );
            })}
            <text x={182} y={56} fill="#5EEAD4" fontSize="26" fontWeight="bold" fontFamily="monospace">
              {spec.kind === 'percentage' ? `${filled}%` : spec.decimal?.value ?? '0.45'}
            </text>
            <text x={182} y={84} fill="#F8FAFC" fontSize="15" fontFamily="monospace">
              = {filled} / 100
            </text>
            <text x={182} y={110} fill="#FDE68A" fontSize="13">
              Shaded: {filled} squares
            </text>
            <text x={182} y={132} fill="#CBD5E1" fontSize="13">
              Unshaded: {100 - filled} squares
            </text>
          </svg>
        );
      }

      case 'place_value': {
        const digits = (spec.placeValueDigits ?? '2457175').split('');
        const labels = ['TL', 'L', 'TTh', 'Th', 'H', 'T', 'O'];
        const periods = [
          { label: 'Lakhs', x: 22, w: 88, color: '#FDA4AF' },
          { label: 'Thousands', x: 116, w: 88, color: '#FDE68A' },
          { label: 'Ones', x: 210, w: 130, color: '#5EEAD4' },
        ];
        return (
          <svg viewBox="0 0 360 180" className={svgClass} role="img" aria-label={spec.title}>
            {periods.map((p) => (
              <g key={p.label}>
                <rect
                  x={p.x}
                  y={18}
                  width={p.w}
                  height={24}
                  rx="4"
                  fill="rgba(255,255,255,0.06)"
                  stroke={p.color}
                  strokeWidth="1.2"
                />
                <text x={p.x + p.w / 2} y={34} textAnchor="middle" fill={p.color} fontSize="12" fontWeight="bold">
                  {p.label}
                </text>
              </g>
            ))}
            {digits.map((d, idx) => {
              const bx = 22 + idx * 45 + (idx >= 2 ? 6 : 0) + (idx >= 4 ? 6 : 0);
              return (
                <g key={idx}>
                  <rect
                    x={bx}
                    y={52}
                    width={40}
                    height={84}
                    rx="5"
                    fill="rgba(255,255,255,0.04)"
                    stroke="rgba(255,255,255,0.35)"
                    strokeWidth="1.4"
                  />
                  <text x={bx + 20} y={72} textAnchor="middle" fill="#FDE68A" fontSize="12" fontFamily="monospace">
                    {labels[idx]}
                  </text>
                  <line x1={bx + 6} y1={80} x2={bx + 34} y2={80} stroke="rgba(255,255,255,0.2)" />
                  <text x={bx + 20} y={118} textAnchor="middle" fill="#F8FAFC" fontSize="24" fontWeight="bold" fontFamily="monospace">
                    {d}
                  </text>
                </g>
              );
            })}
            <text x={180} y={162} textAnchor="middle" fill="#5EEAD4" fontSize="13" fontFamily="monospace">
              Indian Comma Group: 3 - 2 - 2
            </text>
          </svg>
        );
      }

      case 'roman': {
        const rom = spec.roman ?? { num: 146, roman: 'CXLVI', breakdown: ['C=100', 'XL=40', 'V=5', 'I=1'] };
        return (
          <svg viewBox="0 0 360 180" className={svgClass} role="img" aria-label={spec.title}>
            <rect x={28} y={22} width={304} height={58} rx="8" fill="rgba(255,255,255,0.05)" stroke="#FDE68A" strokeWidth="1.6" />
            <text x={180} y={60} textAnchor="middle" fill="#F8FAFC" fontSize="28" fontWeight="bold" fontFamily="monospace">
              {rom.num}  =  {rom.roman}
            </text>
            {rom.breakdown.slice(0, 4).map((part, idx) => {
              const bx = 28 + idx * 78;
              return (
                <g key={idx}>
                  <rect x={bx} y={98} width={70} height={44} rx="6" fill="rgba(94, 234, 212, 0.12)" stroke="#5EEAD4" strokeWidth="1.3" />
                  <text x={bx + 35} y={125} textAnchor="middle" fill="#5EEAD4" fontSize="14" fontWeight="bold" fontFamily="monospace">
                    {part}
                  </text>
                </g>
              );
            })}
            <text x={180} y={166} textAnchor="middle" fill="#CBD5E1" fontSize="12">
              Smaller value left = subtract · right = add
            </text>
          </svg>
        );
      }

      case 'addition': {
        const op = spec.operation ?? { op: '+', a: 458, b: 275, result: 733 };
        return (
          <svg viewBox="0 0 360 180" className={svgClass} role="img" aria-label={spec.title}>
            <text x={122} y={32} fill="#FDE68A" fontSize="13" fontFamily="monospace">
              H    T    O
            </text>
            <text x={225} y={66} textAnchor="end" fill="#F8FAFC" fontSize="28" fontWeight="bold" fontFamily="monospace">
              {String(op.a).split('').join('  ')}
            </text>
            <text x={225} y={102} textAnchor="end" fill="#FDE68A" fontSize="28" fontWeight="bold" fontFamily="monospace">
              {op.op}  {String(op.b).split('').join('  ')}
            </text>
            <line x1={96} y1={116} x2={242} y2={116} stroke="#F8FAFC" strokeWidth="2.5" strokeLinecap="round" />
            <text x={225} y={150} textAnchor="end" fill="#5EEAD4" fontSize="30" fontWeight="bold" fontFamily="monospace">
              {String(op.result).split('').join('  ')}
            </text>
          </svg>
        );
      }

      case 'multiplication':
      case 'division': {
        const { rows, cols, total } = spec.arrayGrid ?? { rows: 4, cols: 5, total: 20 };
        const gapX = Math.min(28, 220 / Math.max(cols, 1));
        const gapY = Math.min(24, 108 / Math.max(rows, 1));
        const startX = 180 - ((cols - 1) * gapX) / 2;
        const startY = 30;
        return (
          <svg viewBox="0 0 360 180" className={svgClass} role="img" aria-label={spec.title}>
            {Array.from({ length: rows }, (_, r) =>
              Array.from({ length: cols }, (_, c) => (
                <circle
                  key={`${r}-${c}`}
                  cx={startX + c * gapX}
                  cy={startY + r * gapY}
                  r={7}
                  fill={r % 2 === 0 ? '#5EEAD4' : '#FDE68A'}
                />
              )),
            )}
            <text x={180} y={154} textAnchor="middle" fill="#F8FAFC" fontSize="16" fontWeight="bold" fontFamily="monospace">
              {rows} rows × {cols} columns = {total}
            </text>
            <text x={180} y={172} textAnchor="middle" fill="#CBD5E1" fontSize="12" fontFamily="monospace">
              Division check: {total} ÷ {rows} = {cols}
            </text>
          </svg>
        );
      }

      case 'money': {
        const items = spec.money?.items ?? [
          { label: 'Notebooks', amount: 180 },
          { label: 'Box', amount: 140 },
          { label: 'Pens', amount: 80 },
        ];
        const total = spec.money?.total ?? 400;
        return (
          <svg viewBox="0 0 360 180" className={svgClass} role="img" aria-label={spec.title}>
            <rect x={36} y={16} width={288} height={148} rx="8" fill="rgba(255,255,255,0.04)" stroke="#FDE68A" strokeWidth="1.5" />
            <text x={180} y={38} textAnchor="middle" fill="#FDE68A" fontSize="14" fontWeight="bold">
              CHALK CASH MEMO
            </text>
            <line x1={48} y1={46} x2={312} y2={46} stroke="rgba(255,255,255,0.22)" />
            {items.map((item, idx) => (
              <g key={item.label}>
                <text x={54} y={68 + idx * 22} fill="#F8FAFC" fontSize="13">
                  {idx + 1}. {item.label}
                </text>
                <text x={304} y={68 + idx * 22} textAnchor="end" fill="#5EEAD4" fontSize="13" fontFamily="monospace">
                  ₹{item.amount}
                </text>
              </g>
            ))}
            <line x1={48} y1={126} x2={312} y2={126} stroke="#F8FAFC" strokeWidth="1.5" />
            <text x={54} y={148} fill="#FDE68A" fontSize="14" fontWeight="bold">
              TOTAL BILL
            </text>
            <text x={304} y={148} textAnchor="end" fill="#FDE68A" fontSize="15" fontWeight="bold" fontFamily="monospace">
              ₹{total}
            </text>
          </svg>
        );
      }

      case 'measurement': {
        const liters = spec.measurement?.liters ?? 2.25;
        const ml = spec.measurement?.ml ?? 2250;
        const fillH = Math.min(92, (liters / 3) * 92);
        return (
          <svg viewBox="0 0 360 180" className={svgClass} role="img" aria-label={spec.title}>
            <rect x={54} y={24} width={80} height={124} rx="8" fill="rgba(255,255,255,0.05)" stroke="#F8FAFC" strokeWidth="2.2" />
            <rect x={57} y={144 - fillH} width={74} height={fillH} rx="4" fill="rgba(94, 234, 212, 0.45)" />
            {[1, 2, 3].map((mark) => {
              const my = 144 - (mark / 3) * 92;
              return (
                <g key={mark}>
                  <line x1={54} y1={my} x2={72} y2={my} stroke="#FDE68A" strokeWidth="1.8" />
                  <text x={46} y={my + 4} textAnchor="end" fill="#FDE68A" fontSize="11" fontFamily="monospace">
                    {mark}L
                  </text>
                </g>
              );
            })}
            <text x={165} y={66} fill="#5EEAD4" fontSize="22" fontWeight="bold" fontFamily="monospace">
              {liters} L = {ml} mL
            </text>
            <text x={165} y={96} fill="#F8FAFC" fontSize="14">
              1 Litre = 1,000 mL
            </text>
            <text x={165} y={120} fill="#FDE68A" fontSize="13">
              Multiply by 1,000 to convert L → mL
            </text>
          </svg>
        );
      }

      case 'temperature': {
        const c = spec.temperature?.celsius ?? 35;
        const f = spec.temperature?.fahrenheit ?? 95;
        const mercH = Math.max(12, Math.min(96, (c / 100) * 96));
        return (
          <svg viewBox="0 0 360 180" className={svgClass} role="img" aria-label={spec.title}>
            <rect x={76} y={20} width={22} height={110} rx="11" fill="rgba(255,255,255,0.08)" stroke="#F8FAFC" strokeWidth="2" />
            <circle cx={87} cy={140} r={18} fill="#FDA4AF" stroke="#F8FAFC" strokeWidth="2" />
            <rect x={81} y={130 - mercH} width={12} height={mercH + 4} fill="#FDA4AF" />
            <text x={128} y={64} fill="#FDA4AF" fontSize="24" fontWeight="bold" fontFamily="monospace">
              {c}°C  =  {f}°F
            </text>
            <text x={128} y={96} fill="#F8FAFC" fontSize="14" fontFamily="monospace">
              °F = (°C × 9/5) + 32
            </text>
            <text x={128} y={124} fill="#FDE68A" fontSize="13">
              Freezing: 0°C (32°F) · Boiling: 100°C (212°F)
            </text>
          </svg>
        );
      }

      case 'time': {
        const { hour, minute, label } = spec.clock ?? { hour: 3, minute: 15, label: '3:15' };
        const cx = 100;
        const cy = 90;
        const r = 64;
        const minAng = (minute / 60) * Math.PI * 2 - Math.PI / 2;
        const hrAng = (((hour % 12) + minute / 60) / 12) * Math.PI * 2 - Math.PI / 2;
        return (
          <svg viewBox="0 0 360 180" className={svgClass} role="img" aria-label={spec.title}>
            <circle cx={cx} cy={cy} r={r} fill="rgba(255,255,255,0.04)" stroke="#F8FAFC" strokeWidth="2.5" />
            {[12, 3, 6, 9].map((n, i) => {
              const ang = (i * Math.PI) / 2 - Math.PI / 2;
              return (
                <text
                  key={n}
                  x={cx + Math.cos(ang) * (r - 14)}
                  y={cy + Math.sin(ang) * (r - 14) + 4}
                  textAnchor="middle"
                  fill="#FDE68A"
                  fontSize="12"
                  fontWeight="bold"
                >
                  {n}
                </text>
              );
            })}
            <line
              x1={cx}
              y1={cy}
              x2={cx + Math.cos(hrAng) * 34}
              y2={cy + Math.sin(hrAng) * 34}
              stroke="#FDE68A"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <line
              x1={cx}
              y1={cy}
              x2={cx + Math.cos(minAng) * 48}
              y2={cy + Math.sin(minAng) * 48}
              stroke="#5EEAD4"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <circle cx={cx} cy={cy} r={4} fill="#F8FAFC" />
            <text x={200} y={76} fill="#5EEAD4" fontSize="28" fontWeight="bold" fontFamily="monospace">
              {label}
            </text>
            <text x={200} y={104} fill="#F8FAFC" fontSize="13">
              Gold hand = Hour
            </text>
            <text x={200} y={124} fill="#5EEAD4" fontSize="13">
              Mint hand = Minute
            </text>
          </svg>
        );
      }

      case 'geometry': {
        const geom = spec.geometry ?? { shape: 'angle', angleDeg: 60, radius: 4 };
        if (geom.shape === 'circle') {
          return (
            <svg viewBox="0 0 360 180" className={svgClass} role="img" aria-label={spec.title}>
              <circle cx={112} cy={90} r={60} fill="rgba(94,234,212,0.08)" stroke="#5EEAD4" strokeWidth="2.5" />
              <line x1={52} y1={90} x2={172} y2={90} stroke="#FDE68A" strokeWidth="2.5" />
              <line x1={112} y1={90} x2={112} y2={30} stroke="#FDA4AF" strokeWidth="2.5" strokeDasharray="4 3" />
              <circle cx={112} cy={90} r={4} fill="#F8FAFC" />
              <text x={205} y={64} fill="#FDE68A" fontSize="16" fontWeight="bold" fontFamily="monospace">
                Diameter (d) = 2 × r
              </text>
              <text x={205} y={92} fill="#FDA4AF" fontSize="14" fontFamily="monospace">
                Radius r = {geom.radius} cm
              </text>
              <text x={205} y={118} fill="#5EEAD4" fontSize="14" fontFamily="monospace">
                Diameter d = {geom.radius * 2} cm
              </text>
            </svg>
          );
        }
        const vx = 72;
        const vy = 138;
        const len = 138;
        const rad = (geom.angleDeg * Math.PI) / 180;
        const ax = vx + Math.cos(rad) * len;
        const ay = vy - Math.sin(rad) * len;
        const arcR = 46;
        const arcX = vx + Math.cos(rad) * arcR;
        const arcY = vy - Math.sin(rad) * arcR;
        return (
          <svg viewBox="0 0 360 180" className={svgClass} role="img" aria-label={spec.title}>
            <line x1={vx} y1={vy} x2={vx + len} y2={vy} stroke="#F8FAFC" strokeWidth="3" strokeLinecap="round" />
            <line x1={vx} y1={vy} x2={ax} y2={ay} stroke="#F8FAFC" strokeWidth="3" strokeLinecap="round" />
            <path
              d={`M ${vx + arcR} ${vy} A ${arcR} ${arcR} 0 0 0 ${arcX.toFixed(1)} ${arcY.toFixed(1)}`}
              fill="none"
              stroke="#5EEAD4"
              strokeWidth="2.5"
            />
            <circle cx={vx} cy={vy} r={4} fill="#FDE68A" />
            <text x={vx + 62} y={vy - 20} fill="#FDE68A" fontSize="22" fontWeight="bold" fontFamily="monospace">
              {geom.angleDeg}°
            </text>
            <text x={225} y={78} fill="#5EEAD4" fontSize="16" fontWeight="bold">
              {geom.angleDeg < 90 ? 'Acute Angle' : geom.angleDeg === 90 ? 'Right Angle' : 'Obtuse Angle'}
            </text>
            <text x={225} y={104} fill="#CBD5E1" fontSize="13">
              Measure counterclockwise
            </text>
          </svg>
        );
      }

      case 'area_volume': {
        const { length, breadth } = spec.areaVolume ?? { length: 6, breadth: 4 };
        const cell = Math.min(26, 170 / length, 108 / breadth);
        const rx = 120 - (length * cell) / 2;
        const ry = 84 - (breadth * cell) / 2;
        return (
          <svg viewBox="0 0 360 180" className={svgClass} role="img" aria-label={spec.title}>
            {Array.from({ length: breadth }, (_, r) =>
              Array.from({ length: length }, (_, c) => (
                <rect
                  key={`${r}-${c}`}
                  x={rx + c * cell}
                  y={ry + r * cell}
                  width={cell}
                  height={cell}
                  fill="rgba(94, 234, 212, 0.14)"
                  stroke="rgba(94, 234, 212, 0.65)"
                  strokeWidth="1.2"
                />
              )),
            )}
            <rect x={rx} y={ry} width={length * cell} height={breadth * cell} fill="none" stroke="#FDE68A" strokeWidth="2.5" />
            <text x={rx + (length * cell) / 2} y={ry - 8} textAnchor="middle" fill="#FDE68A" fontSize="13" fontFamily="monospace">
              L = {length} cm
            </text>
            <text x={225} y={74} fill="#5EEAD4" fontSize="15" fontWeight="bold" fontFamily="monospace">
              Area = {length} × {breadth} = {length * breadth} cm²
            </text>
            <text x={225} y={102} fill="#F8FAFC" fontSize="14" fontFamily="monospace">
              Perimeter = {2 * (length + breadth)} cm
            </text>
          </svg>
        );
      }

      case 'symmetry': {
        const pattern = spec.symmetry?.pattern ?? [5, 11, 17, 23, 29];
        return (
          <svg viewBox="0 0 360 180" className={svgClass} role="img" aria-label={spec.title}>
            {/* Symmetrical Butterfly Figure */}
            <line x1={88} y1={22} x2={88} y2={132} stroke="#FDE68A" strokeWidth="2" strokeDasharray="5 4" />
            <ellipse cx={64} cy={62} rx={22} ry={28} fill="rgba(94, 234, 212, 0.3)" stroke="#5EEAD4" strokeWidth="2" />
            <ellipse cx={112} cy={62} rx={22} ry={28} fill="rgba(94, 234, 212, 0.3)" stroke="#5EEAD4" strokeWidth="2" />
            <ellipse cx={68} cy={98} rx={16} ry={20} fill="rgba(253, 164, 175, 0.28)" stroke="#FDA4AF" strokeWidth="2" />
            <ellipse cx={108} cy={98} rx={16} ry={20} fill="rgba(253, 164, 175, 0.28)" stroke="#FDA4AF" strokeWidth="2" />
            <text x={88} y={154} textAnchor="middle" fill="#FDE68A" fontSize="12">
              Mirror Line
            </text>

            {/* Pattern Sequence */}
            <text x={175} y={54} fill="#F8FAFC" fontSize="14" fontWeight="bold">
              Number Pattern (+{spec.symmetry?.step ?? 6})
            </text>
            <text x={175} y={92} fill="#5EEAD4" fontSize="17" fontWeight="bold" fontFamily="monospace">
              {pattern.join(' → ')}
            </text>
            <text x={175} y={122} fill="#CBD5E1" fontSize="12">
              Both halves fold identically
            </text>
          </svg>
        );
      }

      case 'data': {
        const bars = spec.bars ?? [
          { label: 'Mango', value: 18 },
          { label: 'Banana', value: 14 },
          { label: 'Apple', value: 10 },
          { label: 'Guava', value: 8 },
        ];
        const maxV = Math.max(...bars.map((b) => b.value), 1);
        return (
          <svg viewBox="0 0 360 180" className={svgClass} role="img" aria-label={spec.title}>
            <line x1={46} y1={22} x2={46} y2={140} stroke="#F8FAFC" strokeWidth="2" />
            <line x1={46} y1={140} x2={330} y2={140} stroke="#F8FAFC" strokeWidth="2" />
            {bars.map((b, i) => {
              const bw = 42;
              const bx = 68 + i * 64;
              const bh = (b.value / maxV) * 96;
              return (
                <g key={b.label}>
                  <rect
                    x={bx}
                    y={140 - bh}
                    width={bw}
                    height={bh}
                    rx="3"
                    fill={i % 2 === 0 ? 'rgba(94, 234, 212, 0.55)' : 'rgba(252, 211, 77, 0.55)'}
                    stroke="#F8FAFC"
                    strokeWidth="1.4"
                  />
                  <text x={bx + bw / 2} y={134 - bh} textAnchor="middle" fill="#FDE68A" fontSize="12" fontFamily="monospace">
                    {b.value}
                  </text>
                  <text x={bx + bw / 2} y={158} textAnchor="middle" fill="#F8FAFC" fontSize="12">
                    {b.label}
                  </text>
                </g>
              );
            })}
          </svg>
        );
      }

      case 'science_plant': {
        return (
          <svg viewBox="0 0 360 180" className={svgClass} role="img" aria-label={spec.title}>
            {/* Sun */}
            <circle cx={66} cy={44} r={20} fill="rgba(253, 230, 138, 0.35)" stroke="#FDE68A" strokeWidth="2" />
            <text x={66} y={78} textAnchor="middle" fill="#FDE68A" fontSize="12">
              Sunlight
            </text>
            <line x1={92} y1={48} x2={152} y2={74} stroke="#FDE68A" strokeWidth="2" strokeDasharray="4 3" />

            {/* Stem & Flower */}
            <line x1={180} y1={146} x2={180} y2={48} stroke="#86EFAC" strokeWidth="4" strokeLinecap="round" />
            <circle cx={180} cy={38} r={14} fill="rgba(253, 164, 175, 0.35)" stroke="#FDA4AF" strokeWidth="2" />
            <ellipse cx={148} cy={88} rx={26} ry={12} fill="rgba(134, 239, 172, 0.38)" stroke="#86EFAC" strokeWidth="2" />
            <ellipse cx={212} cy={104} rx={26} ry={12} fill="rgba(134, 239, 172, 0.38)" stroke="#86EFAC" strokeWidth="2" />

            {/* Roots */}
            <line x1={180} y1={146} x2={156} y2={164} stroke="#FDE68A" strokeWidth="2" />
            <line x1={180} y1={146} x2={204} y2={164} stroke="#FDE68A" strokeWidth="2" />

            <text x={248} y={66} fill="#5EEAD4" fontSize="12">
              CO₂ + Water → Food
            </text>
            <text x={248} y={96} fill="#86EFAC" fontSize="12">
              Leaves make food
            </text>
            <text x={248} y={144} fill="#FDE68A" fontSize="12">
              Roots absorb water
            </text>
          </svg>
        );
      }

      case 'science_force': {
        return (
          <svg viewBox="0 0 360 180" className={svgClass} role="img" aria-label={spec.title}>
            {/* Lever Plank + Triangle Fulcrum */}
            <polygon points="180,104 160,144 200,144" fill="rgba(253, 230, 138, 0.3)" stroke="#FDE68A" strokeWidth="2" />
            <line x1={62} y1={116} x2={298} y2={90} stroke="#F8FAFC" strokeWidth="4" strokeLinecap="round" />
            <rect x={256} y={56} width={34} height={34} fill="rgba(253, 164, 175, 0.35)" stroke="#FDA4AF" strokeWidth="2" />
            <text x={273} y={78} textAnchor="middle" fill="#F8FAFC" fontSize="11">
              Load
            </text>
            <line x1={78} y1={68} x2={78} y2={108} stroke="#5EEAD4" strokeWidth="3" />
            <polygon points="78,112 72,100 84,100" fill="#5EEAD4" />
            <text x={78} y={56} textAnchor="middle" fill="#5EEAD4" fontSize="12" fontWeight="bold">
              Effort
            </text>
            <text x={180} y={166} textAnchor="middle" fill="#FDE68A" fontSize="12">
              Fulcrum (Pivot Point)
            </text>
          </svg>
        );
      }

      case 'language': {
        const word = spec.language?.featuredWord ?? 'അക്ഷരം';
        const glyphs = spec.language?.glyphs ?? ['അ', 'ക', 'ഷ'];
        return (
          <svg viewBox="0 0 360 180" className={svgClass} role="img" aria-label={spec.title}>
            <line x1={32} y1={84} x2={328} y2={84} stroke="rgba(255,255,255,0.22)" strokeDasharray="4 4" />
            <rect x={32} y={24} width={296} height={74} rx="8" fill="rgba(255,255,255,0.05)" stroke="#5EEAD4" strokeWidth="1.5" />
            <text x={180} y={72} textAnchor="middle" fill="#F8FAFC" fontSize="34" fontWeight="bold">
              {word}
            </text>
            {glyphs.slice(0, 5).map((g, idx) => {
              const bx = 42 + idx * 58;
              return (
                <g key={`${g}-${idx}`}>
                  <rect x={bx} y={114} width={48} height={42} rx="6" fill="rgba(253,230,138,0.12)" stroke="#FDE68A" strokeWidth="1.2" />
                  <text x={bx + 24} y={142} textAnchor="middle" fill="#FDE68A" fontSize="20" fontWeight="bold">
                    {g}
                  </text>
                </g>
              );
            })}
          </svg>
        );
      }

      default: {
        const nodes = (spec.conceptNodes ?? [spec.caption]).slice(0, 3);
        return (
          <svg viewBox="0 0 360 180" className={svgClass} role="img" aria-label={spec.title}>
            {nodes.map((node, idx) => {
              const y = 22 + idx * 50;
              return (
                <g key={idx}>
                  <rect x={28} y={y} width={304} height={38} rx="6" fill="rgba(94, 234, 212, 0.1)" stroke="#5EEAD4" strokeWidth="1.4" />
                  <text x={42} y={y + 24} fill="#F8FAFC" fontSize="13">
                    {node.length > 42 ? `${node.slice(0, 41)}…` : node}
                  </text>
                </g>
              );
            })}
          </svg>
        );
      }
    }
  };

  return (
    <div className="rounded-xl border border-white/15 bg-[#0F3633] p-3 text-slate-100 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs sm:text-sm font-semibold text-amber-200 truncate">
            {spec.title}
          </div>
          <div className="text-[11px] text-slate-300/80 truncate">{spec.subtitle}</div>
        </div>
        {onAskAboutDiagram && (
          <button
            type="button"
            onClick={() =>
              onAskAboutDiagram(`Teacher, please explain this blackboard visual example: ${spec.title}`)
            }
            className="px-2 py-1 rounded-md border border-white/20 text-[11px] font-medium text-teal-200 hover:bg-white/10 shrink-0"
          >
            Explain Diagram
          </button>
        )}
      </div>

      <div className="rounded-lg bg-[#0B2A28] border border-white/10 px-2 py-1">
        {renderGraphic()}
      </div>

      <p className="text-[11px] sm:text-xs text-teal-100/90 leading-snug">{spec.caption}</p>
    </div>
  );
}
