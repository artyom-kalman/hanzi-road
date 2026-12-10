import { useId } from 'react'
import './Ornaments.css'

// Flat decorative ornaments: poster red, gold, ink. No gradients, no filters.
// Purely decorative: always aria-hidden and never catch the pointer.

const RED = 'var(--p-red, #b3211a)'
const GOLD = 'var(--p-gold, #f2b53a)'
const INK = 'var(--p-ink, #17130f)'
// "Cut-out" colour: defaults to the paper, override with --orn-cut on a parent.
const CUT = 'var(--orn-cut, #f7f1e2)'

export interface OrnamentProps {
  size?: number
  className?: string
}

const cls = (name: string, extra?: string) => `orn orn-${name}${extra ? ` ${extra}` : ''}`
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const polar = (cx: number, cy: number, r: number, deg: number) => {
  const a = (deg * Math.PI) / 180
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)].map((v) => v.toFixed(2)).join(' ')
}

/** Auspicious cloud with a curling tail. `size` is the width. */
export function GoldCloud({ size = 96, className }: OrnamentProps) {
  return (
    <svg className={cls('cloud', className)} width={size} height={size / 2} viewBox="0 0 120 60" aria-hidden="true" focusable="false">
      <path
        fill={GOLD}
        d="M2 44C20 40 30 46 44 44C36 40 36 28 48 26C50 14 68 12 74 22C86 18 96 28 90 36C104 34 112 38 118 32C114 46 96 49 84 46C70 52 50 52 40 49C26 52 12 50 2 44Z"
      />
      <path fill={GOLD} d="M28 56C44 52 60 58 78 54C64 61 42 61 28 56Z" />
      <g fill="none" stroke={CUT} strokeWidth="2.4" strokeLinecap="round">
        <path d="M49 40C47 31 61 28 63 37C64 43 55 44 56 38" />
        <path d="M72 37C71 29 84 28 84 35C84 40 77 40 78 35" />
      </g>
    </svg>
  )
}

/** Round red paper-cut medallion with a scalloped lace edge and one character. */
export function PaperCutSeal({ size = 96, className, char = '胜' }: OrnamentProps & { char?: string }) {
  return (
    <svg className={cls('seal', className)} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <g fill={RED}>
        {range(16).map((i) => {
          const [x, y] = polar(50, 50, 42, i * 22.5).split(' ')
          return <circle key={i} cx={x} cy={y} r="7.4" />
        })}
        <circle cx="50" cy="50" r="42" />
      </g>
      <g fill={CUT}>
        {range(16).map((i) => {
          const [x, y] = polar(50, 50, 42.5, i * 22.5).split(' ')
          return <circle key={i} cx={x} cy={y} r="2.3" />
        })}
        {range(16).map((i) => (
          <path key={`p${i}`} transform={`rotate(${i * 22.5 + 11.25} 50 50)`} d="M50 14C53 18 53 21 50 24C47 21 47 18 50 14Z" />
        ))}
      </g>
      <circle cx="50" cy="50" r="36.5" fill="none" stroke={CUT} strokeWidth="1.4" />
      <circle cx="50" cy="50" r="23" fill={CUT} />
      <circle cx="50" cy="50" r="20" fill="none" stroke={RED} strokeWidth="1.2" />
      <text
        x="50"
        y="51"
        fill={RED}
        fontSize="27"
        fontWeight="900"
        textAnchor="middle"
        dominantBaseline="central"
        style={{ fontFamily: "var(--p-serif-zh, 'Noto Serif SC', 'Songti SC', serif)" }}
      >
        {char}
      </text>
    </svg>
  )
}

/** Open folding fan. `size` is the width. */
export function Fan({ size = 96, className }: OrnamentProps) {
  const cx = 50
  const cy = 56
  const a0 = -164
  const a1 = -16
  const arc = (ro: number, ri: number) =>
    `M${polar(cx, cy, ro, a0)}A${ro} ${ro} 0 0 1 ${polar(cx, cy, ro, a1)}L${polar(cx, cy, ri, a1)}A${ri} ${ri} 0 0 0 ${polar(cx, cy, ri, a0)}Z`
  const ribs = range(9).map((i) => a0 + ((a1 - a0) * i) / 8)
  return (
    <svg className={cls('fan', className)} width={size} height={size * 0.62} viewBox="0 0 100 62" aria-hidden="true" focusable="false">
      <g stroke={INK} strokeWidth="2.2">
        {ribs.map((a) => (
          <path key={a} d={`M${cx} ${cy}L${polar(cx, cy, 24, a)}`} />
        ))}
      </g>
      <path fill={GOLD} d={arc(50, 21)} />
      <path fill={RED} d={arc(50, 43)} />
      <g stroke={INK} strokeWidth="0.9">
        {ribs.slice(1, -1).map((a) => (
          <path key={a} d={`M${polar(cx, cy, 21, a)}L${polar(cx, cy, 50, a)}`} />
        ))}
      </g>
      <circle cx={cx} cy={cy} r="3.4" fill={RED} />
    </svg>
  )
}

/** Gold chrysanthemum seen from above. */
export function Chrysanthemum({ size = 64, className }: OrnamentProps) {
  const petal = 'M0 -7C-7 -20 -6 -37 3 -43C8 -46 11 -40 7 -38C1 -34 4 -20 0 -7Z'
  const ring = (n: number, scale: number, offset: number) =>
    range(n).map((i) => <path key={`${n}-${i}`} d={petal} transform={`rotate(${(360 / n) * i + offset}) scale(${scale})`} />)
  return (
    <svg className={cls('mum', className)} width={size} height={size} viewBox="-50 -50 100 100" aria-hidden="true" focusable="false">
      <g fill={GOLD} stroke={CUT} strokeWidth="1" strokeLinejoin="round">
        {ring(16, 1, 0)}
        {ring(12, 0.72, 12)}
        {ring(8, 0.44, 5)}
      </g>
      <circle r="4" fill={RED} />
    </svg>
  )
}

/** Red lotus with gold edges. */
export function Lotus({ size = 72, className }: OrnamentProps) {
  const petal = 'M50 10C62 28 62 48 50 64C38 48 38 28 50 10Z'
  const side = [78, -78, 52, -52, 26, -26]
  return (
    <svg className={cls('lotus', className)} width={size} height={size * 0.76} viewBox="0 0 100 76" aria-hidden="true" focusable="false">
      <g fill={RED} stroke={GOLD} strokeWidth="2" strokeLinejoin="miter">
        {side.map((deg) => (
          <path key={deg} d={petal} transform={`rotate(${deg} 50 64) translate(50 64) scale(${1 - Math.abs(deg) / 260}) translate(-50 -64)`} />
        ))}
        <path d={petal} />
      </g>
      <g fill={GOLD}>
        <path d="M14 68H86L80 73H20Z" />
        <circle cx="50" cy="40" r="2" />
        <circle cx="45.5" cy="46" r="1.6" />
        <circle cx="54.5" cy="46" r="1.6" />
      </g>
    </svg>
  )
}

/** Striding paper-cut tiger, gold with red stripes, facing left. `size` is the width. */
export function PaperTiger({ size = 160, className }: OrnamentProps) {
  const clip = useId()
  const body = 'M44 34C60 26 96 28 118 36C126 42 126 56 118 62C100 68 70 68 50 64C42 58 40 44 44 34Z'
  const tail = 'M119 42C136 41 147 31 143 19C140 10 148 5 153 10'
  return (
    <svg className={cls('tiger', className)} width={size} height={size * 0.625} viewBox="0 0 160 100" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={clip}>
          <path d={body} />
        </clipPath>
      </defs>
      {/* tail */}
      <path d={tail} fill="none" stroke={GOLD} strokeWidth="7" strokeLinecap="round" />
      <path d={tail} fill="none" stroke={RED} strokeWidth="7" strokeDasharray="3.5 7" strokeDashoffset="-6" />
      {/* far legs */}
      <g fill={GOLD}>
        <path d="M60 58L73 60L70 85L75 91H57L60 85Z" />
        <path d="M92 60L106 61L100 85L105 91H87L90 85Z" />
      </g>
      {/* body and near legs */}
      <g fill={GOLD}>
        <path d={body} />
        <path d="M47 54L62 62L45 85L46 91H27L30 85H36Z" />
        <path d="M103 58L121 54L133 80L142 85V91H124L112 68Z" />
      </g>
      {/* body stripes */}
      <g fill={RED} clipPath={`url(#${clip})`}>
        {[58, 70, 82, 94].map((x) => (
          <path key={x} d={`M${x} 26C${x + 6} 38 ${x + 4} 47 ${x - 2} 54C${x + 1} 45 ${x} 37 ${x - 5} 27Z`} />
        ))}
        {[60, 72, 84, 96].map((x) => (
          <path key={x} d={`M${x + 4} 70C${x + 1} 62 ${x + 3} 57 ${x + 8} 52C${x + 6} 59 ${x + 7} 64 ${x + 10} 70Z`} />
        ))}
      </g>
      {/* haunch flower */}
      <g fill={RED}>
        {range(5).map((i) => {
          const [x, y] = polar(112, 46, 4.2, i * 72 - 90).split(' ')
          return <circle key={i} cx={x} cy={y} r="2.5" />
        })}
      </g>
      <circle cx="112" cy="46" r="1.7" fill={GOLD} />
      {/* leg bands and claws */}
      <g fill="none" stroke={RED} strokeWidth="2.4">
        <path d="M43 68L52 74M38 76L46 82M112 66L122 62M118 76L128 72M61 72H72M91 73H103" />
      </g>
      <g fill="none" stroke={INK} strokeWidth="1.2">
        <path d="M32 91V87M37 91V87M129 91V87M135 91V87M62 91V88M67 91V88M92 91V88M97 91V88" />
      </g>
      {/* head */}
      <g fill={GOLD}>
        <circle cx="21" cy="27" r="6" />
        <circle cx="45" cy="26" r="6" />
        <path d="M34 24C46 24 52 33 51 43C50 54 43 60 34 60C24 60 17 54 16 43C15 33 22 24 34 24Z" />
      </g>
      <g fill={RED}>
        <circle cx="21" cy="27" r="2.8" />
        <circle cx="45" cy="26" r="2.8" />
        <path d="M17 44L24 46L17 48ZM50 44L43 46L50 48ZM18 50L24 50.5L19 53.5ZM49 50L43 50.5L48 53.5Z" />
      </g>
      {/* the 王 mark on the brow */}
      <path d="M29 28H39M30 31.5H38M29 35H39M34 28V35" fill="none" stroke={RED} strokeWidth="1.8" />
      <ellipse cx="33.5" cy="51" rx="8" ry="5.5" fill={CUT} />
      <path d="M30.5 47.5H36.5L33.5 51Z" fill={RED} />
      <g fill={INK}>
        <circle cx="27" cy="41.5" r="2.3" />
        <circle cx="40" cy="41.5" r="2.3" />
      </g>
      <path d="M33.5 51V53.5M29.5 53C31 55 33 55 33.5 53.5C34 55 36 55 37.5 53" fill="none" stroke={INK} strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  )
}
