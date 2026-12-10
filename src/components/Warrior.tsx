import '../styles/poster.css'

export type WarriorPose = 'stand' | 'walk' | 'strike'

export interface WarriorProps {
  /** Height. A number is pixels; a string is any CSS length (e.g. "100%"). */
  size?: number | string
  pose?: WarriorPose
  /** Face left instead of right. */
  flip?: boolean
  className?: string
  title?: string
}

const INK = 'var(--p-ink)'
const RED = 'var(--p-red)'
const RED_DEEP = 'var(--p-red-deep)'
const GOLD = 'var(--p-gold)'
const SKIN = '#e9c9a0'
const STEEL = 'var(--p-paper)'

/** The hero: a flat, hard-edged ancient warrior with spear and red cloak. Faces right. */
export function Warrior({ size = 120, pose = 'stand', flip = false, className, title }: WarriorProps) {
  const strike = pose === 'strike'
  return (
    <svg
      className={`poster-warrior poster-warrior--${pose}${className ? ` ${className}` : ''}`}
      viewBox="0 0 150 200"
      style={{ height: size, width: 'auto', aspectRatio: '150 / 200', transform: flip ? 'scaleX(-1)' : undefined }}
      role="img"
      aria-label={title ?? 'Warrior'}
    >
      {/* whole figure leans into the strike */}
      <g transform={strike ? 'rotate(9 62 190)' : undefined}>
        {/* cloak */}
        <g className="pw-cloak">
          <path d="M40 58 L74 58 L72 150 L10 166 Q20 104 40 58 Z" fill={RED} />
          <path d="M40 58 L52 58 L34 160 L10 166 Q20 104 40 58 Z" fill={RED_DEEP} />
        </g>

        {/* legs */}
        <g transform={strike ? 'rotate(24 51 126)' : undefined}>
          <g className="pw-leg pw-leg-b">
            <rect x="44" y="126" width="14" height="56" fill="#2b2620" />
            <path d="M42 178 H64 V190 H42 Z" fill={INK} />
          </g>
        </g>
        <g transform={strike ? 'rotate(-30 70 126)' : undefined}>
          <g className="pw-leg pw-leg-a">
            <rect x="63" y="126" width="14" height="56" fill="#2b2620" />
            <path d="M61 178 H84 V190 H61 Z" fill={INK} />
          </g>
        </g>

        <g className="pw-upper">
          {/* armoured skirt */}
          <path d="M38 110 H82 L90 148 H30 Z" fill={INK} />
          <path d="M33 134 H87 M35.500 122 H84.500" stroke={GOLD} strokeWidth="2.200" />
          <path d="M46 112 L43 147 M60 112 V147 M74 112 L77 147" stroke={GOLD} strokeWidth="1.400" />

          {/* lamellar cuirass */}
          <path d="M39 60 H81 L83 112 H37 Z" fill={INK} />
          <path d="M39 73 H82 M38.500 85 H82.500 M38 97 H83" stroke={GOLD} strokeWidth="2.200" />
          <path
            d="M46 62 V110 M53 62 V110 M60 62 V110 M67 62 V110 M74 62 V110"
            stroke={GOLD}
            strokeWidth="1.200"
            strokeDasharray="7 5"
          />
          <rect x="36" y="106" width="48" height="8" fill={RED} />
          <rect x="55" y="104" width="10" height="12" fill={GOLD} />

          {/* pauldrons */}
          <path d="M28 76 Q28 56 46 56 V76 Z" fill={GOLD} />
          <path d="M92 76 Q92 56 74 56 V76 Z" fill={GOLD} />
          <path d="M30 69 H46 M74 69 H90" stroke={INK} strokeWidth="1.600" />

          {/* head and helmet */}
          <rect x="54" y="50" width="12" height="9" fill={SKIN} />
          <rect x="49" y="32" width="23" height="22" fill={SKIN} />
          <path d="M45 38 Q45 15 60 15 Q76 15 76 38 Z" fill={INK} />
          <path d="M45 36 H53 V54 H47 Z" fill={INK} />
          <rect x="44" y="35" width="34" height="5" fill={GOLD} />
          <rect x="64" y="43" width="5" height="2.600" fill={INK} />
          {/* plume */}
          <rect x="57" y="8" width="6" height="9" fill={GOLD} />
          <path d="M60 10 Q44 -6 20 12 Q40 8 50 24 Q52 12 60 10 Z" fill={RED} />
        </g>

        {/* spear arm: rotates forward for the strike, thrusts along its own axis */}
        <g transform={strike ? 'rotate(68 100 96)' : pose === 'walk' ? 'rotate(8 100 96)' : undefined}>
          <g className="pw-thrust">
            <rect x="98" y="6" width="4.500" height="188" fill={INK} />
            <path d="M100.250 -14 L108 10 L100.250 18 L92.500 10 Z" fill={STEEL} stroke={INK} strokeWidth="2" />
            <path d="M94 20 H106.500 L104 38 H96.500 Z" fill={RED} />
            <rect x="96" y="188" width="8.500" height="6" fill={GOLD} />
          </g>
        </g>
        <g className="pw-upper">
          <path d="M82 64 L101 92" stroke={INK} strokeWidth="11" strokeLinecap="square" />
          <path d="M84 70 L96 88" stroke={GOLD} strokeWidth="1.600" />
          <rect x="94" y="89" width="13" height="12" fill={SKIN} />
        </g>
      </g>
    </svg>
  )
}

export default Warrior
