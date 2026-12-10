import HanziWriter from 'hanzi-writer'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { City, Level } from '../../game/types'
import { speak } from '../../lib/audio'
import CityScene from './Scene'
import { cssVar, PracticeGrid, prefersReducedMotion, SoundButton, ToneContour, writerSize } from './shared'

export default function Meet({ level, city, onNext }: { level: Level; city: City | undefined; onNext(): void }) {
  const writerRef = useRef<HTMLDivElement>(null)
  const [playKey, setPlayKey] = useState(0)
  const [failed, setFailed] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const [size] = useState(() => writerSize(260))

  const say = useCallback(() => {
    setPlayKey((k) => k + 1)
    return speak(level, 'char')
  }, [level])

  useEffect(() => {
    const el = writerRef.current
    if (!el) return
    el.innerHTML = ''
    let alive = true
    const reduced = prefersReducedMotion()
    const timers: number[] = []
    const writer = HanziWriter.create(el, level.hanzi, {
      width: size,
      height: size,
      padding: 14,
      showOutline: false,
      showCharacter: reduced,
      strokeColor: cssVar('--ink', '#1c1814'),
      radicalColor: cssVar('--seal', '#b3261e'),
      strokeAnimationSpeed: 1.4,
      delayBetweenStrokes: 140,
      onLoadCharDataError: () => {
        if (alive) setFailed(true)
      },
      onLoadCharDataSuccess: () => {
        if (!alive || reduced) return
        timers.push(window.setTimeout(() => alive && void writer.animateCharacter(), 500))
      },
    })
    // Reveal the pinyin and say the sound once the title card has settled.
    timers.push(
      window.setTimeout(() => {
        if (!alive) return
        setRevealed(true)
        void say()
      }, reduced ? 200 : 1300),
    )
    return () => {
      alive = false
      timers.forEach((t) => window.clearTimeout(t))
      try {
        void writer.pauseAnimation()
      } catch {
        // ignore
      }
      el.innerHTML = ''
    }
  }, [level.hanzi, size, say])

  return (
    <section className="level-step level-meet">
      <header className="level-titlecard level-scenecard">
        <CityScene cityId={level.cityId} />
        <p className="level-kicker">You arrive in</p>
        <h1 className="level-city">
          <span className="level-city-zh">{city?.nameZh ?? ''}</span>
          <span className="level-city-en">{city?.name ?? level.cityId}</span>
        </h1>
        <p className="level-city-pinyin">{city?.pinyin}</p>
      </header>

      <div className="level-paper" style={{ width: size, height: size }}>
        <PracticeGrid />
        <div ref={writerRef} className="level-writer" aria-label={`The character ${level.hanzi}`} role="img" />
        {failed && <div className="level-fallback-char">{level.hanzi}</div>}
      </div>

      <div className={`level-reveal${revealed ? ' is-shown' : ''}`}>
        <p className="level-pinyin">{level.pinyin}</p>
        <p className="level-meaning">“{level.meaning}”</p>
        <ToneContour tone={level.tone} playKey={playKey} />
        <p className="level-mnemonic">{level.mnemonic}</p>
        <div className="level-actions">
          <SoundButton onClick={() => void say()} />
          <button type="button" className="ink-btn ink-btn--seal" onClick={onNext}>
            Write it →
          </button>
        </div>
      </div>
    </section>
  )
}
