import { useEffect, useState } from 'react'
import type { Level } from '../../game/types'
import { playSfx, speak } from '../../lib/audio'
import { shuffle, SoundButton } from './shared'

interface Card {
  hanzi: string
  meaning: string
}

type Kind = 'sound' | 'meaning' | 'character'

interface Question {
  kind: Kind
  options: Card[]
}

// Used only when content has too few other levels to fill four options.
const FILLER: Card[] = [
  { hanzi: '山', meaning: 'mountain' },
  { hanzi: '水', meaning: 'water' },
  { hanzi: '人', meaning: 'person' },
  { hanzi: '火', meaning: 'fire' },
  { hanzi: '日', meaning: 'sun' },
  { hanzi: '月', meaning: 'moon' },
]

function buildQuestions(level: Level, levels: Level[]): Question[] {
  const self: Card = { hanzi: level.hanzi, meaning: level.meaning }
  const pool: Card[] = []
  const seen = new Set([level.hanzi])
  const seenMeaning = new Set([level.meaning.toLowerCase()])
  // Distractors come from the game's own characters; the filler list is only a safety net.
  const candidates = levels.length >= 4 ? shuffle(levels) : [...shuffle(levels), ...shuffle(FILLER)]
  for (const c of candidates) {
    if (seen.has(c.hanzi) || seenMeaning.has(c.meaning.toLowerCase())) continue
    seen.add(c.hanzi)
    seenMeaning.add(c.meaning.toLowerCase())
    pool.push({ hanzi: c.hanzi, meaning: c.meaning })
  }
  const kinds: Kind[] = ['sound', 'meaning', 'character']
  return kinds.map((kind) => ({ kind, options: shuffle([self, ...shuffle(pool).slice(0, 3)]) }))
}

const PROMPT: Record<Kind, string> = {
  sound: 'Listen. Which character did you hear?',
  meaning: 'What does this character mean?',
  character: 'Which character means this?',
}

export default function Recall({ level, levels, onDone }: { level: Level; levels: Level[]; onDone(correct: number): void }) {
  const [questions] = useState(() => buildQuestions(level, levels))
  const [index, setIndex] = useState(0)
  const [picked, setPicked] = useState<string | null>(null)
  const [correct, setCorrect] = useState(0)
  const q = questions[index]

  useEffect(() => {
    if (q.kind !== 'sound') return
    const t = window.setTimeout(() => void speak(level, 'char'), 350)
    return () => window.clearTimeout(t)
  }, [q, level])

  function choose(card: Card) {
    if (picked) return
    setPicked(card.hanzi)
    if (card.hanzi === level.hanzi) {
      playSfx('correct')
      setCorrect((c) => c + 1)
    } else {
      playSfx('wrong')
    }
  }

  function next() {
    if (index + 1 >= questions.length) {
      onDone(correct)
      return
    }
    setIndex(index + 1)
    setPicked(null)
  }

  const showsHanzi = q.kind !== 'meaning'

  return (
    <section className="level-step level-recall">
      <p className="level-recall-count">
        Question {index + 1} of {questions.length}
      </p>
      <h2 className="level-step-title">{PROMPT[q.kind]}</h2>

      <div className="level-prompt">
        {q.kind === 'sound' && <SoundButton onClick={() => void speak(level, 'char')} label="Play sound" />}
        {q.kind === 'meaning' && <span className="level-prompt-hanzi">{level.hanzi}</span>}
        {q.kind === 'character' && <span className="level-prompt-meaning">“{level.meaning}”</span>}
      </div>

      <div className={`level-options${showsHanzi ? ' is-hanzi' : ''}`} role="group" aria-label="Answers">
        {q.options.map((card) => {
          const isRight = card.hanzi === level.hanzi
          let state = ''
          if (picked) {
            if (isRight) state = ' is-right'
            else if (picked === card.hanzi) state = ' is-wrong'
            else state = ' is-dim'
          }
          return (
            <button
              key={card.hanzi}
              type="button"
              className={`level-option${state}`}
              onClick={() => choose(card)}
              disabled={picked !== null}
            >
              {showsHanzi ? card.hanzi : card.meaning}
            </button>
          )
        })}
      </div>

      <div className="level-actions level-recall-feedback" aria-live="polite">
        {picked && (
          <>
            <p className={picked === level.hanzi ? 'level-feedback-good' : 'level-feedback-bad'}>
              {picked === level.hanzi ? '对! Correct.' : `Not quite: ${level.hanzi} (${level.pinyin}) means “${level.meaning}”.`}
            </p>
            <button type="button" className="ink-btn ink-btn--seal" onClick={next}>
              {index + 1 >= questions.length ? 'Arrive →' : 'Next →'}
            </button>
          </>
        )}
      </div>
    </section>
  )
}
