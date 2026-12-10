import { memo } from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'
import { playSfx } from '../lib/audio'
import { makeMoveGuard } from '../lib/uiSounds'

// Playback rates of the bell clip: a pentatonic scale over two octaves, one note per lantern.
const BELL_RATES = [1, 1.122, 1.26, 1.498, 1.682, 2, 2.244, 2.52, 2.996, 3.364]
const lastRung = new WeakMap<Element, number>()
const lanternMoved = makeMoveGuard()

// Swing the touched lantern (a damped pendulum, restarted each time) and ring its note.
function ring(e: ReactPointerEvent<HTMLDivElement>, index: number) {
  try {
    if (e.type === 'pointerenter') {
      // A swaying lantern drifting under a still cursor must not ring by itself.
      const moved = lanternMoved(e)
      if (e.pointerType !== 'mouse' || !moved) return
    }
    const el = e.currentTarget
    const now = performance.now()
    if (now - (lastRung.get(el) ?? 0) < 220) return
    lastRung.set(el, now)
    el.classList.remove('lantern-swing--rung')
    void el.offsetWidth
    el.classList.add('lantern-swing--rung')
    playSfx('bell', BELL_RATES[index % BELL_RATES.length])
  } catch {
    // decoration only
  }
}

// A string of red paper lanterns hanging from a sagging cord. Decorative only:
// pointer-events are off and only transform / opacity are animated.

const RIBS = Array.from({ length: 8 }, (_, i) => {
  const y = 20.5 + i * 7
  const w = 27 * Math.sqrt(Math.max(0, 1 - ((y - 45) / 30) ** 2))
  return `M${(30 - w).toFixed(1)} ${y}Q30 ${y + 3.5} ${(30 + w).toFixed(1)} ${y}`
}).join('')

const FRINGE = Array.from({ length: 7 }, (_, i) => `M${21 + i * 3} 79v${10 + (i % 2) * 2}`).join('')

// Extra cord length per lantern, in px, so they hang at slightly different heights.
const DROPS = [4, 14, 0, 10, 18, 6, 12, 2, 16, 8, 5]
const SWAY = [5.2, 6.4, 4.6, 5.8, 6.9, 4.9, 6.1, 5.5, 4.4, 6.6, 5]

function LanternSvg() {
  return (
    <svg className="lantern-svg" viewBox="0 0 60 124" aria-hidden="true">
      <path d="M30 0v10" stroke="#a87a1f" strokeWidth="1.4" />
      <rect x="19" y="10" width="22" height="6" rx="1.5" fill="url(#lantern-gold)" />
      <ellipse cx="30" cy="45" rx="27" ry="30" fill="url(#lantern-body)" />
      <path d={RIBS} fill="none" stroke="#7d120c" strokeWidth="0.8" opacity="0.4" />
      {/* gold dragon motif: a small serpentine body with head and whiskers */}
      <g fill="none" stroke="url(#lantern-gold)" strokeLinecap="round" strokeLinejoin="round">
        <path strokeWidth="2.6" d="M23 33c6-6 15-4 15 3s-13 6-13 13 8 9 15 5" />
        <path strokeWidth="1.1" d="M23 33l-5-3M23 33l-5 2M22 31l-1-5M25 31l2-5M40 54l4 2M40 54l3-3M31 30l1-3M36 31l2-3M27 45l-3-1M27 52l-3 1" />
      </g>
      <circle cx="23" cy="33" r="2.6" fill="#f2cf7a" />
      <ellipse className="lantern-dim" cx="30" cy="45" rx="27" ry="30" fill="#3a0a07" />
      <ellipse cx="18" cy="36" rx="4.5" ry="13" fill="#fff" opacity="0.2" transform="rotate(12 18 36)" />
      <rect x="20" y="74" width="20" height="5" rx="1.5" fill="url(#lantern-gold)" />
      <path d={FRINGE} stroke="#e3b955" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M30 88v12" stroke="#a87a1f" strokeWidth="1.2" />
      <path d="M30 98l-2.6 24h5.2z" fill="url(#lantern-gold)" />
    </svg>
  )
}

interface Props {
  variant?: 'title' | 'map'
  count?: number
  /** Lanterns start dark and light up one by one. */
  lightUp?: boolean
}

function Lanterns({ variant = 'title', count = 9, lightUp = false }: Props) {
  return (
    <div className={`lanterns lanterns--${variant} ${lightUp ? 'lanterns--lightup' : ''}`} aria-hidden="true">
      <svg width="0" height="0" style={{ position: 'absolute' }}>
        <defs>
          <radialGradient id="lantern-body" cx="40%" cy="34%" r="75%">
            <stop offset="0" stopColor="#ff7a45" />
            <stop offset="0.45" stopColor="#e2321f" />
            <stop offset="1" stopColor="#9c170f" />
          </radialGradient>
          <linearGradient id="lantern-gold" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#f6d98a" />
            <stop offset="0.5" stopColor="#d9a93c" />
            <stop offset="1" stopColor="#a87a1f" />
          </linearGradient>
        </defs>
      </svg>
      <svg className="lanterns-string" viewBox="0 0 100 20" preserveAspectRatio="none">
        <path d="M0 3Q50 19 100 3" fill="none" stroke="#b98a2c" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
      </svg>
      {Array.from({ length: count }, (_, i) => {
        const t = (i + 0.5) / count
        const sag = (3 + 32 * t * (1 - t)) / 20 // fraction of the string box height
        const style = {
          left: `${(t * 100).toFixed(2)}%`,
          '--sag': sag.toFixed(3),
          '--drop': `${DROPS[i % DROPS.length]}px`,
          '--i': i,
          '--sway': `${SWAY[i % SWAY.length]}s`,
        } as CSSProperties
        return (
          <div key={i} className="lantern" style={style}>
            <div
              className="lantern-swing"
              onPointerDown={(e) => ring(e, i)}
              onPointerEnter={(e) => ring(e, i)}
              onAnimationEnd={(e) => {
                if (e.animationName === 'lantern-ring') e.currentTarget.classList.remove('lantern-swing--rung')
              }}
            >
              <div className="lantern-cord" />
              <div className="lantern-glow" />
              <LanternSvg />
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default memo(Lanterns)
