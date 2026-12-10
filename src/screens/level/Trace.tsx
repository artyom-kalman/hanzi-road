import HanziWriter from 'hanzi-writer'
import { useEffect, useRef, useState } from 'react'
import type { Level } from '../../game/types'
import { playSfx, speak } from '../../lib/audio'
import { createBrushFx } from './brushFx'
import Scroll from './Scroll'
import { cssVar, PracticeGrid, SoundButton, writerSize } from './shared'
import './ink.css'

type Status = 'loading' | 'ready' | 'done' | 'failed'

export default function Trace({ level, onDone }: { level: Level; onDone(mistakes: number): void }) {
  const writerRef = useRef<HTMLDivElement>(null)
  const paperRef = useRef<HTMLDivElement>(null)
  const inkRef = useRef<HTMLCanvasElement>(null)
  const fxRef = useRef<HTMLDivElement>(null)
  const [size] = useState(() => writerSize(320))
  const [status, setStatus] = useState<Status>('loading')
  const [mistakes, setMistakes] = useState(0)
  const [strokeMisses, setStrokeMisses] = useState(0)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const mistakesRef = useRef(0)

  useEffect(() => {
    const el = writerRef.current
    if (!el) return
    el.innerHTML = ''
    let alive = true
    const timers: number[] = []
    const fx =
      paperRef.current && inkRef.current && fxRef.current
        ? createBrushFx(paperRef.current, inkRef.current, fxRef.current, size)
        : null
    const writer = HanziWriter.create(el, level.hanzi, {
      width: size,
      height: size,
      padding: 16,
      showOutline: true,
      showCharacter: false,
      strokeColor: cssVar('--ink', '#1c1814'),
      outlineColor: cssVar('--ink-wash-strong', 'rgba(28, 24, 20, 0.16)'),
      highlightColor: cssVar('--seal', '#b3261e'),
      // The visible line is the brush canvas (brushFx); keep hanzi-writer's own line faint.
      drawingColor: 'rgba(28, 24, 20, 0.12)',
      drawingWidth: 6,
      onLoadCharDataError: () => {
        if (alive) setStatus('failed')
      },
      onLoadCharDataSuccess: (data) => {
        if (!alive) return
        setStatus('ready')
        setProgress({ done: 0, total: data.strokes.length })
      },
    })
    void writer.quiz({
      showHintAfterMisses: 2,
      leniency: 1.15,
      onCorrectStroke: (s) => {
        if (!alive) return
        playSfx('stroke')
        fx?.strokeLanded()
        setStrokeMisses(0)
        setProgress({ done: s.strokeNum + 1, total: s.strokeNum + 1 + s.strokesRemaining })
      },
      onMistake: (s) => {
        if (!alive) return
        playSfx('wrong')
        fx?.mistake()
        mistakesRef.current = s.totalMistakes
        setMistakes(s.totalMistakes)
        setStrokeMisses(s.mistakesOnStroke)
      },
      onComplete: (summary) => {
        if (!alive) return
        mistakesRef.current = summary.totalMistakes
        setMistakes(summary.totalMistakes)
        setStatus('done')
        playSfx('characterComplete')
        fx?.complete()
        timers.push(window.setTimeout(() => alive && void speak(level, 'char'), 1900))
      },
    })
    // If the stroke data never arrives (offline, blocked CDN), offer the fallback.
    timers.push(window.setTimeout(() => alive && setStatus((s) => (s === 'loading' ? 'failed' : s)), 9000))
    return () => {
      alive = false
      fx?.destroy()
      timers.forEach((t) => window.clearTimeout(t))
      try {
        writer.cancelQuiz()
      } catch {
        // ignore
      }
      el.innerHTML = ''
    }
  }, [level, size])

  return (
    <section className="level-step level-trace">
      <h2 className="level-step-title">Write {level.hanzi}</h2>
      <p className="level-hintline">
        {status === 'loading' && 'Grinding the ink…'}
        {status === 'ready' &&
          (strokeMisses >= 2 ? 'Follow the glowing red stroke.' : 'Draw each stroke in order, the way a brush would.')}
        {status === 'done' && (mistakes === 0 ? 'Flawless brushwork.' : `Written, with ${mistakes} slip${mistakes === 1 ? '' : 's'}.`)}
        {status === 'failed' && 'The stroke guide could not be loaded.'}
      </p>

      <Scroll done={progress?.done ?? 0} total={progress?.total ?? 4} complete={status === 'done'} hanzi={level.hanzi}>
        <div ref={paperRef} className={`level-paper level-paper-trace${status === 'done' ? ' is-done' : ''}`} style={{ width: size, height: size }}>
          <PracticeGrid />
          <div ref={writerRef} className="level-writer" />
          <canvas ref={inkRef} className="level-ink" aria-hidden="true" />
          <div ref={fxRef} className="level-inkfx" aria-hidden="true" />
          {status === 'failed' && <div className="level-fallback-char level-fallback-ghost">{level.hanzi}</div>}
        </div>
      </Scroll>

      <div className="level-trace-meta">
        {progress && (
          <span>
            Stroke {Math.min(progress.done + (status === 'done' ? 0 : 1), progress.total)} / {progress.total}
          </span>
        )}
        <span>Slips: {mistakes}</span>
      </div>

      <div className="level-actions">
        <SoundButton onClick={() => void speak(level, 'char')} label="Hear it" />
        {status === 'done' ? (
          <button type="button" className="ink-btn ink-btn--seal" onClick={() => onDone(mistakesRef.current)}>
            Remember it →
          </button>
        ) : (
          <button
            type="button"
            className={`level-btn${status === 'failed' ? ' level-btn-primary' : ' level-btn-quiet'}`}
            // A skipped trace counts as a middling run.
            onClick={() => onDone(Math.max(2, mistakesRef.current))}
          >
            Skip writing
          </button>
        )}
      </div>
    </section>
  )
}
