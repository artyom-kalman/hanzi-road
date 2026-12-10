import { useEffect, useState } from 'react'
import { content } from '../../game/content'
import type { City, Level } from '../../game/types'
import { playSfx, speak } from '../../lib/audio'
import { narrate, stopNarration } from '../../lib/narrator'
import { formatCoords } from '../title/coords'
import CityScene from './Scene'
import { GoldCloud, PaperCutSeal } from '../../components/Ornaments'
import { prefersReducedMotion, SoundButton } from './shared'

const pad = (n: number) => String(n).padStart(3, '0')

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
      // After the reward sound and the spoken example word, the narrator tells the city's story.
      window.setTimeout(() => narrate('city-' + level.cityId), reduced ? 3400 : 4400),
    ]
    return () => {
      timers.forEach((t) => window.clearTimeout(t))
      stopNarration()
    }
  }, [level])

  const levelIndex = content.levels.findIndex((l) => l.id === level.id)
  const archiveLabel = `ARCHIVE ${pad(levelIndex >= 0 ? levelIndex + 1 : 1)} / ${pad(content.levels.length)}`
  const coordsLabel = city ? formatCoords(city) : ''
  const cityVertical = (city?.name ?? level.cityId).replace(/[^A-Za-z]/g, '')

  return (
    <section className="level-step level-arrive">
      <div className="pa-backdrop" aria-hidden="true">
        <div className="poster-glyph pa-glyph">{level.hanzi}</div>
        <div className="poster-vertical pa-col">{cityVertical}</div>
        <span className="poster-rule poster-rule--v pa-rv" />
      </div>

      <div className="pa-meta-bar">
        <span className="poster-label poster-label--red">CITY TAKEN</span>
        <span className="poster-label">{archiveLabel}</span>
        {coordsLabel && <span className="poster-label">{coordsLabel}</span>}
      </div>

      <header className="level-scenecard level-scenecard--arrive">
        <CityScene cityId={level.cityId} />
        <p className="level-kicker">The road brought you to</p>
        <h2 className="level-step-title">Arrived in {city?.name ?? level.cityId}</h2>
      </header>

      <div className="poster-panel pa-reward-panel">
        <i className="poster-cross pa-x-tl" aria-hidden="true" />
        <i className="poster-cross pa-x-tr" aria-hidden="true" />
        <i className="poster-cross pa-x-bl" aria-hidden="true" />
        <i className="poster-cross pa-x-br" aria-hidden="true" />

        <div className="poster-panel__head pa-panel-head">
          <span className="poster-label poster-label--red">CITY TAKEN · {city?.nameZh ?? level.hanzi}</span>
          <span className="poster-label">
            0{stars} / 03 STARS
          </span>
        </div>

        <div className="level-stars" aria-label={`${stars} of 3 stars`}>
          {[1, 2, 3].map((n) => (
            <span key={n} className={`level-star${n <= stars ? ' is-on' : ''}`} style={{ animationDelay: `${n * 160}ms` }}>
              ★
            </span>
          ))}
          <GoldCloud size={74} className="orn-arrive-cloud" />
          <GoldCloud size={74} className="orn-arrive-cloud orn--flip" />
        </div>

        <span className="poster-rule pa-rule" aria-hidden="true" />

        <div className="level-arrive-page">
          <PaperCutSeal size={70} className="orn-arrive-seal" />
          <div className={`level-seal${stamped ? ' is-stamped' : ''}`} aria-hidden="true">
            <span>{level.hanzi}</span>
            <span className="level-seal-city">{city?.nameZh ?? ''}</span>
          </div>

          <div className="level-word">
            <span className="poster-label poster-label--red">CAMPAIGN WORD</span>
            <p className="level-word-hanzi">{level.example.hanzi}</p>
            <p className="level-word-pinyin">{level.example.pinyin}</p>
            <p className="level-word-meaning">{level.example.meaning}</p>
            <SoundButton onClick={() => void speak(level, 'word')} label="Hear the word" />
          </div>
        </div>

        {city?.fact && (
          <>
            <span className="poster-rule pa-rule" aria-hidden="true" />
            <p className="level-fact">{city.fact}</p>
          </>
        )}
      </div>

      <div className="level-actions">
        <button type="button" className="ink-btn ink-btn--ghost poster-btn pa-btn-again" onClick={onAgain}>
          <span>Practice again</span>
        </button>
        <button type="button" className="ink-btn ink-btn--seal poster-btn pa-btn-continue" onClick={onContinue} disabled={saving}>
          <span>{saving ? 'Sealing…' : 'Continue the journey →'}</span>
        </button>
      </div>
    </section>
  )
}
