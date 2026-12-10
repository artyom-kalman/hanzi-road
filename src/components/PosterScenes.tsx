// Original SVG scenes for the poster style. Flat fills, hard edges, no filters.
// Both draw in a 300x400 box and are meant to fill a .poster-pic panel (they slice to fit).

const C = {
  sky: 'var(--p-sky)',
  red: 'var(--p-red)',
  redDeep: 'var(--p-red-deep)',
  green: 'var(--p-green)',
  greenDeep: 'var(--p-green-deep)',
  gold: 'var(--p-gold)',
  orange: 'var(--p-orange)',
  ink: 'var(--p-ink)',
  paper: 'var(--p-paper)',
  stone: 'var(--p-stone)',
  stoneShade: 'var(--p-stone-shade)',
  dawn: 'var(--p-dawn)',
  b900: 'var(--p-blue-900)',
  b800: 'var(--p-blue-800)',
  b700: 'var(--p-blue-700)',
  b500: 'var(--p-blue-500)',
  b300: 'var(--p-blue-300)',
  b100: 'var(--p-blue-100)',
}

/* ---------- Flat blue-sky architecture ---------- */

function Roof({ cx, y, w, h }: { cx: number; y: number; w: number; h: number }) {
  const hw = w / 2
  const tw = w * 0.27
  const lx = cx - hw - 16
  const rx = cx + hw + 16
  const d = `M${lx} ${y - 13} Q${lx + 12} ${y + 3} ${lx + 34} ${y + 3} L${rx - 34} ${y + 3} Q${rx - 12} ${y + 3} ${rx} ${y - 13} L${cx + tw} ${y - h} L${cx - tw} ${y - h} Z`
  const ridges = [-3, -2, -1, 0, 1, 2, 3]
  return (
    <g>
      <rect x={cx - hw + 6} y={y + 3} width={w - 12} height={6} fill={C.redDeep} />
      <path d={d} fill={C.green} />
      {ridges.map((k) => (
        <line
          key={k}
          x1={cx + (k * tw) / 3.4}
          y1={y - h}
          x2={cx + (k * (hw - 8)) / 3.200}
          y2={y + 3}
          stroke={C.greenDeep}
          strokeWidth="1.600"
        />
      ))}
      <rect x={cx - tw - 3} y={y - h - 4} width={tw * 2 + 6} height={5} fill={C.gold} />
      <path d={`M${lx} ${y - 13} l9 -9 l2 11 Z M${rx} ${y - 13} l-9 -9 l-2 11 Z`} fill={C.gold} />
    </g>
  )
}

function Lantern({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <line x1={x} y1={y - 9} x2={x} y2={y - 4} stroke={C.ink} strokeWidth="0.800" />
      <rect x={x - 2.500} y={y - 5} width={5} height={2} fill={C.gold} />
      <ellipse cx={x} cy={y + 2} rx={4.600} ry={5.400} fill={C.red} />
      <rect x={x - 2} y={y + 7} width={4} height={3} fill={C.gold} />
    </g>
  )
}

/** A red and green pagoda against a flat blue sky, with a pale stone block behind it. */
export function SkyScene({ variant = 0 }: { variant?: number }) {
  const tiers = 2 + (variant % 3) // 2, 3 or 4 storeys
  const mirror = variant % 2 === 1
  const cx = 168
  const bodyH = 40
  const roofH = 25
  const parts = []
  let bottom = 346
  for (let i = 0; i < tiers; i++) {
    const w = 176 - i * 30
    const bw = w * 0.64
    const top = bottom - bodyH
    const cols = [0, 0.25, 0.5, 0.75, 1]
    parts.push(
      <g key={i}>
        <rect x={cx - bw / 2} y={top} width={bw} height={bodyH} fill={C.red} />
        <rect x={cx - bw / 2 + 7} y={top + 12} width={bw - 14} height={bodyH - 12} fill={C.redDeep} />
        {cols.map((c) => (
          <rect key={c} x={cx - bw / 2 + c * (bw - 6)} y={top} width={6} height={bodyH} fill={C.red} />
        ))}
        <rect x={cx - bw / 2} y={top + 5} width={bw} height={7} fill={C.green} />
        <line x1={cx - bw / 2} y1={top + 8.500} x2={cx + bw / 2} y2={top + 8.500} stroke={C.gold} strokeWidth="1.200" strokeDasharray="5 3" />
        <rect x={cx - bw / 2 - 5} y={bottom - 9} width={bw + 10} height={9} fill={C.paper} />
        <line x1={cx - bw / 2 - 5} y1={bottom - 5} x2={cx + bw / 2 + 5} y2={bottom - 5} stroke={C.red} strokeWidth="1.200" />
        <Roof cx={cx} y={top} w={w} h={roofH} />
        <Lantern x={cx - w / 2 - 6} y={top + 14} />
        <Lantern x={cx + w / 2 + 6} y={top + 14} />
        <Lantern x={cx - bw / 4} y={top + 22} />
        <Lantern x={cx + bw / 4} y={top + 22} />
      </g>,
    )
    bottom = top - roofH + 3
  }
  const spireY = bottom - 3
  const rows = [0, 1, 2, 3, 4]
  const wins = [0, 1, 2, 3]
  return (
    <svg viewBox="0 0 300 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <rect x="-200" y="-400" width="700" height="800" fill={C.sky} />
      <g transform={mirror ? 'translate(300 0) scale(-1 1)' : undefined}>
        {/* pale stone block behind */}
        <rect x="-200" y="150" width="318" height="250" fill={C.stone} />
        <rect x="86" y="150" width="32" height="250" fill={C.stoneShade} />
        <rect x="-200" y="142" width="326" height="9" fill={C.paper} />
        <rect x="-200" y="128" width="250" height="15" fill={C.stone} />
        <rect x="20" y="84" width="22" height="45" fill={C.stone} />
        <path d="M14 84 H48 L31 62 Z" fill={C.stoneShade} />
        {rows.map((r) =>
          wins.map((w) => (
            <g key={`${r}-${w}`}>
              <rect x={-4 + w * 23} y={166 + r * 40} width={12} height={24} fill="#6b4a36" />
              <rect x={-6 + w * 23} y={191} width={16} height={2.500} fill={C.paper} transform={`translate(0 ${r * 40})`} />
            </g>
          )),
        )}
        {rows.map((r) => (
          <line key={r} x1="-200" y1={198 + r * 40} x2="118" y2={198 + r * 40} stroke={C.stoneShade} strokeWidth="1.200" />
        ))}
      </g>
      {/* pagoda */}
      {parts}
      <path d={`M${cx - 5} ${spireY} H${cx + 5} L${cx + 1.500} ${spireY - 34} H${cx - 1.500} Z`} fill={C.gold} />
      <circle cx={cx} cy={spireY - 12} r="5.500" fill={C.red} />
      <circle cx={cx} cy={spireY - 24} r="3.600" fill={C.gold} />
      {/* terrace and steps */}
      <rect x="-200" y="346" width="700" height="60" fill={C.stone} />
      <rect x={cx - 104} y="340" width="208" height="8" fill={C.paper} />
      <rect x={cx - 34} y="346" width="68" height="60" fill={C.stoneShade} />
      <path d={`M${cx - 34} 356 h68 M${cx - 34} 366 h68 M${cx - 34} 376 h68 M${cx - 34} 386 h68`} stroke={C.paper} strokeWidth="1.400" />
      <line x1="-200" y1="372" x2={cx - 34} y2="372" stroke={C.stoneShade} strokeWidth="1.200" />
      <line x1={cx + 34} y1="372" x2="500" y2="372" stroke={C.stoneShade} strokeWidth="1.200" />
    </svg>
  )
}

/* ---------- Deep-blue monumental landscape ---------- */

function Pillar({ x, w, top, fill, line, lines = 3 }: { x: number; w: number; top: number; fill: string; line: string; lines?: number }) {
  const r = w * 0.55
  const d = `M${x} 420 L${x} ${top + r} Q${x} ${top} ${x + w / 2} ${top} Q${x + w} ${top} ${x + w} ${top + r} L${x + w} 420 Z`
  const contours = []
  for (let k = 1; k <= lines; k++) {
    const i = k * w * 0.11
    contours.push(
      `M${x + i} 420 L${x + i} ${top + r + i * 1.600} Q${x + i} ${top + i * 1.300} ${x + w / 2} ${top + i * 1.300} Q${x + w - i * 2.200} ${top + i * 1.300} ${x + w - i * 2.200} ${top + r * 0.900 + i}`,
    )
  }
  return (
    <g>
      <path d={d} fill={fill} />
      <path d={contours.join(' ')} fill="none" stroke={line} strokeWidth="0.800" opacity="0.550" />
    </g>
  )
}

function Tree({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 0 L1 -10 M1 -6 L5 -11" stroke={C.b900} strokeWidth="1" fill="none" />
      <circle cx="-2" cy="-12" r="4.200" fill={C.orange} />
      <circle cx="4" cy="-14" r="3.600" fill={C.gold} />
      <circle cx="6" cy="-9" r="3" fill={C.orange} />
    </g>
  )
}

/** Towering blue cliffs with a colossal carved figure (or a colossal peak), a tiny gold-lit temple, orange trees. */
export function CliffScene({ variant = 0 }: { variant?: number }) {
  const peak = variant % 2 === 1
  return (
    <svg viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect x="-200" y="-200" width="700" height="800" fill={C.b500} />
      {/* the one gap of pale sky */}
      <path d="M36 -200 H112 L104 120 L84 260 L60 250 L48 120 Z" fill={C.dawn} />
      <path d="M36 -200 H112 L108 20 L42 20 Z" fill={C.b100} opacity="0.550" />
      <Pillar x={62} w={30} top={150} fill={C.b300} line={C.b100} lines={2} />

      {/* far wall */}
      <Pillar x={108} w={150} top={-60} fill={C.b300} line={C.b100} lines={4} />
      <Pillar x={236} w={120} top={-20} fill={C.b500} line={C.b100} />

      {peak ? (
        <g>
          <Pillar x={118} w={112} top={56} fill={C.b500} line={C.b100} lines={4} />
          <Pillar x={140} w={56} top={24} fill={C.b700} line={C.b300} lines={3} />
          <path d="M170 96 V300" stroke={C.paper} strokeWidth="1.600" />
          <path d="M174 150 V300" stroke={C.paper} strokeWidth="0.800" />
        </g>
      ) : (
        <g>
          {/* niche and colossal seated figure */}
          <path d="M112 420 V150 Q112 58 176 58 Q240 58 240 150 V420 Z" fill={C.b700} />
          <g fill={C.b500} stroke={C.b100} strokeWidth="0.900">
            <path d="M104 300 Q104 268 140 262 H212 Q248 268 248 300 Q248 312 232 312 H120 Q104 312 104 300 Z" />
            <path d="M128 268 L134 196 Q136 166 176 166 Q216 166 218 196 L224 268 Z" />
            <ellipse cx="176" cy="268" rx="26" ry="9" />
            <rect x="166" y="150" width="20" height="20" stroke="none" />
            <path d="M153 122 Q153 92 176 92 Q199 92 199 122 Q199 158 176 158 Q153 158 153 122 Z" />
            <path d="M156 112 Q156 86 176 86 Q196 86 196 112 Q176 100 156 112 Z" fill={C.b800} />
            <ellipse cx="176" cy="84" rx="9" ry="7" fill={C.b800} />
            <path d="M150 118 v22 M202 118 v22" fill="none" strokeWidth="2.400" stroke={C.b500} />
          </g>
          <g fill="none" stroke={C.b100} strokeWidth="0.800" opacity="0.800">
            <path d="M163 126 q5 3 10 0 M179 126 q5 3 10 0 M171 143 q5 3 10 0 M176 128 v9" />
            <path d="M140 196 Q176 232 212 196 M137 214 Q176 250 215 214 M134 234 Q176 266 218 234" />
            <path d="M118 296 Q176 280 234 296 M126 304 Q176 292 226 304" />
          </g>
        </g>
      )}

      {/* near towers */}
      <Pillar x={-40} w={92} top={-40} fill={C.b700} line={C.b300} />
      <Pillar x={-30} w={50} top={196} fill={C.b800} line={C.b300} lines={2} />
      <Pillar x={212} w={120} top={168} fill={C.b800} line={C.b300} lines={4} />
      <Pillar x={84} w={44} top={292} fill={C.b800} line={C.b300} lines={2} />
      <Pillar x={18} w={74} top={318} fill={C.b900} line={C.b500} lines={2} />
      <Pillar x={180} w={60} top={340} fill={C.b900} line={C.b500} lines={2} />
      <path d="M-200 388 H500 V420 H-200 Z" fill={C.b900} />

      {/* tiny gold-lit temple */}
      <g>
        <rect x="118" y="348" width="64" height="40" fill={C.b900} />
        <rect x="124" y="330" width="52" height="16" fill={C.gold} />
        <path d="M133 330 v16 M142 330 v16 M151 330 v16 M160 330 v16 M169 330 v16" stroke={C.b900} strokeWidth="2.400" />
        <path d="M108 331 Q118 329 124 320 H176 Q182 329 192 331 L190 334 H110 Z" fill={C.b900} />
        <path d="M108 331 Q118 329 124 320 H176 Q182 329 192 331" fill="none" stroke={C.gold} strokeWidth="1.100" />
        <rect x="134" y="310" width="32" height="8" fill={C.gold} />
        <path d="M124 311 Q131 309 136 302 H164 Q169 309 176 311 L174 314 H126 Z" fill={C.b900} />
        <path d="M124 311 Q131 309 136 302 H164 Q169 309 176 311" fill="none" stroke={C.gold} strokeWidth="1.100" />
        <rect x="118" y="346" width="64" height="2.400" fill={C.gold} />
      </g>

      <Tree x={206} y={388} s={1.300} />
      <Tree x={232} y={390} />
      <Tree x={94} y={294} s={0.800} />
      <Tree x={36} y={320} s={0.900} />
      <Tree x={250} y={170} s={0.800} />
      <Tree x={18} y={198} s={0.700} />

      {/* tiny figures for scale; one wears the red cloak */}
      <g>
        <rect x="262" y="379" width="2.600" height="9" fill={C.red} />
        <circle cx="263.300" cy="377" r="1.700" fill={C.paper} />
        <line x1="267" y1="372" x2="267" y2="388" stroke={C.paper} strokeWidth="0.700" />
        <rect x="272" y="381" width="2.200" height="7" fill={C.b100} />
        <circle cx="273.100" cy="379.500" r="1.400" fill={C.b100} />
      </g>
    </svg>
  )
}
