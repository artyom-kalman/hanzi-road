import { useState } from 'react'
import type { Route } from '../../game/types'
import type { MapNode, NodeState } from './geo'

export function Stars({ count, max = 3 }: { count: number; max?: number }) {
  return (
    <span className="map-stars" aria-label={`${count} of ${max} stars`}>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={i < count ? 'map-star-on' : 'map-star-off'}>
          ★
        </span>
      ))}
    </span>
  )
}

export function HeroFigure() {
  return (
    <g className="map-hero-figure">
      <ellipse cx={0} cy={1} rx={8} ry={2.5} className="map-hero-shadow" />
      <path className="map-hero-robe" d="M-6 0 Q-5 -10 -3 -15 L3 -15 Q5 -10 6 0 Z" />
      <line className="map-hero-staff" x1={8} y1={1} x2={6} y2={-22} />
      <circle className="map-hero-face" cx={0} cy={-17.5} r={3} />
      <path className="map-hero-hat" d="M-11 -18 Q0 -29 11 -18 Q0 -20 -11 -18 Z" />
      <circle className="map-hero-bundle" cx={-6} cy={-12} r={3} />
    </g>
  )
}

interface CardProps {
  node: MapNode
  state: NodeState
  stars: number
  onEnter(): void
  onClose(): void
}

function teaser(text: string, max = 110): string {
  if (text.length <= max) return text
  return `${text.slice(0, max).replace(/\s+\S*$/, '')}…`
}

export function NodeCard({ node, state, stars, onEnter, onClose }: CardProps) {
  const { level, city, route } = node
  const isBoss = node.kind === 'boss'
  return (
    <div className="map-card-wrap" role="dialog" aria-label={isBoss ? route.boss.name : `Character ${level?.hanzi}`}>
      <div className="map-card ink-scroll ink-fade-in" style={{ ['--map-route' as string]: route.color }}>
        <button className="map-card-close" onClick={onClose} aria-label="Close">
          ×
        </button>
        {isBoss ? (
          <>
            <div className="map-card-kicker">{route.boss.title}</div>
            <div className="map-card-hanzi map-card-boss-zh">{route.boss.nameZh}</div>
            <div className="map-card-title">{route.boss.name}</div>
            <p className="map-card-taunt">“{route.boss.taunt}”</p>
            <div className="map-card-meta">
              {city?.name} {city?.nameZh} · {route.boss.hp} strikes to win · {route.boss.secondsPerQuestion}s per question
            </div>
            {state === 'completed' && <div className="map-card-defeated">Defeated · 已胜</div>}
          </>
        ) : (
          <>
            <div className="map-card-kicker">{route.name}</div>
            <div className="map-card-hanzi">{level?.hanzi}</div>
            <div className="map-card-title">
              <span className="map-card-pinyin">{level?.pinyin}</span> · {level?.meaning}
            </div>
            <div className="map-card-meta">
              {city?.name} <span lang="zh">{city?.nameZh}</span> {city?.pinyin}
            </div>
            {city && <p className="map-card-fact">{teaser(city.fact)}</p>}
            <Stars count={stars} />
          </>
        )}
        <button className="map-card-enter ink-btn ink-btn--seal" onClick={onEnter}>
          {isBoss ? (state === 'completed' ? 'Fight again' : 'Face the guardian') : state === 'completed' ? 'Practise again' : 'Begin lesson'}
        </button>
      </div>
    </div>
  )
}

export function ForkPrompt({ branches, onChoose, onClose }: { branches: Route[]; onChoose(route: Route): void; onClose(): void }) {
  return (
    <div className="map-fork-wrap" role="dialog" aria-label="Choose your road">
      <div className="map-fork ink-panel ink-fade-in">
        <div className="map-fork-zh">岔路</div>
        <h2 className="map-fork-title">Choose your road</h2>
        <p className="map-fork-sub">The guardian has fallen. The road forks ahead. You can always walk back and take the other.</p>
        <div className="map-fork-options">
          {branches.map((route) => (
            <button key={route.id} className="map-fork-option" style={{ ['--map-route' as string]: route.color }} onClick={() => onChoose(route)}>
              <span className="map-fork-swatch" />
              <span className="map-fork-name">
                {route.name} <span lang="zh">{route.nameZh}</span>
              </span>
              <span className="map-fork-desc">{route.description}</span>
            </button>
          ))}
        </div>
        <button className="map-fork-later ink-btn ink-btn--ghost ink-btn--sm" onClick={onClose}>
          Decide later
        </button>
      </div>
    </div>
  )
}

export function NameEditor({ name, onSave }: { name: string; onSave(name: string): void }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(name)
  if (!editing) {
    return (
      <button
        className="map-name"
        title="Rename your traveler"
        onClick={() => {
          setDraft(name)
          setEditing(true)
        }}
      >
        {name} <span aria-hidden="true">✎</span>
      </button>
    )
  }
  const commit = () => {
    const clean = draft.trim().slice(0, 24)
    if (clean && clean !== name) onSave(clean)
    setEditing(false)
  }
  return (
    <form
      className="map-name-form"
      onSubmit={(e) => {
        e.preventDefault()
        commit()
      }}
    >
      <input
        className="map-name-input"
        autoFocus
        value={draft}
        maxLength={24}
        aria-label="Traveler name"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Escape' && setEditing(false)}
      />
    </form>
  )
}
