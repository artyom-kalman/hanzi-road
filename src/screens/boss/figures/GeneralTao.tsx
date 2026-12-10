interface Props {
  uid: string
  color: string
}

const CLAY_LIT = '#f7d488'
const CLAY_MID = '#c4853f'
const CLAY_DARK = '#3a1f10'
const PIT = '#120a06'

// A rank-and-file warrior, drawn once and repeated into the dark behind the general.
function Soldier({ uid }: { uid: string }) {
  return (
    <g id={`tao-soldier-${uid}`}>
      <ellipse cx="4" cy="-3" rx="5" ry="6" />
      <ellipse cx="0" cy="12" rx="11" ry="14" />
      <path d="M-30 64 C-30 38 -14 28 0 28 C14 28 30 38 30 64 L30 320 L-30 320Z" />
    </g>
  )
}

export default function GeneralTao({ uid, color }: Props) {
  const u = (n: string) => `tao-${n}-${uid}`
  const back = [18, 52, 86, 120, 154, 188]
  const mid = [0, 44, 156, 200]
  return (
    <>
      <defs>
        <linearGradient id={u('clay')} x1="0" x2="1" y1="0" y2="0.15">
          <stop offset="0" stopColor={CLAY_LIT} />
          <stop offset="0.3" stopColor="#e0a655" />
          <stop offset="0.52" stopColor={CLAY_MID} />
          <stop offset="0.72" stopColor={CLAY_DARK} />
          <stop offset="1" stopColor="#170b05" />
        </linearGradient>
        <linearGradient id={u('rank')} x1="0" x2="1">
          <stop offset="0" stopColor="#e9b25c" />
          <stop offset="0.4" stopColor="#8a5226" />
          <stop offset="0.75" stopColor="#24130a" />
        </linearGradient>
        <radialGradient id={u('sun')} cx="0" cy="0.3" r="0.9">
          <stop offset="0" stopColor="#ffcf6e" stopOpacity="0.75" />
          <stop offset="0.45" stopColor="#b7662a" stopOpacity="0.28" />
          <stop offset="1" stopColor={PIT} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={u('shade')} x1="0" x2="1">
          <stop offset="0.45" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.8" />
        </linearGradient>
        <pattern id={u('plates')} width="15" height="15" patternUnits="userSpaceOnUse" patternTransform="translate(2 4)">
          <rect x="0.7" y="0.7" width="13.6" height="13.6" rx="1.5" fill="none" stroke="#2a1408" strokeWidth="1.3" opacity="0.75" />
          <path d="M1.5 1.8 H13.5" stroke="#ffe3a0" strokeWidth="0.8" opacity="0.45" />
          <circle cx="7.5" cy="4" r="1.1" fill="#2a1408" opacity="0.8" />
          <circle cx="7.5" cy="11" r="1.1" fill="#2a1408" opacity="0.8" />
        </pattern>
        <pattern id={u('scales')} width="9" height="8" patternUnits="userSpaceOnUse">
          <rect x="0.5" y="0.5" width="8" height="7" rx="1" fill="none" stroke="#2a1408" strokeWidth="1" opacity="0.7" />
          <circle cx="4.5" cy="3" r="0.8" fill="#2a1408" opacity="0.8" />
        </pattern>
        <Soldier uid={uid} />
      </defs>

      {/* the pit and the low sun */}
      <rect width="200" height="220" fill={PIT} />
      <rect width="200" height="220" fill={`url(#${u('sun')})`} />
      <path d="M-10 28 L60 4 L78 4 L-10 70Z" fill="#ffd98a" opacity="0.12" className="bf-drift" />

      {/* the buried army */}
      <g fill={`url(#${u('rank')})`} opacity="0.42">
        {back.map((x) => (
          <use key={x} href={`#tao-soldier-${uid}`} transform={`translate(${x} 34) scale(0.36)`} />
        ))}
      </g>
      <g fill={`url(#${u('rank')})`} opacity="0.7">
        {mid.map((x) => (
          <use key={x} href={`#tao-soldier-${uid}`} transform={`translate(${x} 62) scale(0.6)`} />
        ))}
      </g>

      {/* the general */}
      <g className="bf-breathe">
        {/* body and armour */}
        <path id={u('body')} d="M14 222 C14 172 36 142 76 132 C92 142 108 142 124 132 C164 142 186 172 186 222Z" fill={`url(#${u('clay')})`} />
        <path d="M14 222 C14 172 36 142 76 132 C92 142 108 142 124 132 C164 142 186 172 186 222Z" fill={`url(#${u('plates')})`} />
        {/* shoulder guards of smaller scales */}
        <path d="M12 214 C12 172 32 146 66 136 C56 156 50 184 50 214Z" fill={`url(#${u('clay')})`} stroke="#2a1408" strokeWidth="1.5" />
        <path d="M12 214 C12 172 32 146 66 136 C56 156 50 184 50 214Z" fill={`url(#${u('scales')})`} />
        <path d="M188 214 C188 172 168 146 134 136 C144 156 150 184 150 214Z" fill="#2b170c" stroke="#120904" strokeWidth="1.5" />
        <path d="M188 214 C188 172 168 146 134 136 C144 156 150 184 150 214Z" fill={`url(#${u('scales')})`} opacity="0.6" />
        <path d="M14 222 C14 172 36 142 76 132 C92 142 108 142 124 132 C164 142 186 172 186 222Z" fill={`url(#${u('shade')})`} />
        <path d="M16 200 C18 170 36 148 64 138" fill="none" stroke="#fff0c0" strokeWidth="2" strokeLinecap="round" opacity="0.7" />

        {/* neck and scarf */}
        <path d="M82 104 L118 104 L122 132 L78 132Z" fill={`url(#${u('clay')})`} />
        <path d="M82 104 L118 104 L122 132 L78 132Z" fill="#000" opacity="0.3" />
        <path d="M70 114 C82 128 118 128 130 114 C138 122 136 136 126 140 C110 150 90 150 74 140 C64 136 62 122 70 114Z" fill={`url(#${u('clay')})`} stroke="#2a1408" strokeWidth="1.5" />
        <path d="M70 114 C82 128 118 128 130 114 C138 122 136 136 126 140 C110 150 90 150 74 140 C64 136 62 122 70 114Z" fill={color} opacity="0.4" />
        <path d="M70 114 C82 128 118 128 130 114 C138 122 136 136 126 140 C110 150 90 150 74 140 C64 136 62 122 70 114Z" fill={`url(#${u('shade')})`} />
        <path d="M72 124 C88 138 112 138 128 124 M92 144 C96 136 98 132 104 130" fill="none" stroke="#2a1408" strokeWidth="1.6" strokeLinecap="round" opacity="0.8" />

        {/* head */}
        <ellipse cx="68" cy="82" rx="5" ry="9" fill="#e9b966" stroke="#2a1408" strokeWidth="1.2" />
        <ellipse cx="132" cy="82" rx="5" ry="9" fill="#24120a" />
        <path id={u('face')} d="M70 74 C70 50 84 40 100 40 C116 40 130 50 130 74 C130 98 120 115 100 120 C80 115 70 98 70 74Z" fill={`url(#${u('clay')})`} stroke="#1e0f07" strokeWidth="1.5" />
        {/* shadow cast across the far side of the face */}
        <path d="M103 44 C118 44 130 54 130 74 C130 98 120 115 100 120 C106 110 104 104 108 98 C104 96 106 90 104 76 C108 70 104 56 103 44Z" fill="#150a04" opacity="0.62" />
        {/* hair and topknot */}
        <path d="M108 40 C104 24 112 12 123 15 C133 18 132 34 122 42Z" fill={`url(#${u('clay')})`} stroke="#1e0f07" strokeWidth="1.5" />
        <path d="M108 40 C104 24 112 12 123 15 C133 18 132 34 122 42Z" fill="#000" opacity="0.35" />
        <path d="M106 36 L125 39" stroke={color} strokeWidth="3.5" strokeLinecap="round" />
        <path d="M69 74 C66 48 84 35 100 35 C116 35 134 48 131 74 C124 58 114 52 100 52 C86 52 76 58 69 74Z" fill="#8a5527" stroke="#1e0f07" strokeWidth="1.5" />
        <path d="M100 36 C118 36 134 48 131 74 C124 58 114 52 100 52Z" fill="#0f0703" opacity="0.6" />
        <path d="M76 56 C82 46 90 42 98 41 M72 64 C78 52 88 46 100 46 M84 40 C80 44 76 48 73 54" fill="none" stroke="#ffe0a0" strokeWidth="1.1" strokeLinecap="round" opacity="0.75" />

        {/* brows, eyes, nose */}
        <path d="M76 73 C83 66 91 67 97 72" fill="none" stroke="#2a1408" strokeWidth="3" strokeLinecap="round" />
        <path d="M103 72 C109 67 117 66 124 73" fill="none" stroke="#0c0502" strokeWidth="3" strokeLinecap="round" />
        <path d="M79 80 C84 76 91 76 95 81 C90 83 84 83 79 80Z" fill="#2a1408" />
        <path d="M105 81 C109 76 116 76 121 80 C116 83 110 83 105 81Z" fill="#0c0502" />
        <g className="bf-ember">
          <circle cx="87" cy="80" r="1.7" fill="#ffe9b0" />
          <circle cx="113" cy="80" r="1.7" fill={color} />
        </g>
        <path d="M99 74 C97 84 94 92 93 97 C96 101 104 101 107 97 C106 92 103 84 101 74" fill="#d99c50" stroke="#2a1408" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M100 76 C102 86 106 92 107 97 C104 100 101 100 100 99Z" fill="#150a04" opacity="0.55" />
        <path d="M74 88 C76 98 80 104 84 108" fill="none" stroke="#fff0c0" strokeWidth="1.6" strokeLinecap="round" opacity="0.6" />

        {/* moustache, mouth, chin tuft */}
        <path d="M100 101 C94 100 84 102 77 110 C86 108 94 107 100 105.5 C106 107 114 108 123 110 C116 102 106 100 100 101Z" fill="#241006" />
        <path d="M91 110 C96 112 104 112 109 110" fill="none" stroke="#241006" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M97 113 L100 121 L103 113Z" fill="#241006" />
      </g>

      {/* dust drifting through the light */}
      <g className="bf-drift" fill="#ffdf9a">
        <ellipse cx="40" cy="196" rx="70" ry="12" opacity="0.14" />
        <circle cx="30" cy="60" r="1" opacity="0.7" />
        <circle cx="52" cy="96" r="0.8" opacity="0.6" />
        <circle cx="22" cy="120" r="1.1" opacity="0.5" />
        <circle cx="60" cy="30" r="0.8" opacity="0.6" />
      </g>
    </>
  )
}
