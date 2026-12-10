interface Props {
  uid: string
  color: string
}

const TURQ = '#19b3b0'
const TURQ_DARK = '#0b5f6b'
const LINE = '#1b3550'

function Curl({ x, y, r, rot = 0, fill }: { x: number; y: number; r: number; rot?: number; fill: string }) {
  const s = r / 13
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      <circle r="13" fill={fill} stroke={TURQ_DARK} strokeWidth="1.6" />
      <path d="M0 -8.5 A8.5 8.5 0 1 1 -8.5 0 A5 5 0 1 1 -1 3.5" fill="none" stroke={TURQ_DARK} strokeWidth="2" strokeLinecap="round" />
      <path d="M-7 -8 A11 11 0 0 1 6 -9.5" fill="none" stroke="#b9fff2" strokeWidth="1.5" strokeLinecap="round" opacity="0.8" />
    </g>
  )
}

export default function SnowLion({ uid, color }: Props) {
  const u = (n: string) => `sl-${n}-${uid}`
  const mane = Array.from({ length: 13 }, (_, i) => {
    const a = ((150 + i * 20) * Math.PI) / 180
    return { x: 100 + Math.cos(a) * 44, y: 94 + Math.sin(a) * 42, rot: 150 + i * 20 }
  })
  const fur = `url(#${u('fur')})`
  const turq = `url(#${u('turq')})`
  return (
    <>
      <defs>
        <linearGradient id={u('fur')} x1="0" x2="1" y1="0" y2="0.6">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.55" stopColor="#eef4fb" />
          <stop offset="1" stopColor="#9fb7d6" />
        </linearGradient>
        <linearGradient id={u('turq')} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#5ee6d4" />
          <stop offset="1" stopColor={TURQ} />
        </linearGradient>
        <linearGradient id={u('sky')} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#0c1830" />
          <stop offset="0.6" stopColor="#2c4d78" />
          <stop offset="1" stopColor="#8fb3d6" />
        </linearGradient>
        <radialGradient id={u('halo')}>
          <stop offset="0.55" stopColor={color} stopOpacity="0.55" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* thin cold light over the roof of the world */}
      <rect width="200" height="220" fill={`url(#${u('sky')})`} />
      <circle cx="160" cy="30" r="11" fill="#f4fbff" opacity="0.85" />
      <circle cx="160" cy="30" r="22" fill="#f4fbff" opacity="0.12" />
      <path d="M-10 190 L30 96 L52 132 L84 70 L120 140 L150 90 L210 180 L210 230 L-10 230Z" fill="#3d5f8c" />
      <path d="M30 96 L40 122 L33 118 L26 128 L20 120Z M84 70 L97 106 L88 100 L80 112 L72 98Z M150 90 L166 122 L156 116 L148 126 L140 112Z" fill="#f2f8ff" />
      <path d="M84 70 L120 140 L98 150 L97 106Z M150 90 L210 180 L170 170 L166 122Z" fill="#162a4a" opacity="0.5" />
      <g className="bf-drift" fill="#fff" opacity="0.2">
        <ellipse cx="50" cy="150" rx="60" ry="8" />
        <ellipse cx="170" cy="134" rx="46" ry="6" />
      </g>
      <circle cx="100" cy="94" r="74" fill={`url(#${u('halo')})`} className="bf-ember" />

      {/* snowy ridge */}
      <path d="M-10 206 C40 186 70 200 104 194 C140 188 170 198 210 184 L210 230 L-10 230Z" fill="#dfeaf6" />

      {/* tail with its turquoise plume */}
      <g className="bf-tail">
        <path d="M138 188 C172 192 186 164 170 138" fill="none" stroke={LINE} strokeWidth="12" strokeLinecap="round" />
        <path d="M138 188 C172 192 186 164 170 138" fill="none" stroke="#f6faff" strokeWidth="9" strokeLinecap="round" />
        <Curl x={182} y={132} r={11} rot={40} fill={turq} />
        <Curl x={160} y={126} r={11} rot={200} fill={turq} />
        <Curl x={172} y={114} r={12} rot={300} fill={turq} />
      </g>

      <g className="bf-breathe">
        {/* body, seated, forelegs planted */}
        <path d="M56 214 C48 168 62 138 100 134 C138 138 152 168 144 214Z" fill={fur} stroke={LINE} strokeWidth="2" />
        <path d="M66 214 L68 172 C70 160 92 160 93 172 L94 214Z M106 214 L107 172 C108 160 130 160 132 172 L134 214Z" fill={fur} stroke={LINE} strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M60 208 C60 196 100 196 98 208 C98 216 60 216 60 208Z M102 208 C100 196 140 196 140 208 C140 216 102 216 102 208Z" fill="#fff" stroke={LINE} strokeWidth="1.8" />
        <path d="M70 204 V212 M79 203 V213 M88 204 V212 M112 204 V212 M121 203 V213 M130 204 V212" stroke={LINE} strokeWidth="1.4" strokeLinecap="round" />
        <path d="M70 176 C74 170 78 176 74 182 M126 176 C122 170 118 176 122 182" fill="none" stroke={TURQ} strokeWidth="2.2" strokeLinecap="round" />

        {/* mane of curls, then the face */}
        {mane.map((m, i) => (
          <Curl key={i} x={m.x} y={m.y} r={13.5} rot={m.rot} fill={turq} />
        ))}
        <Curl x={84} y={142} r={9} rot={90} fill={turq} />
        <Curl x={116} y={142} r={9} rot={200} fill={turq} />
        <Curl x={100} y={148} r={10} rot={0} fill={turq} />

        <path d="M66 70 C62 58 70 52 80 58Z M134 70 C138 58 130 52 120 58Z" fill={fur} stroke={LINE} strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M62 92 C62 66 80 56 100 56 C120 56 138 66 138 92 C138 118 124 136 100 138 C76 136 62 118 62 92Z" fill={fur} stroke={LINE} strokeWidth="2" />
        {/* flame brows */}
        <path d="M68 84 C66 72 74 66 80 72 C82 64 92 66 97 80 C90 75 78 76 68 84Z" fill={turq} stroke={TURQ_DARK} strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M132 84 C134 72 126 66 120 72 C118 64 108 66 103 80 C110 75 122 76 132 84Z" fill={turq} stroke={TURQ_DARK} strokeWidth="1.2" strokeLinejoin="round" />
        {/* wide bright eyes */}
        <circle cx="83" cy="91" r="8" fill="#fff" stroke={LINE} strokeWidth="1.6" />
        <circle cx="117" cy="91" r="8" fill="#fff" stroke={LINE} strokeWidth="1.6" />
        <circle cx="84" cy="91" r="5" fill="#f2b632" />
        <circle cx="116" cy="91" r="5" fill="#f2b632" />
        <circle className="boss-figure-pupil" cx="84.5" cy="91" r="2.6" fill="#10131c" />
        <circle className="boss-figure-pupil" cx="115.5" cy="91" r="2.6" fill="#10131c" />
        <g className="bf-blink">
          <circle cx="83" cy="91" r="8.6" fill="#eef4fb" />
          <circle cx="117" cy="91" r="8.6" fill="#eef4fb" />
        </g>
        {/* nose and muzzle */}
        <path d="M100 82 V98" stroke="#b9c9de" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M90 102 C94 97 106 97 110 102 C108 109 103 111 100 111 C97 111 92 109 90 102Z" fill={TURQ_DARK} stroke={LINE} strokeWidth="1.2" />
        <path d="M94 101 C97 99 103 99 106 101" fill="none" stroke="#9af3e6" strokeWidth="1.2" strokeLinecap="round" />
        {/* roaring grin */}
        <path d="M72 110 C84 118 94 114 100 111 C106 114 116 118 128 110 C126 130 114 134 100 134 C86 134 74 130 72 110Z" fill="#7a1420" stroke={LINE} strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M88 126 C92 120 108 120 112 126 C108 132 92 132 88 126Z" fill={color} />
        <path d="M100 122 V130" stroke="#7a1420" strokeWidth="1" />
        <path d="M78 114 L82 125 L87 116Z M122 114 L118 125 L113 116Z M92 115 L94 120 L97 114Z M108 115 L106 120 L103 114Z" fill="#fff" stroke={LINE} strokeWidth="0.8" strokeLinejoin="round" />
        {/* whisker dots */}
        <g fill={LINE} opacity="0.6">
          <circle cx="76" cy="104" r="1" /><circle cx="80" cy="107" r="1" /><circle cx="124" cy="104" r="1" /><circle cx="120" cy="107" r="1" />
        </g>
      </g>

      {/* drifting snow */}
      <g className="bf-snow" fill="#fff">
        <circle cx="20" cy="40" r="1.3" /><circle cx="60" cy="20" r="1" /><circle cx="140" cy="60" r="1.2" />
        <circle cx="184" cy="96" r="1" /><circle cx="34" cy="110" r="1.1" /><circle cx="120" cy="24" r="0.9" />
        <circle cx="12" cy="170" r="1.2" /><circle cx="190" cy="160" r="1.1" />
      </g>
      <path d="M-10 214 C40 204 80 214 120 208 C160 204 180 212 210 206 L210 230 L-10 230Z" fill="#f4f9ff" />
    </>
  )
}
