interface Props {
  uid: string
  color: string
}

const GOLD = '#e7b84f'
const NIGHT = '#04161c'

function waveRow(y: number, w: number, h: number, offset: number) {
  let d = `M${-40 + offset} ${y}`
  for (let x = -40 + offset; x < 260; x += w) d += ` q${w / 2} ${-h} ${w} 0`
  return `${d} V230 H-40Z`
}

const BODY = 'M122 222 C176 200 192 152 150 128 C112 106 156 66 112 54'

export default function AoQin({ uid, color }: Props) {
  const u = (n: string) => `ao-${n}-${uid}`
  return (
    <>
      <defs>
        <linearGradient id={u('body')} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#58d2bd" />
          <stop offset="0.5" stopColor="#12807e" />
          <stop offset="1" stopColor="#07363f" />
        </linearGradient>
        <linearGradient id={u('head')} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#7be3cb" />
          <stop offset="0.55" stopColor="#16898a" />
          <stop offset="1" stopColor="#083d48" />
        </linearGradient>
        <radialGradient id={u('pearl')} cx="0.38" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#fffbe6" />
          <stop offset="0.5" stopColor="#ffd874" />
          <stop offset="1" stopColor="#b9771d" />
        </radialGradient>
        <radialGradient id={u('glow')}>
          <stop offset="0" stopColor="#ffd874" stopOpacity="0.75" />
          <stop offset="1" stopColor="#ffd874" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={u('sky')} cx="0.3" cy="0.3" r="0.9">
          <stop offset="0" stopColor="#0f4a55" />
          <stop offset="1" stopColor={NIGHT} />
        </radialGradient>
        <linearGradient id={u('sea')} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#14606a" />
          <stop offset="1" stopColor="#031118" />
        </linearGradient>
      </defs>

      {/* night over the south sea */}
      <rect width="200" height="220" fill={`url(#${u('sky')})`} />
      <circle cx="158" cy="34" r="15" fill="#d9f3e6" opacity="0.16" />
      <circle cx="158" cy="34" r="9" fill="#e9fff4" opacity="0.3" />
      <g className="bf-drift-slow">
        <path d={waveRow(168, 34, 9, 0)} fill="#0b3a44" opacity="0.8" />
      </g>

      {/* far coil and tail rising from the water */}
      <path d="M14 224 C22 172 66 172 74 224" fill="none" stroke="#062c35" strokeWidth="22" strokeLinecap="round" />
      <path d="M14 224 C22 172 66 172 74 224" fill="none" stroke={`url(#${u('body')})`} strokeWidth="17" />
      <path d="M14 224 C22 172 66 172 74 224" fill="none" stroke={GOLD} strokeWidth="13" strokeDasharray="1.5 6" opacity="0.5" />
      <g className="bf-tail">
        <path d="M176 224 C186 196 196 190 190 168" fill="none" stroke="#12807e" strokeWidth="8" strokeLinecap="round" />
        <path d="M190 172 C180 160 182 148 192 140 C190 150 198 154 198 164 C204 156 204 146 200 140 C212 152 206 170 190 172Z" fill={color} stroke="#5a1a10" strokeWidth="1" />
      </g>

      <g className="bf-breathe">
        {/* dorsal fins, then the body with its scales and pale belly */}
        <path d={BODY} fill="none" stroke={color} strokeWidth="32" strokeDasharray="5 7" opacity="0.9" />
        <path d={BODY} fill="none" stroke="#052831" strokeWidth="25" strokeLinecap="round" />
        <path d={BODY} fill="none" stroke={`url(#${u('body')})`} strokeWidth="21" strokeLinecap="round" />
        <path d={BODY} fill="none" stroke="#052831" strokeWidth="19" strokeDasharray="1.2 5.5" opacity="0.55" />
        <path d={BODY} fill="none" stroke={GOLD} strokeWidth="5" strokeDasharray="4 2.5" opacity="0.7" transform="translate(-5 3)" />

        {/* clawed foot clutching the pearl */}
        <circle cx="104" cy="160" r="30" fill={`url(#${u('glow')})`} className="bf-ember" />
        <path d="M170 160 C150 150 136 152 122 158" fill="none" stroke="#052831" strokeWidth="11" strokeLinecap="round" />
        <path d="M170 160 C150 150 136 152 122 158" fill="none" stroke="#16898a" strokeWidth="7.5" strokeLinecap="round" />
        <circle cx="104" cy="160" r="11" fill={`url(#${u('pearl')})`} stroke="#7a4b10" strokeWidth="1" />
        <path d="M124 156 C114 142 100 142 92 150 M124 159 C116 176 100 180 92 172 M124 158 C118 162 114 160 112 160" fill="none" stroke="#0a4a50" strokeWidth="4" strokeLinecap="round" />
        <path d="M92 150 L87 156 M92 172 L87 166" stroke="#fff3cf" strokeWidth="2.6" strokeLinecap="round" />

        {/* mane streaming behind the head */}
        <path d="M112 30 C132 30 150 40 164 28 C160 44 150 50 140 52 C152 56 162 64 176 60 C166 74 148 74 136 68 C142 78 150 84 160 88 C144 92 128 84 120 70Z" fill={color} stroke="#4a140c" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M124 44 C136 46 146 44 154 38 M126 60 C138 66 150 68 162 66" fill="none" stroke={GOLD} strokeWidth="1.4" strokeLinecap="round" opacity="0.8" />

        {/* antler horns */}
        <g fill="none" stroke="#6a4310" strokeWidth="6" strokeLinecap="round">
          <path d="M102 36 C108 20 118 12 132 6 M112 22 C112 12 110 7 105 3" />
          <path d="M110 38 C124 30 138 30 150 20 M131 31 C136 24 136 17 132 12" />
        </g>
        <g fill="none" stroke={GOLD} strokeWidth="3.4" strokeLinecap="round">
          <path d="M102 36 C108 20 118 12 132 6 M112 22 C112 12 110 7 105 3" />
          <path d="M110 38 C124 30 138 30 150 20 M131 31 C136 24 136 17 132 12" />
        </g>

        {/* head in profile: long snout, open jaw */}
        <path d="M100 84 C84 86 68 84 56 78 C52 76 52 72 56 72 C70 76 86 74 96 68 L118 62 C120 74 112 82 100 84Z" fill="#0d6a70" stroke="#052831" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M60 68 C72 74 88 72 98 64 L92 62 C82 66 70 66 60 62Z" fill="#7a1512" />
        <path d="M120 34 C106 26 92 30 84 40 C72 42 58 44 46 48 C38 48 36 56 42 62 C50 68 62 66 72 62 C84 66 94 64 100 60 C110 66 124 62 126 50 C126 44 124 38 120 34Z" fill={`url(#${u('head')})`} stroke="#052831" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M52 63 L55 71 L59 64Z M64 64 L67 72 L71 63Z M78 64 L81 71 L85 64Z M62 76 L65 69 L69 77Z M76 77 L79 70 L83 77Z" fill="#fff6dc" />
        {/* nostril, brow ridge, eye */}
        <path d="M40 50 C36 46 40 42 46 44" fill="none" stroke="#052831" strokeWidth="2" strokeLinecap="round" />
        <circle cx="45" cy="53" r="1.6" fill="#052831" />
        <path d="M78 42 C86 32 100 32 108 40 C98 38 90 40 84 46Z" fill={GOLD} stroke="#6a4310" strokeWidth="1" />
        <ellipse cx="93" cy="47" rx="6.5" ry="5" fill="#fff3c0" stroke="#052831" strokeWidth="1.2" />
        <ellipse cx="92" cy="47" rx="2.2" ry="4.4" fill="#120904" className="boss-figure-pupil" />
        <ellipse cx="93" cy="47" rx="7" ry="5.5" fill="#16898a" className="bf-blink" />
        {/* beard under the jaw */}
        <path d="M72 84 C70 96 62 100 56 100 C64 104 74 100 80 92 C80 102 76 108 72 112 C84 108 92 98 94 85Z" fill={color} stroke="#4a140c" strokeWidth="1" />
        {/* long whiskers */}
        <g fill="none" stroke={GOLD} strokeWidth="2.2" strokeLinecap="round">
          <path className="bf-whisker bf-whisker-a" d="M48 54 C30 44 22 56 10 38 C6 32 8 24 14 22" />
          <path className="bf-whisker bf-whisker-b" d="M48 58 C32 70 24 62 12 80 C8 88 10 96 18 98" />
        </g>
      </g>

      {/* near waves close over the coils */}
      <g className="bf-drift">
        <path d={waveRow(196, 40, 12, 10)} fill={`url(#${u('sea')})`} />
        <path d={waveRow(196, 40, 12, 10).replace(/ V230 H-40Z/, '')} fill="none" stroke="#bfeee0" strokeWidth="1.4" opacity="0.6" />
      </g>
      <g className="bf-drift-slow">
        <path d={waveRow(210, 52, 12, -14)} fill="#031118" />
        <path d={waveRow(210, 52, 12, -14).replace(/ V230 H-40Z/, '')} fill="none" stroke={GOLD} strokeWidth="1.1" opacity="0.5" />
      </g>
    </>
  )
}
