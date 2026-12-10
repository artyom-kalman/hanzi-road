import { useEffect, useState } from 'react'
import type { LeaderboardEntry } from '../../game/types'
import { api } from '../../lib/api'

interface Props {
  bossId: string
  playerId: string
  limit: number
  title: string
}

function top(entries: LeaderboardEntry[], limit: number) {
  return [...entries].sort((a, b) => b.score - a.score).slice(0, limit)
}

export default function Leaderboard({ bossId, playerId, limit, title }: Props) {
  const [entries, setEntries] = useState<LeaderboardEntry[] | null>(null)

  useEffect(() => {
    let cancelled = false
    api
      .getLeaderboard(bossId)
      .then((loaded) => {
        if (!cancelled) setEntries(loaded)
      })
      .catch(() => {
        if (!cancelled) setEntries([])
      })
    const unsubscribe = api.subscribeLeaderboard(bossId, (next) => {
      if (!cancelled) setEntries(next)
    })
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [bossId])

  const rows = entries ? top(entries, limit) : []

  return (
    <section className="boss-board" aria-label={title}>
      <h3 className="boss-board-title">{title}</h3>
      {entries === null ? (
        <p className="boss-board-empty">Unrolling the scroll…</p>
      ) : rows.length === 0 ? (
        <p className="boss-board-empty">No traveler has faced this foe yet.</p>
      ) : (
        <ol className="boss-board-list">
          {rows.map((entry, i) => (
            <li
              key={`${entry.playerId}-${entry.createdAt}-${i}`}
              className={`boss-board-row${entry.playerId === playerId ? ' boss-board-row-me' : ''}`}
            >
              <span className="boss-board-rank">{i + 1}</span>
              <span className="boss-board-name">
                {entry.name}
                {entry.playerId === playerId ? ' (you)' : ''}
              </span>
              <span className="boss-board-score">{entry.score}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
