import HanziWriter from 'hanzi-writer'
import { useCallback, useEffect, useRef, useState } from 'react'
import { content } from '../../game/content'
import type { City, Level, Tone } from '../../game/types'
import { speak } from '../../lib/audio'
import { formatCoords } from '../title/coords'
import CityScene from './Scene'
import { cssVar, PracticeGrid, prefersReducedMotion, SoundButton, ToneContour, writerSize } from './shared'

const TONE_BADGE: Record<Tone, string> = {
  1: 'TONE 1 · HIGH & LEVEL',
  2: 'TONE 2 · RISING',
  3: 'TONE 3 · DIPPING',
  4: 'TONE 4 · FALLING',
  5: 'TONE 5 · NEUTRAL',
}

const pad = (n: number) => String(n).padStart(3, '0')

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

  const levelIndex = content.levels.findIndex((l) => l.id === level.id)
  const archiveLabel = `ARCHIVE ${pad(levelIndex >= 0 ? levelIndex + 1 : 1)} / ${pad(content.levels.length)}`
  const coordsLabel = city ? formatCoords(city) : ''
  const cityVertical = (city?.name ?? level.cityId).replace(/[^A-Za-z]/g, '')

  return (
    <section className="level-step level-meet">
      <div className="pm-backdrop" aria-hidden="true">
        <div className="poster-glyph pm-glyph">{level.hanzi}</div>
        <div className="poster-vertical pm-col">{cityVertical}</div>
        <span className="poster-rule poster-rule--v pm-rv" />
      </div>

      <div className="pm-meta-bar">
        <span className="poster-label poster-label--red">{archiveLabel}</span>
        {coordsLabel && <span className="poster-label">{coordsLabel}</span>}
        <span className="poster-label">{TONE_BADGE[level.tone]}</span>
      </div>

      <header className="level-titlecard level-scenecard">
        <CityScene cityId={level.cityId} />
        <p className="level-kicker">You arrive in</p>
        <h1 className="level-city">
          <span className="level-city-zh">{city?.nameZh ?? ''}</span>
          <span className="level-city-en">{city?.name ?? level.cityId}</span>
        </h1>
        <p className="level-city-pinyin">{city?.pinyin}</p>
      </header>

      <span className="poster-rule pm-rule" aria-hidden="true" />

      <div className="pm-square">
        <i className="poster-cross pm-x pm-x-tl" aria-hidden="true" />
        <i className="poster-cross pm-x pm-x-tr" aria-hidden="true" />
        <i className="poster-cross pm-x pm-x-bl" aria-hidden="true" />
        <i className="poster-cross pm-x pm-x-br" aria-hidden="true" />
        <div className="level-paper" style={{ width: size, height: size }}>
          <PracticeGrid />
          <div ref={writerRef} className="level-writer" aria-label={`The character ${level.hanzi}`} role="img" />
          {failed && <div className="level-fallback-char">{level.hanzi}</div>}
        </div>
      </div>

      <span className="poster-rule pm-rule" aria-hidden="true" />

      <div className={`level-reveal${revealed ? ' is-shown' : ''}`}>
        <div className="pm-readout">
          <div className="pm-readout-main">
            <span className="poster-label poster-label--red">{TONE_BADGE[level.tone]}</span>
            <p className="level-pinyin">{level.pinyin}</p>
            <p className="level-meaning">“{level.meaning}”</p>
          </div>
          <ToneContour tone={level.tone} playKey={playKey} />
        </div>
        <span className="poster-rule pm-rule--inner" aria-hidden="true" />
        <p className="level-mnemonic">{level.mnemonic}</p>
        <div className="level-actions">
          <SoundButton onClick={() => void say()} />
          <button type="button" className="ink-btn ink-btn--seal poster-btn pm-btn-next" onClick={onNext}>
            <span>Write it →</span>
          </button>
        </div>
      </div>
    </section>
  )
}
