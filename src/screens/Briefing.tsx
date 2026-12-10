import { useEffect, useRef } from 'react'
import '../styles/poster.css'
import './briefing.css'
import { Warrior } from '../components/Warrior'
import { playSfx } from '../lib/audio'
import { narrate, stopNarration } from '../lib/narrator'

const SEEN_KEY = 'hanzi-road:briefing-seen'

export function briefingSeen(): boolean {
  try {
    return window.localStorage.getItem(SEEN_KEY) === '1'
  } catch {
    return false
  }
}

export function markBriefingSeen() {
  try {
    window.localStorage.setItem(SEEN_KEY, '1')
  } catch {
    /* private mode: show it again next time */
  }
}

const ORDERS = [
  {
    no: '01',
    glyph: '城',
    gloss: 'city',
    title: 'Take the cities.',
    text: 'Every city on the map guards one Chinese character. Tap the glowing city to march there.',
  },
  {
    no: '02',
    glyph: '写',
    gloss: 'write',
    title: 'Win the character.',
    text: 'Hear it, write it stroke by stroke with your brush, then prove you remember it.',
  },
  {
    no: '03',
    glyph: '战',
    gloss: 'battle',
    title: 'Break the guardian.',
    text: 'Each road ends in a boss who tests everything you learned on it. Beat him and choose your next road.',
  },
]

export function Briefing({ onMarch }: { onMarch(): void }) {
  const btn = useRef<HTMLButtonElement>(null)
  const done = useRef(false)
  const march = useRef(() => {})
  march.current = () => {
    if (done.current) return
    done.current = true
    try {
      playSfx('tap')
    } catch {
      /* no sound */
    }
    onMarch()
  }

  useEffect(() => {
    btn.current?.focus()
    narrate('intro', { delayMs: 300 })
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return
      e.preventDefault()
      march.current()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      stopNarration()
    }
  }, [])

  return (
    <main className="poster-root bf">
      <div className="poster-glyph bf-bg" aria-hidden="true">
        令
      </div>

      <header className="bf-head">
        <span className="poster-label poster-label--red">Orders for the campaign</span>
        <h1>Three orders, warrior.</h1>
        <span className="poster-rule" />
      </header>

      <div className="bf-warrior" aria-hidden="true">
        <Warrior size="100%" pose="stand" />
      </div>

      <ol className="bf-orders">
        {ORDERS.map((o) => (
          <li key={o.no} className="bf-order">
            <div className="bf-top">
              <span className="bf-no">{o.no}</span>
              <span className="poster-label">{o.gloss}</span>
            </div>
            <div className="poster-glyph bf-emblem" aria-hidden="true">
              {o.glyph}
            </div>
            <div className="bf-text">
              <h2>{o.title}</h2>
              <p>{o.text}</p>
            </div>
          </li>
        ))}
      </ol>

      <footer className="bf-foot">
        <span className="poster-label bf-key">Enter · Space</span>
        <button ref={btn} type="button" className="bf-btn" data-sfx="none" onClick={() => march.current()}>
          <span>March</span>
          <span aria-hidden="true">→</span>
        </button>
      </footer>

      <i className="poster-cross bf-x1" />
      <i className="poster-cross bf-x2" />
      <i className="poster-cross bf-x3" />
    </main>
  )
}

export default Briefing
