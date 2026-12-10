import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Level, ScreenProps } from '../game/types'
import { api } from '../lib/api'
import { playSfx, setMusic, speak, unlockAudio } from '../lib/audio'
import { narrate, stopNarration } from '../lib/narrator'
import BossFigure from './boss/BossFigure'
import Leaderboard from './boss/Leaderboard'
import { ENRAGE_AT, ENRAGE_SCORE, ENRAGE_TIME, EnrageBanner, Hero, HitFx, buzz, comboPower } from './boss/FightFx'
import { HallOfWarriorsStrip } from '../components/HallOfWarriors'
import { formatCoords } from './title/coords'
import { buildPool, makeQuestion, multiplierFor, type Question } from './boss/questions'
import '../styles/poster.css'
import './boss/boss.css'

const MAX_HEARTS = 3
const CORRECT_PAUSE_MS = 650
const WRONG_PAUSE_MS = 1500
const END_PAUSE_MS = 900
const ENRAGE_PAUSE_MS = 1300

type Phase = 'intro' | 'fight' | 'won' | 'lost'

interface Fight {
  hp: number
  hearts: number
  score: number
  combo: number
  question: Question
  deadline: number
  // Set while the answer is being revealed; input is locked.
  feedback: { chosen: number | null; correct: boolean; gained: number; broken?: number } | null
  // Seconds allowed for the current question (shorter once the boss is enraged).
  limit: number
  enraged: boolean
  // True from the hit that enrages the boss until the next answer.
  enrageBanner: boolean
  wrongIds: string[]
  hitKey: number
  hurtKey: number
}

const PROMPTS: Record<Question['kind'], string> = {
  charToMeaning: 'What does this character mean?',
  meaningToChar: 'Which character means…',
  soundToChar: 'Which character do you hear?',
  charToPinyin: 'How is this character read?',
}

export default function BossScreen({ content, player, navigate, onProgress, routeId }: ScreenProps & { routeId: string }) {
  const route = content.routes.find((r) => r.id === routeId)
  const boss = route?.boss
  const city = boss ? content.cities.find((c) => c.id === boss.cityId) : undefined
  const pool = useMemo(() => (route ? buildPool(content, route) : []), [content, route])

  const [phase, setPhase] = useState<Phase>('intro')
  const [blow, setBlow] = useState<'won' | 'lost' | null>(null)
  const [fight, setFight] = useState<Fight | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const fightRef = useRef<Fight | null>(null)
  fightRef.current = fight
  const timers = useRef(new Set<number>())
  const submitted = useRef(false)
  const questionKey = useRef(0)

  const later = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.current.delete(id)
      fn()
    }, ms)
    timers.current.add(id)
  }, [])

  useEffect(() => {
    setMusic('boss')
    playSfx('bossIntro')
    if (boss) narrate('boss-' + boss.id, { delayMs: 900 })
    const pending = timers.current
    return () => {
      stopNarration()
      pending.forEach((id) => window.clearTimeout(id))
      pending.clear()
    }
  }, [])

  const nextQuestion = useCallback(
    (lastLevelId: string | null) => {
      questionKey.current += 1
      return makeQuestion(questionKey.current, pool, content.levels, lastLevelId)
    },
    [pool, content.levels],
  )

  const start = () => {
    if (!boss || pool.length === 0) return
    unlockAudio()
    playSfx('tap')
    submitted.current = false
    const first: Fight = {
      hp: boss.hp,
      hearts: MAX_HEARTS,
      score: 0,
      combo: 0,
      question: nextQuestion(null),
      deadline: Date.now() + boss.secondsPerQuestion * 1000,
      feedback: null,
      limit: boss.secondsPerQuestion,
      enraged: false,
      enrageBanner: false,
      wrongIds: [],
      hitKey: 0,
      hurtKey: 0,
    }
    setFight(first)
    setNow(Date.now())
    setBlow(null)
    setPhase('fight')
  }

  const finish = useCallback(
    (won: boolean, score: number) => {
      if (!boss || submitted.current) return
      submitted.current = true
      // The final blow has its own sound; let it ring before the victory cue.
      if (won) later(() => playSfx('bossWin'), 1600)
      else playSfx('bossLose')
      narrate(won ? 'boss-win' : 'boss-lose', { delayMs: 1800 })
      setBlow(won ? 'won' : 'lost')
      api
        .submitBossResult(boss.id, { score, won })
        .then(onProgress)
        .catch(() => {
          // offline or failed: the result screen still works
        })
      later(() => setPhase(won ? 'won' : 'lost'), END_PAUSE_MS)
    },
    [boss, onProgress, later],
  )

  const answer = useCallback(
    (chosen: number | null) => {
      const current = fightRef.current
      if (!boss || !current || current.feedback) return
      const correct = chosen === current.question.correctIndex
      const secondsLeft = Math.max(0, (current.deadline - Date.now()) / 1000)
      let next: Fight
      if (correct) {
        const combo = current.combo + 1
        const timeBonus = Math.round(Math.min(1, secondsLeft / current.limit) * 100)
        const gained = Math.round((100 + timeBonus) * multiplierFor(combo) * (current.enraged ? ENRAGE_SCORE : 1))
        const hp = current.hp - 1
        const enragesNow = !current.enraged && hp > 0 && hp <= boss.hp * ENRAGE_AT
        next = {
          ...current,
          hp,
          enraged: current.enraged || enragesNow,
          enrageBanner: enragesNow,
          score: current.score + gained,
          combo,
          feedback: { chosen, correct, gained },
          hitKey: current.hitKey + 1,
        }
        playSfx(next.hp <= 0 ? 'finalBlow' : 'bossHit')
        buzz(20)
      } else {
        const id = current.question.level.id
        next = {
          ...current,
          hearts: current.hearts - 1,
          combo: 0,
          enrageBanner: false,
          feedback: { chosen, correct, gained: 0, broken: current.combo },
          wrongIds: current.wrongIds.includes(id) ? current.wrongIds : [...current.wrongIds, id],
          hurtKey: current.hurtKey + 1,
        }
        playSfx('wrong')
        buzz([30, 40, 60])
      }
      fightRef.current = next
      setFight(next)

      if (next.hp <= 0) return finish(true, next.score)
      if (next.hearts <= 0) {
        // Let the player see the revealed answer before the defeat.
        later(() => finish(false, next.score), WRONG_PAUSE_MS - END_PAUSE_MS)
        return
      }
      later(
        () => {
          const latest = fightRef.current
          if (!latest) return
          const limit = boss.secondsPerQuestion * (latest.enraged ? ENRAGE_TIME : 1)
          const advanced: Fight = {
            ...latest,
            question: nextQuestion(latest.question.level.id),
            limit,
            deadline: Date.now() + limit * 1000,
            feedback: null,
          }
          fightRef.current = advanced
          setFight(advanced)
          setNow(Date.now())
        },
        !correct ? WRONG_PAUSE_MS : next.enrageBanner ? ENRAGE_PAUSE_MS : CORRECT_PAUSE_MS,
      )
    },
    [boss, finish, later, nextQuestion],
  )

  // Countdown tick and timeout.
  const activeKey = phase === 'fight' && fight && !fight.feedback ? fight.question.key : null
  const deadline = fight?.deadline ?? 0
  useEffect(() => {
    if (activeKey === null) return
    const id = window.setInterval(() => {
      const t = Date.now()
      setNow(t)
      if (t >= deadline) answer(null)
    }, 100)
    return () => window.clearInterval(id)
  }, [activeKey, deadline, answer])

  // Speak sound questions as they appear.
  const soundLevel = fight && fight.question.kind === 'soundToChar' && !fight.feedback ? fight.question.level : null
  const soundKey = soundLevel ? fight?.question.key : null
  useEffect(() => {
    if (soundLevel && soundKey != null) void speak(soundLevel).catch(() => {})
    // speak once per question
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soundKey])

  // Keys 1–4 pick an option.
  useEffect(() => {
    if (phase !== 'fight') return
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key)
      if (n >= 1 && n <= 4 && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const options = fightRef.current?.question.options.length ?? 0
        if (n <= options) {
          e.preventDefault()
          answer(n - 1)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, answer])

  const back = () => navigate({ name: 'map' })

  if (!route || !boss) {
    return (
      <main className="boss-screen boss-screen-missing">
        <p>This road leads nowhere.</p>
        <button className="ink-btn ink-btn--ghost" onClick={back}>
          Back to the map
        </button>
      </main>
    )
  }

  const tint = { ['--boss-tint' as string]: route.color }

  if (phase === 'intro') {
    const pad2 = (n: number) => String(n).padStart(2, '0')
    const routeIdx = content.routes.findIndex((r) => r.id === route.id)
    const guardianArchive = `GUARDIAN ${pad2(routeIdx >= 0 ? routeIdx + 1 : 1)} / ${pad2(content.routes.length)}`
    const guardsLabel = city ? `GUARDS ${city.name.toUpperCase()}` : route.name.toUpperCase()
    const coordsLabel = city ? formatCoords(city) : ''
    const bossVertical = boss.name.replace(/[^A-Za-z ]/g, '').trim()

    return (
      <main className="boss-screen boss-intro" style={tint}>
        <div className="pbi-backdrop" aria-hidden="true">
          <div className="poster-glyph pbi-glyph">{boss.nameZh}</div>
          <div className="poster-vertical pbi-col">{bossVertical}</div>
          <span className="poster-rule poster-rule--v pbi-rv" />
        </div>

        <header className="pbi-topbar">
          <button className="boss-back" onClick={back} aria-label="Back to the map">
            ← Map
          </button>
          <div className="pbi-top-meta">
            <span className="poster-label poster-label--light pbi-meta-accent">{guardianArchive}</span>
            <span className="poster-label poster-label--light">{guardsLabel}</span>
            {coordsLabel && <span className="poster-label poster-label--light">{coordsLabel}</span>}
          </div>
        </header>

        <span className="poster-rule pbi-rule" aria-hidden="true" />

        <div className="boss-intro-stage">
          <div className="pbi-figure-frame">
            <i className="poster-cross poster-cross--light pbi-x-tl" aria-hidden="true" />
            <i className="poster-cross poster-cross--light pbi-x-tr" aria-hidden="true" />
            <i className="poster-cross poster-cross--light pbi-x-bl" aria-hidden="true" />
            <i className="poster-cross poster-cross--light pbi-x-br" aria-hidden="true" />
            <BossFigure bossId={boss.id} color={route.color} nameZh={boss.nameZh} className="boss-figure-enter" />
            <div className="pbi-figure-foot">
              <span className="poster-label poster-label--light">{guardsLabel}</span>
              {coordsLabel && <span className="poster-label poster-label--light">{coordsLabel}</span>}
            </div>
          </div>

          <div className="boss-intro-text">
            <p className="boss-intro-city">
              {city ? (
                <>
                  Guarding <span lang="zh">{city.nameZh}</span> {city.name}
                </>
              ) : (
                route.name
              )}
            </p>
            <h1 className="boss-intro-name">
              <span className="boss-intro-zh" lang="zh">
                {boss.nameZh}
              </span>
              <span className="boss-intro-en">{boss.name}</span>
            </h1>
            <p className="boss-intro-title">{boss.title}</p>

            <span className="poster-rule pbi-rule--inner" aria-hidden="true" />

            <blockquote className="boss-taunt">“{boss.taunt}”</blockquote>

            <div className="pbi-specs">
              <span className="poster-label poster-label--light pbi-spec">HP {pad2(boss.hp)}</span>
              <span className="poster-label poster-label--light pbi-spec">{pad2(boss.secondsPerQuestion)} SEC / QUESTION</span>
              <span className="poster-label poster-label--light pbi-spec">{guardsLabel}</span>
              {coordsLabel && <span className="poster-label poster-label--light pbi-spec">{coordsLabel}</span>}
            </div>

            <p className="boss-intro-rules">
              {boss.hp} strikes to win · {MAX_HEARTS} hearts · {boss.secondsPerQuestion}s per question · {pool.length} characters
            </p>

            <span className="poster-rule pbi-rule--inner" aria-hidden="true" />

            <button className="ink-btn ink-btn--seal poster-btn boss-btn-begin" onClick={start} disabled={pool.length === 0} autoFocus>
              <span>Begin</span>
              <span className="poster-btn__arrow" aria-hidden="true">
                →
              </span>
            </button>
          </div>
        </div>

        <Leaderboard bossId={boss.id} playerId={player.id} limit={3} title="Champions of this road" />
      </main>
    )
  }

  if (phase === 'won' || phase === 'lost') {
    const won = phase === 'won'
    const wrong = (fight?.wrongIds ?? [])
      .map((id) => content.levels.find((l) => l.id === id))
      .filter((l): l is Level => !!l)
    return (
      <main className={`boss-screen boss-end ${won ? 'boss-end-won' : 'boss-end-lost'}`} style={tint}>
        <div className="boss-end-figure">
          <BossFigure bossId={boss.id} color={route.color} nameZh={boss.nameZh} className={won ? 'boss-figure-dissolve' : 'boss-figure-gloat'} />
        </div>
        <section className="boss-panel">
          <div className="boss-seal" aria-hidden="true">
            {won ? '胜' : '败'}
          </div>
          <h2 className="boss-panel-title">{won ? `${boss.name} is defeated` : `${boss.name} prevails`}</h2>
          <p className="boss-panel-score">
            Score <strong>{fight?.score ?? 0}</strong>
          </p>
          {won ? (
            <p className="boss-panel-note">The ink dissolves. The road beyond {city?.name ?? 'the gate'} lies open.</p>
          ) : (
            <>
              <p className="boss-panel-note">“{boss.taunt}” Revisit these and return:</p>
              {wrong.length > 0 && (
                <ul className="boss-wrong-list">
                  {wrong.map((l) => (
                    <li key={l.id} className="boss-wrong-item">
                      <span className="boss-wrong-hanzi" lang="zh">
                        {l.hanzi}
                      </span>
                      <span className="boss-wrong-pinyin">{l.pinyin}</span>
                      <span className="boss-wrong-meaning">{l.meaning}</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          <div className="boss-panel-actions">
            <button className="ink-btn ink-btn--seal" onClick={start} autoFocus>
              Fight again
            </button>
            <button className="ink-btn ink-btn--ghost" onClick={back}>
              Back to the map
            </button>
          </div>
        </section>
        <Leaderboard bossId={boss.id} playerId={player.id} limit={10} title="Leaderboard" />
        <HallOfWarriorsStrip playerId={player.id} />
      </main>
    )
  }

  if (!fight) return null
  const q = fight.question
  // `now` stops ticking while feedback shows, so the bar freezes at the moment of the answer.
  const secondsLeft = Math.max(0, (fight.deadline - now) / 1000)
  const fraction = Math.min(1, secondsLeft / fight.limit)
  const fb = fight.feedback
  const hit = !!fb?.correct
  const hurt = !!fb && !fb.correct
  const urgent = !fb && secondsLeft <= 2
  const power = comboPower(fight.combo)
  const fxVars = {
    ...tint,
    ['--bx-amp' as string]: `${3 + power * 5}px`,
    ['--bx-pow' as string]: String(1 + power * 0.7),
    ['--bx-combo' as string]: String(1.5 + power * 1.1),
  }
  const fxClass = `${hit ? ' bx-hit' : ''}${hurt ? ' bx-hurt' : ''}${urgent ? ' bx-urgent' : ''}${fight.enraged ? ' bx-enraged' : ''}`
  const showHanzi = q.kind === 'charToMeaning' || q.kind === 'charToPinyin'

  return (
    <main className={`boss-screen boss-fight${fight.hurtKey ? ' boss-fight-hurt' : ''}${fxClass}`} style={fxVars} key={`hurt-${fight.hurtKey}`}>
      {fight.enraged && <div className="bx-overlay bx-heat" aria-hidden="true" />}
      {hurt && <div className="bx-overlay bx-impact" aria-hidden="true" />}
      <header className="boss-hud">
        <div className="boss-hud-boss">
          <span className="boss-hud-name" lang="zh">
            {boss.nameZh}
          </span>
          <div
            className="boss-hp"
            role="progressbar"
            aria-label={`${boss.name} health`}
            aria-valuemin={0}
            aria-valuemax={boss.hp}
            aria-valuenow={fight.hp}
          >
            <div className="bx-hp-lag" style={{ transform: `scaleX(${Math.max(0, fight.hp / boss.hp)})` }} />
            <div className="boss-hp-fill" style={{ transform: `scaleX(${Math.max(0, fight.hp / boss.hp)})` }} />
            <span className="boss-hp-text">
              {fight.hp} / {boss.hp}
            </span>
          </div>
        </div>
        <div className="boss-hud-player">
          <span className="boss-hearts" aria-label={`${fight.hearts} of ${MAX_HEARTS} hearts`}>
            {Array.from({ length: MAX_HEARTS }, (_, i) => (
              <span key={i} className={`boss-heart${i < fight.hearts ? '' : ' boss-heart-lost'}`}>
                ♥
                {hurt && i === fight.hearts && (
                  <>
                    <span className="bx-shard bx-shard-l" aria-hidden="true">
                      ♥
                    </span>
                    <span className="bx-shard bx-shard-r" aria-hidden="true">
                      ♥
                    </span>
                  </>
                )}
              </span>
            ))}
          </span>
          <span className="boss-score">{fight.score}</span>
          <span className={`boss-combo${fight.combo > 1 ? ' boss-combo-on' : ''}`} key={`combo-${fight.combo}`}>
            {fight.combo > 1 ? (
              `${fight.combo} combo ×${multiplierFor(fight.combo)}`
            ) : hurt && (fb?.broken ?? 0) > 1 ? (
              <span className="bx-combo-break" aria-label="combo broken">
                <span className="bx-cb-l">{fb?.broken} com</span>
                <span className="bx-cb-r">bo</span>
              </span>
            ) : (
              'no combo'
            )}
          </span>
        </div>
      </header>

      <div className="boss-arena">
        <Hero state={hit ? 'strike' : hurt ? 'stagger' : 'idle'} />
        <div key={`hit-${fight.hitKey}`} className={hit ? 'boss-hit bx-recoil' : hurt ? 'bx-lunge' : ''}>
          <BossFigure bossId={boss.id} color={route.color} nameZh={boss.nameZh} className="boss-figure-small" />
        </div>
        {fb?.correct && <HitFx key={`gain-${q.key}`} gained={fb.gained} combo={fight.combo} enraged={fight.enraged && !fight.enrageBanner} />}
        {fight.enrageBanner && <EnrageBanner nameZh={boss.nameZh} />}
      </div>

      <div className="boss-incense" aria-hidden="true">
        <div className="boss-incense-stick" style={{ transform: `scaleX(${fraction})` }} />
        <div className="boss-incense-ember-track" style={{ transform: `translateX(${(fraction - 1) * 100}%)` }}>
          <span className="boss-incense-ember" />
        </div>
      </div>
      <p className="boss-timer-text" aria-live="off">
        {Math.ceil(secondsLeft)}s{fight.enraged ? ' · enraged ×1.5' : ''}
      </p>

      <section className="boss-question" aria-live="polite">
        <p className="boss-prompt">{PROMPTS[q.kind]}</p>
        {showHanzi && (
          <p className="boss-prompt-hanzi" lang="zh">
            {q.level.hanzi}
          </p>
        )}
        {q.kind === 'meaningToChar' && <p className="boss-prompt-meaning">“{q.level.meaning}”</p>}
        {q.kind === 'soundToChar' && (
          <button className="ink-btn ink-btn--sm boss-btn-sound" onClick={() => void speak(q.level).catch(() => {})}>
            🔊 Hear it again
          </button>
        )}
        <div className="boss-options">
          {q.options.map((opt, i) => {
            let state = ''
            if (fight.feedback) {
              if (i === q.correctIndex) state = ' boss-option-correct'
              else if (i === fight.feedback.chosen) state = ' boss-option-wrong'
              else state = ' boss-option-dim'
            }
            const isHanzi = q.kind === 'meaningToChar' || q.kind === 'soundToChar'
            return (
              <button
                key={`${q.key}-${opt.levelId}`}
                className={`boss-option${isHanzi ? ' boss-option-hanzi' : ''}${state}`}
                onClick={() => answer(i)}
                disabled={!!fight.feedback}
                lang={isHanzi ? 'zh' : undefined}
              >
                <span className="boss-option-key">{i + 1}</span>
                <span className="boss-option-label">{opt.label}</span>
              </button>
            )
          })}
        </div>
        {fight.feedback && !fight.feedback.correct && (
          <p className="boss-reveal">
            {fight.feedback.chosen === null ? 'Time burned out. ' : ''}
            <span lang="zh">{q.level.hanzi}</span> {q.level.pinyin} — {q.level.meaning}
          </p>
        )}
      </section>
      {blow && (
        <div className={`boss-blow boss-blow-${blow}`} aria-hidden="true">
          <span className="boss-blow-slash" />
          <span className="boss-blow-seal ink-seal ink-seal--lg" lang="zh">
            {blow === 'won' ? '破' : '败'}
          </span>
          <span className="boss-blow-word">{blow === 'won' ? 'Final blow!' : 'Struck down'}</span>
        </div>
      )}
    </main>
  )
}
