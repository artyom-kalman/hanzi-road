import { useEffect, useState } from 'react'
import type { City, Level } from '../../game/types'
import { playSfx, speak } from '../../lib/audio'
import CityScene from './Scene'
import { prefersReducedMotion, SoundButton } from './shared'

interface Props {
  level: Level
  city: City | undefined
  stars: 1 | 2 | 3
  saving: boolean
  onContinue(): void
  onAgain(): void
}

export default function Arrive({ level, city, stars, saving, onContinue, onAgain }: Props) {
  const [stamped, setStamped] = useState(false)

  useEffect(() => {
    const reduced = prefersReducedMotion()
    const timers = [
      window.setTimeout(() => {
        setStamped(true)
        playSfx('levelComplete')
      }, reduced ? 100 : 600),
      window.setTimeout(() => void speak(level, 'word'), reduced ? 1200 : 2200),
    ]
    return () => timers.forEach((t) => window.clearTimeout(t))
  }, [level])

  return (
    <section className="level-step level-arrive">
      <header className="level-scenecard level-scenecard--arrive">
        <CityScene cityId={level.cityId} />
        <p className="level-kicker">The road brought you to</p>
        <h2 className="level-step-title">Arrived in {city?.name ?? level.cityId}</h2>
      </header>

      <div className="level-stars" aria-label={`${stars} of 3 stars`}>
        {[1, 2, 3].map((n) => (
          <span key={n} className={`level-star${n <= stars ? ' is-on' : ''}`} style={{ animationDelay: `${n * 160}ms` }}>
            ★
          </span>
        ))}
      </div>

      <div className="level-arrive-page">
        <div className={`level-seal${stamped ? ' is-stamped' : ''}`} aria-hidden="true">
          <span>{level.hanzi}</span>
          <span className="level-seal-city">{city?.nameZh ?? ''}</span>
        </div>

        <div className="level-word">
          <p className="level-word-hanzi">{level.example.hanzi}</p>
          <p className="level-word-pinyin">{level.example.pinyin}</p>
          <p className="level-word-meaning">{level.example.meaning}</p>
          <SoundButton onClick={() => void speak(level, 'word')} label="Hear the word" />
        </div>
      </div>

      {city?.fact && <p className="level-fact">{city.fact}</p>}

      <div className="level-actions">
        <button type="button" className="ink-btn ink-btn--ghost" onClick={onAgain}>
          Practice again
        </button>
        <button type="button" className="ink-btn ink-btn--seal" onClick={onContinue} disabled={saving}>
          {saving ? 'Sealing…' : 'Continue the journey →'}
        </button>
      </div>
    </section>
  )
}
