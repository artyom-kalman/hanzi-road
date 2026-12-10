import type { Tone } from '../../game/types'

export function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

export function cssVar(name: string, fallback: string): string {
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
    // hanzi-writer only parses #rgb, #rrggbb, rgb() and rgba(). The production CSS minifier
    // rewrites rgba() tokens as 8-digit hex, so convert those and reject anything else.
    const hexAlpha = /^#([0-9a-f]{8}|[0-9a-f]{4})$/i.exec(v)
    if (hexAlpha) {
      const h = hexAlpha[1].length === 4 ? hexAlpha[1].replace(/./g, '$&$&') : hexAlpha[1]
      const n = (i: number) => parseInt(h.slice(i, i + 2), 16)
      return `rgba(${n(0)}, ${n(2)}, ${n(4)}, ${+(n(6) / 255).toFixed(3)})`
    }
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v) || /^rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*(,\s*[\d.]+\s*)?\)$/i.test(v)) return v
    return fallback
  } catch {
    return fallback
  }
}

export const TONE_FALLBACK: Record<Tone, string> = {
  1: '#b3261e',
  2: '#3f7d6a',
  3: '#2f5d8a',
  4: '#7a3b78',
  5: '#8a7f72',
}

export const TONE_NAME: Record<Tone, string> = {
  1: 'first tone · high and level',
  2: 'second tone · rising',
  3: 'third tone · dipping',
  4: 'fourth tone · falling',
  5: 'neutral tone · light and short',
}

export function toneColor(tone: Tone): string {
  return `var(--tone-${tone}, ${TONE_FALLBACK[tone]})`
}

export function writerSize(max = 300): number {
  try {
    return Math.max(200, Math.min(max, window.innerWidth - 72))
  } catch {
    return max
  }
}

export function shuffle<T>(items: T[]): T[] {
  const a = items.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// Traditional 米字格 practice grid drawn behind the writing surface.
export function PracticeGrid() {
  return (
    <svg className="level-grid" viewBox="0 0 100 100" aria-hidden="true" preserveAspectRatio="none">
      <rect x="1" y="1" width="98" height="98" className="level-grid-border" />
      <line x1="0" y1="50" x2="100" y2="50" />
      <line x1="50" y1="0" x2="50" y2="100" />
      <line x1="0" y1="0" x2="100" y2="100" />
      <line x1="100" y1="0" x2="0" y2="100" />
    </svg>
  )
}

// Chao tone contours on a 5-level pitch scale, drawn left to right.
const TONE_PATHS: Record<Tone, string> = {
  1: 'M12 12 L88 12',
  2: 'M12 38 C 40 36, 64 26, 88 10',
  3: 'M12 26 C 30 44, 44 52, 56 50 C 70 48, 80 30, 88 16',
  4: 'M12 8 C 40 14, 66 34, 88 54',
  5: 'M42 36 L58 36',
}

export function ToneContour({ tone, playKey, duration = 900 }: { tone: Tone; playKey: number; duration?: number }) {
  return (
    <figure className="level-tone" aria-label={TONE_NAME[tone]}>
      <svg viewBox="0 0 100 62" className="level-tone-svg" aria-hidden="true">
        {[8, 19, 30, 41, 52].map((y) => (
          <line key={y} x1="6" x2="94" y1={y} y2={y} className="level-tone-rule" />
        ))}
        <path d={TONE_PATHS[tone]} className="level-tone-ghost" />
        <path
          key={playKey}
          d={TONE_PATHS[tone]}
          className="level-tone-path"
          pathLength={100}
          style={{ stroke: toneColor(tone), animationDuration: `${tone === 5 ? 350 : duration}ms` }}
        />
      </svg>
      <figcaption style={{ color: toneColor(tone) }}>{TONE_NAME[tone]}</figcaption>
    </figure>
  )
}

export function SoundButton({ onClick, label = 'Hear it again' }: { onClick(): void; label?: string }) {
  return (
    <button type="button" className="ink-btn ink-btn--ghost level-btn-sound" onClick={onClick}>
      <span aria-hidden="true">🔊</span> {label}
    </button>
  )
}
