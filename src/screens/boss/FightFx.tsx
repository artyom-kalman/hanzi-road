import { Warrior } from '../../components/Warrior'

/** Boss enrages at or below this share of its hit points. */
export const ENRAGE_AT = 0.4
/** Enraged questions get this share of the normal time. */
export const ENRAGE_TIME = 0.75
/** Enraged correct answers score this much more. */
export const ENRAGE_SCORE = 1.5

export function buzz(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern)
  } catch {
    // unsupported or blocked: purely cosmetic
  }
}

/** 0 at combo 1, 1 at combo 5 and above. Drives slash and shake size. */
export function comboPower(combo: number): number {
  return Math.min(1, Math.max(0, combo - 1) / 4)
}

/** The slash across the boss and the damage number rising from it. */
export function HitFx({ gained, combo, enraged }: { gained: number; combo: number; enraged: boolean }) {
  return (
    <div className="bx-hitfx" aria-hidden="true">
      <span className="bx-spark" />
      <span className="bx-slash" />
      {combo >= 3 && <span className="bx-slash bx-slash-2" />}
      <span className={`bx-dmg${enraged ? ' bx-dmg-enraged' : ''}`}>+{gained}</span>
    </div>
  )
}

/** The hero on the player's side of the arena. */
export function Hero({ state }: { state: 'idle' | 'strike' | 'stagger' }) {
  return (
    <div className={`bx-hero bx-hero-${state}`} aria-hidden="true">
      <Warrior size="100%" pose={state === 'strike' ? 'strike' : 'stand'} />
    </div>
  )
}

export function EnrageBanner({ nameZh }: { nameZh: string }) {
  return (
    <div className="bx-enrage-banner" role="status">
      <span className="bx-enrage-zh" lang="zh">
        {nameZh}
      </span>
      <span className="bx-enrage-word">ENRAGED</span>
    </div>
  )
}
