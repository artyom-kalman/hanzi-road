import { useId, type ReactNode } from 'react'

// Layered ink-and-colour city scenes. Four composable scene types cover every city;
// each city picks a type plus a tint and a few details. viewBox is 400x200 and the
// focal shape always sits on the right so text can rest on the empty sky at left.

type SceneType = 'karst' | 'pillars' | 'palace' | 'harbour'

interface SceneSpec {
  type: SceneType
  sky: [string, string]
  far: string
  mid: string
  near: string
  sun?: { x: number; y: number; fill: string }
  tiers?: number
  boats?: number
  lanterns?: number
  birds?: boolean
}

const VERM = '#c8492b'
const BLUE = '#24507a'
const PAPER = '#f3ead8'

const KARST: SceneSpec = { type: 'karst', sky: ['#dfe9e6', '#eef0e2'], far: '#a9c6c9', mid: '#5f8f8c', near: '#27504d', tiers: 4 }
const PILLARS: SceneSpec = { type: 'pillars', sky: ['#f2e2c4', '#f4ead6'], far: '#d3bd9c', mid: '#ad8d69', near: '#6b5341' }
const PALACE: SceneSpec = { type: 'palace', sky: ['#cfd9da', '#e9e2d0'], far: '#e4d2b2', mid: '#3a3437', near: '#3f4a3d' }
const HARBOUR: SceneSpec = { type: 'harbour', sky: ['#f1e3c6', '#f3ead8'], far: '#b9c9c4', mid: '#6f9a9a', near: '#2c4a5c', boats: 2, lanterns: 4 }

const CITY_SCENES: Record<string, SceneSpec> = {
  // Old capitals: palace halls (Datong, cut into loess cliffs, gets the stone pillars).
  tianjin: { ...PALACE, sky: ['#d5dfe4', '#f0e6d2'], sun: { x: 120, y: 78, fill: '#f6d9a8' } },
  beijing: { ...PALACE, sky: ['#c3cfd6', '#e6dccb'] },
  datong: { ...PILLARS, sky: ['#ecd9b6', '#f3e8d2'], far: '#d6c2a4', mid: '#a88763', near: '#5f4a3b', birds: true },
  zhengzhou: { ...PALACE, sky: ['#e6d6b4', '#f1e7d0'], far: '#ead9b8', sun: { x: 150, y: 60, fill: '#e9b56a' } },
  xian: { ...PALACE, sky: ['#dccdb8', '#efe4cf'] },
  // Landscape road: misty karst and stone forests.
  chongqing: { ...KARST, tiers: 4 },
  chengdu: { ...KARST, sky: ['#dde9dc', '#eef0de'], far: '#b1ccb9', mid: '#5c9480', near: '#244f41', tiers: 3, birds: true },
  kunming: { ...PILLARS, sky: ['#e3ead9', '#f2ecd8'], far: '#bfcab2', mid: '#8a9a80', near: '#4f5b4c', sun: { x: 70, y: 40, fill: '#fbf1d4' } },
  dali: { ...PILLARS, sky: ['#dde6ea', '#f0ebdc'], far: '#b9c6cc', mid: '#7f8f98', near: '#3f4c57', birds: true },
  lhasa: { ...KARST, sky: ['#d9e4ee', '#eef0e6'], far: '#b3c4d6', mid: '#6a86a0', near: '#2b4560', tiers: 2 },
  // Merchant road: river and harbour towns.
  wuhan: { ...HARBOUR, sky: ['#e9e3cf', '#f3ead8'], mid: '#7d9f95', boats: 1, lanterns: 3 },
  shanghai: { ...HARBOUR, sky: ['#efdcc0', '#f4e8d4'], sun: { x: 110, y: 96, fill: '#e98a5a' }, boats: 3, lanterns: 4 },
  xiamen: { ...HARBOUR, sky: ['#dcebe8', '#f1eddc'], far: '#a9cbc6', mid: '#5aa39c', boats: 2, lanterns: 3, birds: true },
  guangzhou: { ...HARBOUR, sky: ['#f2d9bd', '#f5e6d0'], mid: '#7a98a0', sun: { x: 90, y: 70, fill: '#f0b27a' }, boats: 2, lanterns: 6 },
  haikou: { ...HARBOUR, sky: ['#d8e8ee', '#f0ecdc'], mid: '#4f9aa8', boats: 3, lanterns: 2 },
  // Silk Road: plateau edge, then desert rock under a hot sun.
  xining: { ...KARST, sky: ['#dfe6e4', '#f1ecd8'], far: '#c0c9bd', mid: '#7f9488', near: '#3d5148', tiers: 2 },
  dunhuang: { ...PILLARS, sky: ['#f4dfb6', '#f6ead2'], far: '#e0c79c', mid: '#c19a66', near: '#7a5a3c', sun: { x: 110, y: 60, fill: '#f3c27a' } },
  turpan: { ...PILLARS, sky: ['#f3cfa8', '#f6e4cc'], far: '#dfae88', mid: '#c0623c', near: '#6e2f20', sun: { x: 90, y: 70, fill: '#e9683c' } },
  kashgar: { ...PILLARS, sky: ['#efdcb8', '#f4e8d2'], far: '#d8c09a', mid: '#a9825a', near: '#5c4332', birds: true },
  // Road of Ice and Snow: a cold harbour, then pale northern halls and woods.
  qingdao: { ...HARBOUR, sky: ['#d6e6ec', '#eef0e2'], far: '#a9c4cc', mid: '#5b93a6', boats: 3, lanterns: 2, birds: true },
  jilin: { ...KARST, sky: ['#dfe7ee', '#f2f2ec'], far: '#c6d2dc', mid: '#8ea2b4', near: '#45586c', tiers: 3 },
  harbin: { ...PALACE, sky: ['#cfdbe6', '#eef0ee'], far: '#dfe8ee' },
  heihe: { ...KARST, sky: ['#cdd8e4', '#ecefee'], far: '#b6c4d4', mid: '#6f86a0', near: '#2a3f58', tiers: 2 },
}

export function sceneTypeFor(cityId: string): SceneType {
  return (CITY_SCENES[cityId] ?? KARST).type
}

function Pine({ x, y, s = 1, fill }: { x: number; y: number; s?: number; fill: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 0 q2-7-1-13" stroke={fill} strokeWidth="1.6" fill="none" />
      <ellipse cx="-2" cy="-14" rx="9" ry="2.6" fill={fill} />
      <ellipse cx="3" cy="-10" rx="6" ry="2" fill={fill} />
      <ellipse cx="-5" cy="-8" rx="5" ry="1.6" fill={fill} />
    </g>
  )
}

function Birds({ x, y }: { x: number; y: number }) {
  return (
    <g fill="none" stroke="#3a3530" strokeWidth="1" strokeLinecap="round" opacity="0.55">
      <path d={`M${x} ${y} q4-4 7 0 q3-4 7 0`} />
      <path d={`M${x + 22} ${y - 9} q3-3 5 0 q3-3 5 0`} />
      <path d={`M${x - 14} ${y - 6} q2-2 4 0 q2-2 4 0`} />
    </g>
  )
}

function Mist({ y, o = 0.75 }: { y: number; o?: number }) {
  return (
    <g fill={PAPER} opacity={o}>
      <ellipse cx="90" cy={y} rx="150" ry="11" />
      <ellipse cx="300" cy={y + 7} rx="170" ry="12" />
      <ellipse cx="200" cy={y + 14} rx="260" ry="10" />
    </g>
  )
}

function Karst({ s }: { s: SceneSpec }) {
  const tiers = s.tiers ?? 4
  const cx = 300
  const base = 128
  return (
    <>
      <path d="M0 200V128q18-46 42-44 20 2 30 38 16-70 52-72 30 0 42 62 20-32 46-30 24 4 36 50 14-52 44-54 28 0 40 44 16-30 68-20V200z" fill={s.far} opacity="0.55" />
      <Mist y={128} o={0.7} />
      <path d="M-10 200V104q14-58 58-62 46 0 60 52 10 42 6 106z" fill={s.mid} opacity="0.8" />
      <path d="M20 74q10-22 30-28M60 60q14 6 22 26" stroke={PAPER} strokeWidth="1" fill="none" opacity="0.35" />
      <Mist y={150} o={0.8} />
      {/* focal cliff with the pagoda */}
      <path d="M232 200q-2-52 30-70 14-6 26-2h44q26 10 40 40 10 18 12 32z" fill={s.near} />
      <path d="M262 150q4 20 0 50M330 146q8 24 6 54" stroke="#000" strokeWidth="1" opacity="0.18" fill="none" />
      {Array.from({ length: tiers }, (_, i) => {
        const w = 36 - i * 6
        const y = base - i * 15
        return (
          <g key={i}>
            <rect x={cx - w / 2 + 5} y={y - 9} width={w - 10} height="9" fill={VERM} />
            <path
              d={`M${cx - w / 2 - 6} ${y - 11}Q${cx - w / 2} ${y - 12} ${cx - w / 4} ${y - 16}L${cx + w / 4} ${y - 16}Q${cx + w / 2} ${y - 12} ${cx + w / 2 + 6} ${y - 11}L${cx + w / 2} ${y - 8}L${cx - w / 2} ${y - 8}Z`}
              fill={BLUE}
            />
          </g>
        )
      })}
      <path d={`M${cx} ${base - tiers * 15 - 1}v-12`} stroke={BLUE} strokeWidth="1.6" />
      <rect x={cx - 22} y={base} width="44" height="3" fill="#7a2c1c" />
      {/* hanging bridge */}
      <g fill="none" stroke="#2a3a38" strokeLinecap="round">
        <path d="M112 128Q190 156 266 132" strokeWidth="1.6" />
        <path d="M112 120Q190 148 266 124" strokeWidth="0.8" />
        <path d="M130 126v6M150 132v7M170 136v8M190 137v8M210 136v8M230 132v7M250 127v6" strokeWidth="0.6" />
      </g>
      <path d="M0 200v-78q34-10 66-2 36 4 50 8 8 36 2 72z" fill={s.near} />
      <Pine x={70} y={120} s={1.5} fill="#16302e" />
      <Pine x={30} y={121} s={1.1} fill="#16302e" />
      <Pine x={258} y={136} s={1.2} fill="#16302e" />
      <Pine x={350} y={150} s={1.4} fill="#16302e" />
      <Mist y={184} o={0.85} />
    </>
  )
}

function Pillar({ x, top, w, fill, pine, o = 1 }: { x: number; top: number; w: number; fill: string; pine: string; o?: number }) {
  return (
    <g opacity={o}>
      <path d={`M${x - 3} 200L${x + 2} ${top + 10}q${w / 2 - 2}-16 ${w - 4} 0L${x + w + 3} 200z`} fill={fill} />
      <path
        d={`M${x + 3} ${top + 40}h${w * 0.5}M${x + w * 0.3} ${top + 74}h${w * 0.6}M${x + 2} ${top + 108}h${w * 0.5}`}
        stroke="#000"
        strokeWidth="0.8"
        opacity="0.16"
      />
      <Pine x={x + w / 2} y={top + 4} s={Math.max(0.7, w / 26)} fill={pine} />
    </g>
  )
}

function Pillars({ s }: { s: SceneSpec }) {
  return (
    <>
      <Pillar x={40} top={92} w={18} fill={s.far} pine={s.mid} o={0.6} />
      <Pillar x={120} top={70} w={22} fill={s.far} pine={s.mid} o={0.6} />
      <Pillar x={196} top={84} w={16} fill={s.far} pine={s.mid} o={0.6} />
      <Pillar x={352} top={60} w={24} fill={s.far} pine={s.mid} o={0.6} />
      <Mist y={140} o={0.7} />
      <Pillar x={84} top={104} w={24} fill={s.mid} pine={s.near} o={0.85} />
      <Pillar x={236} top={62} w={26} fill={s.mid} pine={s.near} o={0.85} />
      <Pillar x={330} top={96} w={22} fill={s.mid} pine={s.near} o={0.85} />
      <Mist y={160} o={0.75} />
      {/* shafts of morning light */}
      <g fill="#fffbe9">
        <path d="M70 0h34l150 200h-70z" opacity="0.2" />
        <path d="M150 0h20l150 200h-46z" opacity="0.16" />
        <path d="M0 0h22l120 200H70z" opacity="0.14" />
      </g>
      <Pillar x={276} top={26} w={36} fill={s.near} pine="#2c3a2c" />
      <Pillar x={-8} top={128} w={30} fill={s.near} pine="#2c3a2c" />
      <Mist y={186} o={0.85} />
    </>
  )
}

function Palace({ s }: { s: SceneSpec }) {
  return (
    <>
      {/* hall: upper roof, band, lower roof, columns */}
      <path d="M244 62Q292 50 326 14L330 6 334 14H400V64H244z" fill={s.mid} />
      <path d="M326 14l-3-9 5 3 3-6 3 8z" fill={s.mid} />
      <rect x="262" y="64" width="138" height="14" fill="#4d3a34" />
      <path d="M212 98Q250 92 264 76H400V100H214z" fill={s.mid} />
      <path d="M244 62Q292 50 326 14M212 98Q250 92 264 76" stroke="#8a7a5c" strokeWidth="1.2" fill="none" />
      <rect x="236" y="100" width="164" height="20" fill="#2a2020" />
      {[240, 268, 296, 324, 352, 380].map((x) => (
        <rect key={x} x={x} y="100" width="5" height="20" fill={VERM} />
      ))}
      {/* pale wall and terrace */}
      <rect x="0" y="118" width="400" height="5" fill="#6d5d4e" />
      <rect x="0" y="123" width="400" height="59" fill={s.far} />
      <path d="M0 140h400M0 158h400" stroke="#8a7458" strokeWidth="0.4" opacity="0.4" />
      <rect x="0" y="180" width="400" height="20" fill="#efe3c8" />
      <path d="M0 181h400M0 190h400" stroke="#b9a685" strokeWidth="0.8" />
      <path d="M10 181v19M40 181v19M70 181v19M100 181v19M130 181v19M160 181v19M190 181v19M220 181v19M250 181v19M280 181v19M310 181v19M340 181v19M370 181v19" stroke="#b9a685" strokeWidth="1.4" />
      {/* twisted pine and its shadow on the wall */}
      <g transform="translate(64 0)">
      <ellipse cx="70" cy="140" rx="46" ry="12" fill="#6d5d4e" opacity="0.14" />
      <path d="M118 181q14-14 4-28-10-12 2-24" stroke="#3b2e24" strokeWidth="4.5" fill="none" strokeLinecap="round" />
      <path d="M121 150q-18-2-30-12" stroke="#3b2e24" strokeWidth="2" fill="none" />
      <g fill={s.near}>
        <ellipse cx="120" cy="124" rx="44" ry="10" />
        <ellipse cx="98" cy="131" rx="26" ry="6" />
        <ellipse cx="146" cy="130" rx="20" ry="5" />
        <ellipse cx="126" cy="115" rx="24" ry="6" />
      </g>
      </g>
      {/* the lone walker */}
      <g transform="translate(300 181)">
        <path d="M-4 0l2-13h4l3 13z" fill={BLUE} />
        <path d="M-1 0l1-8 3 8z" fill={VERM} />
        <circle cx="0" cy="-15" r="2.1" fill="#2a2020" />
        <rect x="-1" y="-19" width="2" height="3" fill="#2a2020" />
      </g>
    </>
  )
}

function Boat({ x, y, s = 1, sail }: { x: number; y: number; s?: number; sail: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-20 0q20 6 42-2l-6 9h-30z" fill="#3b2a22" />
      <path d="M-2 0v-34M10 0v-24" stroke="#3b2a22" strokeWidth="1.2" />
      <path d="M-2-34q-16 12-14 30h14z" fill={sail} />
      <path d="M10-24q10 8 9 20H10z" fill={sail} opacity="0.85" />
      <path d="M-14-22h12M-16-13h14M12-16h6M11-9h8" stroke="#3b2a22" strokeWidth="0.5" opacity="0.6" />
      <path d="M-18 11h36" stroke={PAPER} strokeWidth="1" opacity="0.5" />
    </g>
  )
}

function Roofs({ x, y, n, fill }: { x: number; y: number; n: number; fill: string }) {
  return (
    <g fill={fill}>
      {Array.from({ length: n }, (_, i) => {
        const px = x + i * 22
        const h = 8 + ((i * 7) % 3) * 5
        return (
          <g key={i}>
            <rect x={px + 3} y={y - h} width="14" height={h} opacity="0.8" />
            <path d={`M${px - 2} ${y - h}q5-1 8-6h8q3 5 8 6z`} />
          </g>
        )
      })}
    </g>
  )
}

function Harbour({ s }: { s: SceneSpec }) {
  const boats = s.boats ?? 2
  const lanterns = s.lanterns ?? 4
  return (
    <>
      <path d="M0 122q40-26 90-22 40-20 90-6 50-18 100-4 60-12 120 6v26z" fill={s.far} opacity="0.55" />
      <Roofs x={228} y={122} n={8} fill={s.near} />
      <path d="M318 122v-26l6-4 6 4v26z" fill={s.near} />
      <path d="M312 98q8-2 12-9 4 7 12 9zM314 108q6-1 10-6 4 5 10 6z" fill={s.near} />
      <rect x="0" y="121" width="400" height="79" fill={s.mid} opacity="0.5" />
      <rect x="0" y="121" width="400" height="79" fill={PAPER} opacity="0.3" />
      <g stroke={PAPER} strokeWidth="1" opacity="0.6" strokeLinecap="round">
        <path d="M20 136h60M140 132h40M250 140h70M60 156h90M220 162h50M310 152h60M30 178h70M180 184h110" />
      </g>
      {s.sun && <path d={`M${s.sun.x - 10} 128h20M${s.sun.x - 6} 134h12M${s.sun.x - 3} 140h6`} stroke={s.sun.fill} strokeWidth="1.6" opacity="0.7" />}
      {boats > 2 && <Boat x={150} y={130} s={0.45} sail="#c9a66b" />}
      {boats > 1 && <Boat x={196} y={146} s={0.8} sail="#d9b98a" />}
      <Boat x={300} y={166} s={1.35} sail={VERM} />
      {/* quay and lantern string */}
      <path d="M352 200v-44h48v44z" fill="#2a2420" />
      <path d="M344 156h56v5h-56z" fill="#3b2a22" />
      <path d="M362 156V40" stroke="#2a2420" strokeWidth="2.4" />
      <path d="M362 44Q300 70 236 30" stroke="#2a2420" strokeWidth="0.8" fill="none" />
      {Array.from({ length: lanterns }, (_, i) => {
        const t = (i + 0.6) / (lanterns + 0.4)
        const x = 362 - t * 126
        const y = 44 + 2 * t * (1 - t) * 26 * 1.6 - t * 14 + 6
        return (
          <g key={i}>
            <ellipse cx={x} cy={y + 5} rx="4.4" ry="5.4" fill={i % 3 === 2 ? '#e0a03a' : VERM} />
            <path d={`M${x - 2} ${y - 0.5}h4M${x - 2} ${y + 10.5}h4M${x} ${y + 11}v4`} stroke="#7a2c1c" strokeWidth="1" />
          </g>
        )
      })}
    </>
  )
}

const RENDER: Record<SceneType, (s: SceneSpec) => ReactNode> = {
  karst: (s) => <Karst s={s} />,
  pillars: (s) => <Pillars s={s} />,
  palace: (s) => <Palace s={s} />,
  harbour: (s) => <Harbour s={s} />,
}

export default function CityScene({ cityId }: { cityId: string }) {
  const id = useId().replace(/:/g, '')
  const s = CITY_SCENES[cityId] ?? KARST
  return (
    <svg
      className={`level-scene level-scene--${s.type}`}
      viewBox="0 0 400 200"
      preserveAspectRatio="xMaxYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={s.sky[0]} />
          <stop offset="1" stopColor={s.sky[1]} />
        </linearGradient>
        <radialGradient id={`${id}f`} cx="0.12" cy="0.36" r="0.6">
          <stop offset="0" stopColor={PAPER} stopOpacity="0.95" />
          <stop offset="0.55" stopColor={PAPER} stopOpacity="0.8" />
          <stop offset="1" stopColor={PAPER} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="400" height="200" fill={`url(#${id}s)`} />
      {s.sun && <circle cx={s.sun.x} cy={s.sun.y} r="15" fill={s.sun.fill} opacity="0.85" />}
      {s.birds && <Birds x={190} y={36} />}
      {RENDER[s.type](s)}
      {/* a wash of bare paper behind the title */}
      <rect width="400" height="200" fill={`url(#${id}f)`} />
    </svg>
  )
}
