import { useState } from 'react'
import type { Route } from '../../game/types'
import type { MapNode, NodeState } from './geo'
import { Warrior } from '../../components/Warrior'
import { formatCoords } from '../title/coords'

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
    <g className="map-hero-figure map-hero-poster">
      <rect className="map-hero-base" x={-4} y={-1} width={34} height={4} />
      <foreignObject x={-6} y={-50} width={40} height={52}>
        <Warrior size={50} pose="stand" className="map-hero-stand" />
        <Warrior size={50} pose="walk" className="map-hero-walk" />
      </foreignObject>
    </g>
  )
}

/** Flat poster seal for a map node. Purely presentational; state styling lives in map.css. */
export function NodeSeal({ isBoss, state, r, hanzi }: { isBoss: boolean; state: NodeState; r: number; hanzi: string }) {
  const b = r + 7
  const k = 6
  const here = (
    <path
      className="map-seal-here"
      d={`M${-b} ${-b + k}V${-b}H${-b + k}M${b - k} ${-b}H${b}V${-b + k}M${b} ${b - k}V${b}H${b - k}M${-b + k} ${b}H${-b}V${b - k}`}
    />
  )
  if (isBoss) {
    const s = r - 2
    return (
      <>
        {state === 'available' && <circle className="map-seal-orbit" r={r + 13} />}
        <rect className="map-seal-shadow" x={-s} y={-s} width={s * 2} height={s * 2} transform="translate(3 3) rotate(45)" />
        <rect className="map-node-disc map-seal-diamond" x={-s} y={-s} width={s * 2} height={s * 2} transform="rotate(45)" />
        <rect className="map-seal-inner" x={-s + 5} y={-s + 5} width={s * 2 - 10} height={s * 2 - 10} transform="rotate(45)" />
        <text className="map-node-hanzi map-boss-zh" y={1}>
          {hanzi}
        </text>
        <g className="map-seal-tag" transform={`translate(0 ${r + 9})`}>
          <rect x={-17} y={-6} width={34} height={12} />
          <text y={0.5}>BOSS</text>
          <line x1={-14} y1={0} x2={14} y2={0} />
        </g>
      </>
    )
  }
  return (
    <>
      {state === 'available' && (
        <>
          <circle className="map-seal-orbit" r={r + 7} />
          <path className="map-seal-cross" d={`M0 ${-r - 13}V${-r - 4}M0 ${r + 4}V${r + 13}M${-r - 13} 0H${-r - 4}M${r + 4} 0H${r + 13}`} />
        </>
      )}
      {here}
      <circle className="map-seal-shadow" cx={2.5} cy={2.5} r={r} />
      <circle className="map-node-disc" r={r} />
      <text className="map-node-hanzi" y={1}>
        {hanzi}
      </text>
      {state === 'locked' && (
        <g className="map-seal-lock" transform={`translate(${r - 5} ${r - 6})`}>
          <path d="M-2.5 0V-2.5a2.5 2.5 0 0 1 5 0V0" />
          <rect x={-4.5} y={0} width={9} height={7} />
        </g>
      )}
    </>
  )
}

/** Three flat marks on the upper rim; same place on every marker. */
export function NodeStars({ stars, r }: { stars: number; r: number }) {
  return (
    <g className="map-seal-stars" transform={`translate(0 ${-r - 5})`}>
      {[-10, 0, 10].map((x, i) => (
        <rect
          key={x}
          className={i < stars ? 'map-seal-star-on' : 'map-seal-star-off'}
          x={-3.2}
          y={-3.2}
          width={6.4}
          height={6.4}
          transform={`translate(${x} ${i === 1 ? -2.5 : 0}) rotate(45)`}
        />
      ))}
    </g>
  )
}

/** Cream name plate, wide-tracked uppercase. Width is estimated from the text length. */
export function NodePlate({ text, x, y, anchor = 'middle', boss = false }: { text: string; x: number; y: number; anchor?: string; boss?: boolean }) {
  const fs = boss ? 10.5 : 9
  const w = Math.round(text.length * fs * 0.86 + 10)
  const h = fs + 6
  const left = anchor === 'start' ? x - 5 : anchor === 'end' ? x - w + 5 : x - w / 2
  return (
    <g className={`map-plate ${boss ? 'map-plate-boss' : ''}`} transform={`translate(${left.toFixed(1)} ${(y - h + 3).toFixed(1)})`}>
      <rect className="map-plate-shadow" x={2} y={2} width={w} height={h} />
      <rect className="map-plate-bg" width={w} height={h} />
      <text x={w / 2} y={h / 2 + 0.5} style={{ fontSize: fs }}>
        {text}
      </text>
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
  const locked = state === 'locked'
  const total = route.levelIds.length + 1
  const archive = `${String(node.index + 1).padStart(3, '0')} / ${String(total).padStart(3, '0')}`
  return (
    <div className="map-card-wrap" role="dialog" aria-label={isBoss ? route.boss.name : `Character ${level?.hanzi}`}>
      <div className={`map-card dsp ${isBoss ? 'dsp-boss' : ''} ${locked ? 'dsp-locked' : ''}`} style={{ ['--map-route' as string]: route.color }}>
        <div className="dsp-top">
          <span className="dsp-label">
            {isBoss ? 'Warning' : 'Dispatch'} · Archive {archive}
          </span>
          <button className="map-card-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        {isBoss ? (
          <>
            <div className="dsp-hero">
              <div className="map-card-hanzi map-card-boss-zh" lang="zh">
                {route.boss.nameZh}
              </div>
              <div className="dsp-city">
                <span className="dsp-city-en">{route.boss.name}</span>
                <span className="dsp-city-py">{route.boss.title}</span>
              </div>
            </div>
            <p className="map-card-taunt">“{route.boss.taunt}”</p>
            <dl className="dsp-rows">
              <div>
                <dt>Stands at</dt>
                <dd>
                  {city?.name} <span lang="zh">{city?.nameZh}</span>
                </dd>
              </div>
              {city && (
                <div>
                  <dt>Position</dt>
                  <dd>{formatCoords(city)}</dd>
                </div>
              )}
              <div>
                <dt>To win</dt>
                <dd>
                  {route.boss.hp} strikes · {route.boss.secondsPerQuestion}s each
                </dd>
              </div>
              <div>
                <dt>Road</dt>
                <dd>{route.name}</dd>
              </div>
            </dl>
            {state === 'completed' && <div className="map-card-defeated">Defeated · 已胜</div>}
          </>
        ) : (
          <>
            <div className="dsp-hero">
              <div className="map-card-hanzi" lang="zh">
                {level?.hanzi}
              </div>
              <div className="dsp-city">
                <span className="dsp-city-zh" lang="zh">
                  {city?.nameZh}
                </span>
                <span className="dsp-city-en">{city?.name}</span>
                <span className="dsp-city-py">{city?.pinyin}</span>
              </div>
            </div>
            <dl className="dsp-rows">
              <div>
                <dt>Sound</dt>
                <dd className="map-card-pinyin">{level?.pinyin}</dd>
              </div>
              <div>
                <dt>Means</dt>
                <dd>{level?.meaning}</dd>
              </div>
              {city && (
                <div>
                  <dt>Position</dt>
                  <dd>{formatCoords(city)}</dd>
                </div>
              )}
              <div>
                <dt>Road</dt>
                <dd>{route.name}</dd>
              </div>
              <div>
                <dt>Honours</dt>
                <dd>
                  <Stars count={stars} />
                </dd>
              </div>
            </dl>
            {city && <p className="map-card-fact">{teaser(city.fact)}</p>}
          </>
        )}
        {locked && (
          <p className="dsp-lockline">
            <svg className="dsp-lock" viewBox="0 0 12 14" width="12" height="14" aria-hidden="true">
              <path d="M3 6V4a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" strokeWidth="1.6" />
              <rect x="1" y="6" width="10" height="8" fill="currentColor" />
            </svg>
            {isBoss ? `Take every city on ${route.name} first.` : 'Take the city before this one on the road first.'}
          </p>
        )}
        <button className="map-card-enter" onClick={onEnter} disabled={locked}>
          {locked
            ? 'Locked'
            : isBoss
              ? state === 'completed'
                ? 'Fight again'
                : `Face ${route.boss.name}`
              : state === 'completed'
                ? 'Practise again'
                : 'Take the city'}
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
