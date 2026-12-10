import { useEffect, useRef, useState } from 'react'
import type { ScreenProps } from '../game/types'
import { api } from '../lib/api'
import { isMuted, playSfx, setMusic, setMuted, stopSpeech, unlockAudio } from '../lib/audio'
import { CityPoster } from '../components/CityPoster'
import '../styles/poster.css'
import Arrive from './level/Arrive'
import Meet from './level/Meet'
import Recall from './level/Recall'
import Trace from './level/Trace'
import './level/level.css'

type Step = 'meet' | 'trace' | 'recall' | 'arrive'

const STEPS: { id: Step; zh: string; en: string }[] = [
  { id: 'meet', zh: '见', en: 'Meet' },
  { id: 'trace', zh: '写', en: 'Write' },
  { id: 'recall', zh: '忆', en: 'Recall' },
  { id: 'arrive', zh: '到', en: 'Arrive' },
]

// The city poster opens a level entered from the map. Deep links skip it (tests and previews
// land on the lesson itself) unless `&poster=1` is given.
function initialPoster(): boolean {
  try {
    const q = new URLSearchParams(window.location.search)
    return q.get('poster') === '1' || !q.has('screen')
  } catch {
    return true
  }
}

// Preview aid: `&step=trace` (or recall, arrive) opens the level on that step.
function initialStep(): Step {
  try {
    const s = new URLSearchParams(window.location.search).get('step')
    if (s === 'trace' || s === 'recall' || s === 'arrive') return s
  } catch {
    // ignore
  }
  return 'meet'
}

function scoreStars(traceMistakes: number, recallCorrect: number): 1 | 2 | 3 {
  if (traceMistakes <= 1 && recallCorrect === 3) return 3
  if (traceMistakes <= 4 && recallCorrect >= 2) return 2
  return 1
}

export default function LevelScreen({ content, levelId, navigate, onProgress }: ScreenProps & { levelId: string }) {
  const level = content.levels.find((l) => l.id === levelId)
  const city = level ? content.cities.find((c) => c.id === level.cityId) : undefined

  const [run, setRun] = useState(0)
  const [step, setStep] = useState<Step>(initialStep)
  const [poster, setPoster] = useState(initialPoster)
  const [traceMistakes, setTraceMistakes] = useState(0)
  const [stars, setStars] = useState<1 | 2 | 3>(1)
  const [saving, setSaving] = useState(false)
  const [muted, setMutedState] = useState(isMuted)
  const savedRun = useRef<number | null>(null)

  useEffect(() => {
    setMusic('level')
    return () => stopSpeech()
  }, [])

  useEffect(() => {
    stopSpeech()
  }, [step, run])

  useEffect(() => {
    if (step !== 'arrive' || !level || savedRun.current === run) return
    savedRun.current = run
    setSaving(true)
    api
      .completeLevel(level.id, stars)
      .then(onProgress)
      .catch(() => {})
      .finally(() => setSaving(false))
  }, [step, run, level, stars, onProgress])

  const toMap = () => {
    playSfx('tap')
    stopSpeech()
    navigate({ name: 'map' })
  }

  if (!level) {
    return (
      <main className="level-screen ink-paper">
        <p className="level-step-title">This road leads nowhere.</p>
        <button type="button" className="ink-btn ink-btn--seal" onClick={() => navigate({ name: 'map' })}>
          Back to the map
        </button>
      </main>
    )
  }

  if (poster && city && step === 'meet') {
    return (
      <main className="level-poster" onPointerDown={unlockAudio}>
        <CityPoster level={level} city={city} index={content.levels.indexOf(level)} total={content.levels.length} />
        <div className="level-poster-actions">
          <button type="button" className="poster-btn level-poster-back" onClick={() => navigate({ name: 'map' })}>
            ← Map
          </button>
          <button
            type="button"
            className="poster-btn"
            autoFocus
            onClick={() => {
              playSfx('begin')
              setPoster(false)
            }}
          >
            Take the city →
          </button>
        </div>
      </main>
    )
  }

  const stepIndex = STEPS.findIndex((s) => s.id === step)

  return (
    <main className="level-screen ink-paper" onPointerDown={unlockAudio}>
      <nav className="level-topbar">
        <button type="button" className="ink-btn ink-btn--ghost ink-btn--sm level-back" onClick={toMap}>
          ← Map
        </button>
        <ol className="level-steps" aria-label="Progress">
          {STEPS.map((s, i) => (
            <li
              key={s.id}
              className={`level-steps-item${i === stepIndex ? ' is-current' : ''}${i < stepIndex ? ' is-done' : ''}`}
              aria-current={i === stepIndex ? 'step' : undefined}
            >
              <span className="level-steps-zh">{s.zh}</span>
              <span className="level-steps-en">{s.en}</span>
            </li>
          ))}
        </ol>
        <button
          type="button"
          className="ink-btn ink-btn--ghost ink-btn--sm level-mute"
          aria-pressed={muted}
          aria-label={muted ? 'Unmute' : 'Mute'}
          onClick={() => {
            setMuted(!muted)
            setMutedState(!muted)
          }}
        >
          <span className="mh-mute-glyph" aria-hidden="true">
            ♪
          </span>
          <span className="mh-label" aria-hidden="true">
            {muted ? 'Off' : 'On'}
          </span>
        </button>
      </nav>

      <div className="level-body" key={`${run}-${step}`}>
        {step === 'meet' && <Meet level={level} city={city} onNext={() => setStep('trace')} />}
        {step === 'trace' && (
          <Trace
            level={level}
            onDone={(m) => {
              setTraceMistakes(m)
              setStep('recall')
            }}
          />
        )}
        {step === 'recall' && (
          <Recall
            level={level}
            levels={content.levels}
            onDone={(correct) => {
              setStars(scoreStars(traceMistakes, correct))
              setStep('arrive')
            }}
          />
        )}
        {step === 'arrive' && (
          <Arrive
            level={level}
            city={city}
            stars={stars}
            saving={saving}
            onContinue={toMap}
            onAgain={() => {
              setTraceMistakes(0)
              setRun((r) => r + 1)
              setStep('meet')
            }}
          />
        )}
      </div>
    </main>
  )
}
