import { useId } from 'react'
import GeneralTao from './figures/GeneralTao'
import AoQin from './figures/AoQin'
import SnowLion from './figures/SnowLion'

interface Props {
  color: string
  nameZh: string
  className?: string
  bossId?: string
}

const PAINTED = {
  'general-tao': { Art: GeneralTao, label: 'General Tao, a terracotta commander lit by low sun, his army behind him' },
  'ao-qin': { Art: AoQin, label: 'Ao Qin, a dragon coiling out of the night sea with a pearl in its claw' },
  'snow-lion': { Art: SnowLion, label: 'The Snow Lion, white with a turquoise mane, on a snowy ridge' },
} as const

// Painted figure per boss id; unknown ids fall back to the generic horned demon mask in ink, tinted with the route colour, with the boss's name brushed behind it.
export default function BossFigure({ color, nameZh, className = '', bossId }: Props) {
  const id = useId().replace(/:/g, '')
  const painted = bossId && bossId in PAINTED ? PAINTED[bossId as keyof typeof PAINTED] : null
  if (painted) {
    const { Art, label } = painted
    return (
      <div className={`boss-figure boss-figure-painted boss-figure--${bossId} ${className}`} style={{ ['--boss-tint' as string]: color }}>
        <span className="boss-figure-glyph" aria-hidden="true">
          {nameZh}
        </span>
        <svg className="boss-figure-svg" viewBox="0 0 200 220" role="img" aria-label={label}>
          <Art uid={id} color={color} />
        </svg>
      </div>
    )
  }
  return (
    <div className={`boss-figure ${className}`} style={{ ['--boss-tint' as string]: color }}>
      <span className="boss-figure-glyph" aria-hidden="true">
        {nameZh}
      </span>
      <svg className="boss-figure-svg" viewBox="0 0 200 220" role="img" aria-label="Ink mask of the boss">
        <defs>
          <filter id={`rough-${id}`} x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="7" />
            <feDisplacementMap in="SourceGraphic" scale="7" />
          </filter>
          <radialGradient id={`face-${id}`} cx="50%" cy="40%" r="65%">
            <stop offset="0%" stopColor={color} stopOpacity="0.95" />
            <stop offset="70%" stopColor={color} stopOpacity="0.75" />
            <stop offset="100%" stopColor="#0b0907" stopOpacity="0.95" />
          </radialGradient>
        </defs>
        <g filter={`url(#rough-${id})`}>
          {/* ink splash halo */}
          <path
            d="M100 6 C140 10 186 40 192 92 C198 150 160 206 100 214 C40 206 2 150 8 92 C14 40 60 10 100 6Z"
            fill="#0b0907"
            opacity="0.35"
          />
          {/* horns */}
          <path d="M52 70 C30 50 22 22 34 4 C40 28 54 42 74 52Z" fill="#0b0907" />
          <path d="M148 70 C170 50 178 22 166 4 C160 28 146 42 126 52Z" fill="#0b0907" />
          {/* face */}
          <path
            d="M100 36 C146 36 168 66 166 110 C164 150 140 186 100 198 C60 186 36 150 34 110 C32 66 54 36 100 36Z"
            fill={`url(#face-${id})`}
            stroke="#0b0907"
            strokeWidth="5"
          />
          {/* brow: angry slashes */}
          <path d="M46 84 L92 104 L88 92 Z" fill="#0b0907" />
          <path d="M154 84 L108 104 L112 92 Z" fill="#0b0907" />
          {/* eyes */}
          <path d="M58 108 C70 98 86 102 92 114 C80 122 66 120 58 108Z" fill="#f3ead8" />
          <path d="M142 108 C130 98 114 102 108 114 C120 122 134 120 142 108Z" fill="#f3ead8" />
          {/* forehead mark */}
          <path d="M100 52 L108 70 L100 84 L92 70Z" fill="#0b0907" />
          {/* nose */}
          <path d="M92 130 C96 140 104 140 108 130 C104 146 96 146 92 130Z" fill="#0b0907" opacity="0.8" />
          {/* mouth with fangs */}
          <path d="M60 152 C80 170 120 170 140 152 C128 180 72 180 60 152Z" fill="#0b0907" />
          <path d="M74 158 L80 178 L86 162Z" fill="#f3ead8" />
          <path d="M126 158 L120 178 L114 162Z" fill="#f3ead8" />
          {/* whisker strokes */}
          <path d="M40 128 C30 136 22 150 18 168" stroke="#0b0907" strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d="M160 128 C170 136 178 150 182 168" stroke="#0b0907" strokeWidth="4" fill="none" strokeLinecap="round" />
        </g>
        <circle className="boss-figure-pupil" cx="80" cy="111" r="5" fill="#0b0907" />
        <circle className="boss-figure-pupil" cx="120" cy="111" r="5" fill="#0b0907" />
      </svg>
    </div>
  )
}
