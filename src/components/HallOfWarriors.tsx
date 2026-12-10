import { useEffect, useState } from 'react'
import '../styles/poster.css'
import './HallOfWarriors.css'
import type { GlobalEntry, GlobalTop } from '../game/types'
import { api } from '../lib/api'
import { GoldCloud, PaperTiger } from './Ornaments'

// Live global ranking. null while the first fetch is in flight.
export function useGlobalTop(): GlobalTop | null {
  const [data, setData] = useState<GlobalTop | null>(null)
  useEffect(() => {
    let cancelled = false
    api
      .getGlobalTop()
      .then((next) => {
        if (!cancelled) setData(next)
      })
      .catch(() => {
        if (!cancelled) setData({ top: [], me: null })
      })
    const unsubscribe = api.subscribeGlobalTop((next) => {
      if (!cancelled) setData(next)
    })
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [])
  return data
}

interface Props {
  variant?: 'panel' | 'strip'
  playerId: string
  // Pass data from useGlobalTop() when the parent already has it; otherwise the panel fetches its own.
  data?: GlobalTop | null
  onClose?: () => void
}

function Row({ entry, isMe, compact }: { entry: GlobalEntry; isMe: boolean; compact: boolean }) {
  return (
    <li className={`how-row${entry.rank <= 3 ? ' how-row--podium' : ''}${isMe ? ' how-row--me' : ''}`}>
      <span className="how-rank">{entry.rank}</span>
      <span className="how-who">
        <span className="how-name">
          {entry.name}
          {isMe && <span className="how-you"> · you</span>}
        </span>
        {!compact && (
          <span className="how-figs">
            <span>
              <b>{entry.characters}</b> chars
            </span>
            <span>
              <b>{entry.stars}</b> stars
            </span>
            <span>
              <b>{entry.bossesDefeated}</b> bosses
            </span>
          </span>
        )}
      </span>
      <span className="how-score">{entry.totalScore.toLocaleString('en-US')}</span>
    </li>
  )
}

function Body({ variant, playerId, data }: { variant: 'panel' | 'strip'; playerId: string; data: GlobalTop | null }) {
  const compact = variant === 'strip'
  const limit = compact ? 3 : 10
  if (data === null) return <p className="how-empty">Unrolling the scroll…</p>
  const rows = data.top.slice(0, limit)
  if (rows.length === 0) return <p className="how-empty">No warrior has taken a city yet</p>
  const me = data.me
  const meInList = !!me && rows.some((r) => r.playerId === me.playerId)
  return (
    <>
      <ol className="how-list">
        {rows.map((entry) => (
          <Row key={entry.playerId} entry={entry} isMe={entry.playerId === playerId} compact={compact} />
        ))}
      </ol>
      {me && !meInList && (
        <ol className="how-list how-list--pinned" aria-label="Your rank">
          <Row entry={me} isMe compact={compact} />
        </ol>
      )}
    </>
  )
}

function Inner({ variant, playerId, data, onClose }: Required<Pick<Props, 'variant' | 'playerId'>> & { data: GlobalTop | null; onClose?: () => void }) {
  return (
    <section className={`how how--${variant}`} aria-label="Hall of Warriors">
      <header className="how-head">
        {variant === 'panel' && <PaperTiger size={72} className="orn-how-tiger" />}
        <span className="poster-label">Hall of Warriors</span>
        {variant === 'panel' && <GoldCloud size={40} className="orn-how-cloud" />}
        <span className="how-live" aria-label="Updates live">
          <i /> Live
        </span>
        {onClose && (
          <button type="button" className="how-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        )}
      </header>
      {variant === 'panel' && <span className="poster-rule how-rule" />}
      <Body variant={variant} playerId={playerId} data={data} />
    </section>
  )
}

function SelfFetching(props: Required<Pick<Props, 'variant' | 'playerId'>> & { onClose?: () => void }) {
  const data = useGlobalTop()
  return <Inner {...props} data={data} />
}

export function HallOfWarriors({ variant = 'panel', playerId, data, onClose }: Props) {
  if (data !== undefined) return <Inner variant={variant} playerId={playerId} data={data} onClose={onClose} />
  return <SelfFetching variant={variant} playerId={playerId} onClose={onClose} />
}

// Full panel as a modal overlay. Escape and a click on the backdrop close it.
export function HallOfWarriorsOverlay({ playerId, data, onClose }: { playerId: string; data?: GlobalTop | null; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div
      className="how-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Hall of Warriors"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <HallOfWarriors variant="panel" playerId={playerId} data={data} onClose={onClose} />
    </div>
  )
}

// Compact top 3 with the player's global rank underneath (boss result panels).
export function HallOfWarriorsStrip({ playerId, hideWhenEmpty = false }: { playerId: string; hideWhenEmpty?: boolean }) {
  const data = useGlobalTop()
  if (hideWhenEmpty && (!data || data.top.length === 0)) return null
  return (
    <div className="how-stripwrap">
      <HallOfWarriors variant="strip" playerId={playerId} data={data} />
      {!hideWhenEmpty && data?.me && (
        <p className="how-myrank">
          Your global rank <b>#{data.me.rank}</b> · {data.me.totalScore.toLocaleString('en-US')} pts
        </p>
      )}
    </div>
  )
}

export default HallOfWarriors
