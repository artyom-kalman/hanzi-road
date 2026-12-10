import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { GameContent, MapPresence, Progress, Route, ScreenProps, Traveler } from '../game/types'
import { api } from '../lib/api'
import { isMuted, playSfx, setMuted, setMusic, unlockAudio } from '../lib/audio'
import { narrate } from '../lib/narrator'
import Lanterns from '../components/Lanterns'
import Backdrop, { BackdropOrnaments } from './map/Backdrop'
import { buildModel, chainPath, findWalk, lockedReason, MAP_H, MAP_W, nodeState, routeOpen, type MapModel, type MapNode, type Pt } from './map/geo'
import { ForkPrompt, HeroFigure, NameEditor, NodeCard, NodePlate, NodeSeal, NodeStars } from './map/parts'
import '../styles/poster.css'
import './map/map.css'
import { HallOfWarriors, HallOfWarriorsOverlay, useGlobalTop } from '../components/HallOfWarriors'

const HERO_OFFSET = { x: 25, y: -13 }

const BACKDROP_VARS = [
  '--ink',
  '--paper-light',
  '--mist',
  '--teal',
  '--teal-soft',
  '--teal-deep',
  '--land',
  '--land-edge',
  '--azure',
  '--vermilion-deep',
  '--gold',
  '--gold-soft',
] as const

const BACKDROP_INLINE_CSS = `
.map-sea { fill: transparent; opacity: 1; }
.map-coast path { fill: none; stroke-linejoin: round; }
.map-coast-far { stroke: var(--teal-soft); stroke-width: 54; opacity: 0.28; }
.map-coast-near { stroke: var(--teal); stroke-width: 22; opacity: 0.22; }
.map-land-wash { fill: var(--land); opacity: 1; }
.map-land-edge { fill: none; stroke: var(--land-edge); stroke-width: 2.2; stroke-linejoin: round; opacity: 0.8; }
.map-river { fill: none; stroke: var(--azure); stroke-width: 2.4; stroke-linecap: round; opacity: 0.55; }
.map-mountain path { fill: var(--teal-soft); stroke: var(--teal-deep); stroke-width: 1.6; stroke-linecap: round; opacity: 0.7; }
.map-mountain .map-mountain-shade { fill: none; stroke: var(--teal-deep); stroke-width: 3; opacity: 0.3; }
.map-cloud path { fill: var(--mist); stroke: var(--teal); stroke-width: 1.2; opacity: 0.8; }
.map-cloud .map-cloud-curl { fill: none; }
.map-dragon { opacity: 0.9; }
.map-dragon path { fill: none; stroke-linecap: round; stroke-linejoin: round; }
.map-dragon .map-dragon-wave { stroke: var(--teal); stroke-width: 1.6; opacity: 0.6; }
.map-dragon .map-dragon-body { stroke: var(--vermilion-deep); stroke-width: 13; }
.map-dragon .map-dragon-belly { stroke: var(--gold-soft); stroke-width: 3; stroke-dasharray: 2 6; }
.map-dragon .map-dragon-fin, .map-dragon .map-dragon-tail { fill: var(--gold); stroke: var(--vermilion-deep); stroke-width: 1; }
.map-dragon .map-dragon-leg { stroke: var(--vermilion-deep); stroke-width: 3; }
.map-dragon .map-dragon-head { fill: var(--vermilion-deep); stroke: var(--ink); stroke-width: 1; }
.map-dragon .map-dragon-horn { stroke: var(--gold); stroke-width: 2.4; }
.map-dragon .map-dragon-whisker { stroke: var(--vermilion-deep); stroke-width: 1.4; }
.map-dragon .map-dragon-eye { fill: var(--paper-light); stroke: var(--ink); stroke-width: 1; }
.map-road path { fill: none; stroke-linecap: round; stroke-linejoin: round; }
.map-road-wash { stroke: var(--map-route); stroke-width: 14; opacity: 0.12; }
.map-road-stroke { stroke: var(--map-route); stroke-width: 5; opacity: 0.85; }
.map-road-dash { stroke: var(--paper-light); stroke-width: 1.2; stroke-dasharray: 2 9; opacity: 0.8; }
.map-road-closed .map-road-stroke { stroke-width: 3; stroke-dasharray: 8 7; opacity: 0.55; }
.map-road-closed .map-road-wash, .map-road-closed .map-road-dash { opacity: 0; }
.map-road-highlight-static .map-road-stroke { opacity: 1; stroke-dasharray: none; stroke-width: 6; }
`

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

// Static map backdrop + brushed road strokes isolated in their own SVG layer and
// rasterized once to a DPR-scaled bitmap canvas so feTurbulence/feDisplacementMap
// never re-run during idle animations, hero walks, or panning.
const MapBackdropLayer = memo(function MapBackdropLayer({
  content,
  model,
  progress,
  highlight,
}: {
  content: GameContent
  model: MapModel
  progress: Progress
  highlight: string | null
}) {
  const svgRef = useRef<SVGSVGElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const routeKey = `${content.routes.map((r) => (routeOpen(content, r, progress) ? '1' : '0')).join('')}|${highlight ?? ''}`
  const [bakedKey, setBakedKey] = useState<string | null>(null)
  const needsSvg = bakedKey !== routeKey

  useEffect(() => {
    const svg = svgRef.current
    const canvas = canvasRef.current
    if (!svg || !canvas || !needsSvg) return
    let cancelled = false

    const rootStyle = getComputedStyle(document.documentElement)
    const vars = BACKDROP_VARS.map((v) => `${v}:${rootStyle.getPropertyValue(v).trim()};`).join('')
    const clone = svg.cloneNode(true) as SVGSVGElement
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    clone.setAttribute('width', String(MAP_W))
    clone.setAttribute('height', String(MAP_H))
    const styleEl = document.createElementNS('http://www.w3.org/2000/svg', 'style')
    styleEl.textContent = `:root{${vars}}${BACKDROP_INLINE_CSS}`
    clone.insertBefore(styleEl, clone.firstChild)

    const markup = new XMLSerializer().serializeToString(clone)
    const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      if (cancelled) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = Math.round(MAP_W * dpr)
      const h = Math.round(MAP_H * dpr)
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, MAP_W, MAP_H)
      ctx.drawImage(img, 0, 0, MAP_W, MAP_H)
      setBakedKey(routeKey)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
    }
    img.src = url

    return () => {
      cancelled = true
      img.onload = null
      img.onerror = null
    }
  }, [needsSvg, routeKey])

  return (
    <>
      <canvas
        ref={canvasRef}
        className="map-canvas-backdrop"
        style={{ opacity: bakedKey ? 1 : 0 }}
        aria-hidden="true"
      />
      {needsSvg && (
        <svg
          ref={svgRef}
          className="map-svg-backdrop"
          style={bakedKey ? { visibility: 'hidden' } : undefined}
          viewBox={`0 0 ${MAP_W} ${MAP_H}`}
          preserveAspectRatio="xMidYMid meet"
          aria-hidden="true"
        >
          <defs>
            <filter id="map-rough" x="-5%" y="-5%" width="110%" height="110%">
              <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves={2} seed={4} />
              <feDisplacementMap in="SourceGraphic" scale={4} />
            </filter>
            <filter id="map-brush" x="-5%" y="-5%" width="110%" height="110%">
              <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={1} seed={9} result="n" />
              <feDisplacementMap in="SourceGraphic" in2="n" scale={2.5} />
            </filter>
            <filter id="map-paper">
              <feTurbulence type="fractalNoise" baseFrequency="0.6" numOctaves={3} seed={2} result="grain" />
              <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0.35  0 0 0 0 0.28  0 0 0 0 0.2  0 0 0 0.09 0" result="tint" />
              <feComposite in="tint" in2="SourceGraphic" operator="over" />
            </filter>
          </defs>

          <Backdrop />

          <g className="map-roads">
            {content.routes.map((route) => {
              const chain = model.routeChains.get(route.id) ?? []
              const open = routeOpen(content, route, progress)
              const d = chainPath(model, chain)
              const isHighlighted = highlight === route.id
              return (
                <g
                  key={route.id}
                  className={`map-road ${open ? 'map-road-open' : 'map-road-closed'} ${isHighlighted ? 'map-road-highlight-static' : ''}`}
                  style={{ ['--map-route' as string]: route.color }}
                >
                  {!isHighlighted && <path className="map-road-wash" d={d} />}
                  <path className="map-road-stroke" d={d} filter="url(#map-brush)" />
                  <path className="map-road-dash" d={d} />
                </g>
              )
            })}
          </g>
        </svg>
      )}
    </>
  )
})

export default function MapScreen({ content, progress, player, navigate, onProgress }: ScreenProps) {
  const model = useMemo(() => buildModel(content), [content])
  const viewportRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const walkPathRef = useRef<SVGPathElement>(null)
  const heroGroupRef = useRef<SVGGElement>(null)
  const walkRafRef = useRef<number | null>(null)
  const timersRef = useRef(new Set<number>())
  const presenceRef = useRef<MapPresence | null>(null)
  const dragRef = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null)
  const suppressClickRef = useRef(false)

  const initialNode =
    progress.currentNodeId && model.byId.has(progress.currentNodeId) ? progress.currentNodeId : model.startNodeId
  const [heroNode, setHeroNode] = useState<string | null>(initialNode)
  const [heroPos, setHeroPos] = useState<Pt | null>(() => {
    const n = initialNode ? model.byId.get(initialNode) : undefined
    return n ? { x: n.x, y: n.y } : null
  })
  const [walking, setWalking] = useState(false)
  const [cardNode, setCardNode] = useState<string | null>(null)
  const [shaking, setShaking] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [travelers, setTravelers] = useState<Traveler[]>([])
  const [muted, setMutedState] = useState(() => isMuted())
  const [name, setName] = useState(player.name)
  const [highlight, setHighlight] = useState<string | null>(null)
  const [forkDismissed, setForkDismissed] = useState(false)
  const [hallOpen, setHallOpen] = useState(false)
  const globalTop = useGlobalTop()
  const closeHall = useCallback(() => setHallOpen(false), [])

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id)
      fn()
    }, ms)
    timersRef.current.add(id)
    return id
  }, [])

  // Cancel any in-flight walk RAF and timers on unmount.
  useEffect(() => {
    const timers = timersRef.current
    return () => {
      if (walkRafRef.current !== null) {
        cancelAnimationFrame(walkRafRef.current)
        walkRafRef.current = null
      }
      timers.forEach((id) => window.clearTimeout(id))
      timers.clear()
    }
  }, [])

  // Audio
  useEffect(() => {
    setMusic('map')
    const unlock = () => unlockAudio()
    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])

  // Presence
  useEffect(() => {
    const presence = api.joinMap((list) => setTravelers(list))
    presenceRef.current = presence
    presence.move(initialNode)
    return () => {
      presence.leave()
      presenceRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const panTo = useCallback((p: Pt, smooth: boolean, yFraction = 0.5) => {
    const vp = viewportRef.current
    const svg = svgRef.current
    const ctm = svg?.getScreenCTM()
    if (!vp || !svg || !ctm) return
    const pt = new DOMPoint(p.x, p.y).matrixTransform(ctm)
    const box = vp.getBoundingClientRect()
    vp.scrollBy({
      left: pt.x - (box.left + box.width / 2),
      top: pt.y - (box.top + box.height * yFraction),
      behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto',
    })
  }, [])

  // Start centred on the hero.
  useLayoutEffect(() => {
    if (heroPos) panTo(heroPos, false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const states = useMemo(() => new Map(model.nodes.map((n) => [n.id, nodeState(content, n, progress)])), [model, content, progress])

  const totalStars = Object.values(progress.levels).reduce((sum, l) => sum + l.stars, 0)
  const learned = content.levels.filter((l) => progress.levels[l.id]).length

  // Fork: a defeated boss whose child routes have not been started.
  const forkBranches = useMemo(() => {
    for (const route of content.routes) {
      if (!progress.bosses[route.boss.id]) continue
      const children = content.routes.filter((r) => r.requiresRouteId === route.id)
      if (children.length < 2) continue
      if (children.some((r) => r.levelIds.some((id) => progress.levels[id]))) continue
      return children
    }
    return null
  }, [content, progress])

  const flash = (message: string) => {
    setToast(message)
    schedule(() => setToast((t) => (t === message ? null : t)), 2600)
  }

  const arrive = (nodeId: string) => {
    setHeroNode(nodeId)
    setWalking(false)
    setCardNode(nodeId)
    playSfx('paper')
    const node = model.byId.get(nodeId)
    if (node && window.innerHeight < 900) schedule(() => panTo(node, true, 0.3), 30)
    presenceRef.current?.move(nodeId)
    void api.setCurrentNode(nodeId)
    onProgress({ ...progress, currentNodeId: nodeId })
  }

  const walkTo = (target: MapNode) => {
    if (walking) return
    const from = heroNode ?? target.id
    if (from === target.id) {
      setCardNode(target.id)
      if (window.innerHeight < 900) schedule(() => panTo(target, true, 0.3), 30)
      return
    }
    setCardNode(null)
    const chain = findWalk(model, from, target.id)
    const d = chainPath(model, chain)
    playSfx('travel')
    if (prefersReducedMotion() || !d || !walkPathRef.current) {
      setHeroPos({ x: target.x, y: target.y })
      arrive(target.id)
      return
    }
    const path = walkPathRef.current
    path.setAttribute('d', d)
    const total = path.getTotalLength()
    if (!Number.isFinite(total) || total <= 0) {
      setHeroPos({ x: target.x, y: target.y })
      arrive(target.id)
      return
    }
    setWalking(true)
    const duration = Math.min(1200, Math.max(600, total * 3))
    const start = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
      const p = path.getPointAtLength(total * eased)
      heroGroupRef.current?.setAttribute(
        'transform',
        `translate(${(p.x + HERO_OFFSET.x).toFixed(1)} ${(p.y + HERO_OFFSET.y).toFixed(1)})`,
      )
      if (t < 1) {
        walkRafRef.current = requestAnimationFrame(step)
      } else {
        walkRafRef.current = null
        setHeroPos({ x: target.x, y: target.y })
        arrive(target.id)
      }
    }
    walkRafRef.current = requestAnimationFrame(step)
  }

  const onNodeActivate = (node: MapNode) => {
    if (suppressClickRef.current) return
    const state = states.get(node.id)
    if (state === 'locked') {
      setShaking(node.id)
      schedule(() => setShaking((s) => (s === node.id ? null : s)), 500)
      flash(lockedReason(content, node, model))
      playSfx('lock')
      return
    }
    // Already standing here: the card opens at once, so it gets the scroll instead of the tap.
    playSfx(!walking && heroNode === node.id ? 'paper' : 'tap')
    walkTo(node)
  }

  const chooseBranch = (route: Route) => {
    setForkDismissed(true)
    setHighlight(route.id)
    const first = model.byId.get(route.levelIds[0])
    if (first) panTo(first, true)
    schedule(() => setHighlight((h) => (h === route.id ? null : h)), 4000)
  }

  // Mouse drag to pan; touch uses native scrolling.
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return
    const vp = viewportRef.current
    if (!vp) return
    dragRef.current = { x: e.clientX, y: e.clientY, left: vp.scrollLeft, top: vp.scrollTop, moved: false }
    suppressClickRef.current = false
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current
    const vp = viewportRef.current
    if (!drag || !vp) return
    const dx = e.clientX - drag.x
    const dy = e.clientY - drag.y
    if (!drag.moved && Math.hypot(dx, dy) > 5) {
      drag.moved = true
      vp.classList.add('map-dragging')
    }
    if (drag.moved) {
      vp.scrollLeft = drag.left - dx
      vp.scrollTop = drag.top - dy
    }
  }
  const endDrag = () => {
    const drag = dragRef.current
    dragRef.current = null
    viewportRef.current?.classList.remove('map-dragging')
    if (drag?.moved) {
      suppressClickRef.current = true
      schedule(() => {
        suppressClickRef.current = false
      }, 0)
    }
  }

  const others = travelers.filter((t) => t.playerId !== player.id && t.nodeId && model.byId.has(t.nodeId))
  const othersByNode = new Map<string, Traveler[]>()
  for (const t of others) othersByNode.set(t.nodeId!, [...(othersByNode.get(t.nodeId!) ?? []), t])

  const card = cardNode ? model.byId.get(cardNode) : undefined
  const showFork = !!forkBranches && !forkDismissed && !walking
  useEffect(() => {
    if (showFork) playSfx('horn')
    if (showFork) narrate('fork', { delayMs: 700 })
  }, [showFork])

  return (
    <div className="map-screen ink-paper">
      <header className="map-header">
        <div className="map-brand">
          <span className="map-brand-seal" aria-hidden="true">
            路
          </span>
          <span className="map-brand-zh" lang="zh">
            汉字之路
          </span>
          <span className="mh-latin">
            <span className="map-brand-title">Hanzi Road</span>
            <span className="mh-label mh-latin-sub">
              {String(content.levels.length).padStart(2, '0')} cities · one character each
            </span>
          </span>
        </div>
        <div className="map-header-stats">
          <span className="poster-cross poster-cross--light mh-cross" aria-hidden="true" />
          <div className="mh-cell mh-cell--name">
            <span className="mh-label" aria-hidden="true">
              Warrior
            </span>
            <NameEditor
              name={name}
              onSave={(next) => {
                setName(next)
                void api.setPlayerName(next).then((p) => setName(p.name))
              }}
            />
          </div>
          <span className="map-stat mh-cell mh-cell--chars" title="Characters learned">
            <span className="mh-label">
              <span className="map-stat-zh" lang="zh">
                字
              </span>{' '}
              Learned
            </span>
            <span className="mh-num">
              {String(learned).padStart(2, '0')}
              <span className="mh-num-of"> / {content.levels.length}</span>
            </span>
          </span>
          <span className="map-stat mh-cell mh-cell--stars" title="Total stars">
            <span className="mh-label">
              <span className="map-star-on">★</span> Stars
            </span>
            <span className="mh-num">{String(totalStars).padStart(2, '0')}</span>
          </span>
          <span className="map-stat mh-cell mh-cell--bosses" title="Guardians defeated">
            <span className="mh-label">Bosses</span>
            <span className="mh-num">
              {String(content.routes.filter((r) => r.boss && progress.bosses[r.boss.id]).length).padStart(2, '0')}
              <span className="mh-num-of"> / {content.routes.filter((r) => r.boss).length}</span>
            </span>
          </span>
          <button
            className="map-mute"
            aria-pressed={muted}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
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
        </div>
      </header>

      <div className="map-deco" aria-hidden="true">
        <Lanterns variant="map" count={11} />
        <div className="mist-band mist-band--a" />
        <div className="mist-band mist-band--b" />
      </div>

      <div
        className={`map-viewport ${cardNode && !walking ? 'map-viewport-carded' : ''}`}
        ref={viewportRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerLeave={endDrag}
        onPointerCancel={endDrag}
      >
        <div className="map-stage">
          <MapBackdropLayer content={content} model={model} progress={progress} highlight={highlight} />

          <svg
            ref={svgRef}
            className="map-svg"
            viewBox={`0 0 ${MAP_W} ${MAP_H}`}
            preserveAspectRatio="xMidYMid meet"
            role="img"
            aria-label="Map of China with the roads of your journey"
          >
            <BackdropOrnaments />

            {highlight && (() => {
              const route = content.routes.find((r) => r.id === highlight)
              if (!route) return null
              const chain = model.routeChains.get(route.id) ?? []
              const d = chainPath(model, chain)
              return (
                <g className="map-road map-road-open map-road-highlight" style={{ ['--map-route' as string]: route.color }}>
                  <path className="map-road-wash" d={d} />
                </g>
              )
            })()}

            <path ref={walkPathRef} d="" fill="none" stroke="none" />

            <g className="map-nodes">
            {model.nodes.map((node) => {
              const state = states.get(node.id) ?? 'locked'
              const isBoss = node.kind === 'boss'
              const stars = progress.levels[node.id]?.stars ?? 0
              const r = isBoss ? 28 : 19
              const label = isBoss
                ? `${node.route.boss.name}, guardian at ${node.city?.name ?? ''}, ${state === 'completed' ? 'defeated' : state}`
                : `${node.level?.hanzi ?? ''} ${node.level?.meaning ?? ''}, ${node.city?.name ?? ''}, ${state}`
              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x.toFixed(1)} ${node.y.toFixed(1)})`}
                  className={`map-node map-node-${node.kind} map-node-${state} ${shaking === node.id ? 'map-node-shake' : ''} ${heroNode === node.id ? 'map-node-here' : ''} ${highlight === node.route.id ? 'map-node-highlight' : ''}`}
                  style={{ ['--map-route' as string]: node.route.color }}
                  role="button"
                  tabIndex={0}
                  aria-label={label}
                  onClick={() => onNodeActivate(node)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      onNodeActivate(node)
                    }
                  }}
                >
                  <g className="map-node-body">
                    <circle className="map-node-hit" r={r + 8} />
                    <NodeSeal
                      isBoss={isBoss}
                      state={state}
                      r={r}
                      hanzi={
                        isBoss
                          ? state === 'completed'
                            ? '胜'
                            : node.route.boss.nameZh.slice(0, 2)
                          : node.level?.hanzi ?? '？'
                      }
                    />
                  </g>
                  {!isBoss && state === 'completed' && <NodeStars stars={stars} r={r} />}
                  <NodePlate
                    text={(isBoss ? node.route.boss.name : node.city?.name) ?? ''}
                    x={node.label?.dx ?? 0}
                    y={node.label?.dy ?? (isBoss ? r + 26 : r + 16)}
                    anchor={node.label?.anchor ?? 'middle'}
                    boss={isBoss}
                  />
                  {heroNode === node.id && <path className="map-here-pin" d="M-6 0H6L0 8Z" transform={`translate(0 ${-r - 22})`} />}
                  {(othersByNode.get(node.id) ?? []).slice(0, 3).map((t, i) => (
                    <g key={t.playerId} className="map-ghost" transform={`translate(${r + 6 + i * 4} ${-6 - i * 13})`}>
                      <title>{t.name}</title>
                      <path d="M-4 3 Q-4 -6 0 -7 Q4 -6 4 3 L2 1 L0 3 L-2 1 Z" />
                      <text x={7} y={1}>
                        {t.name.slice(0, 12)}
                      </text>
                    </g>
                  ))}
                  {(othersByNode.get(node.id)?.length ?? 0) > 3 && (
                    <text className="map-ghost-more" x={r + 8} y={-46}>
                      +{(othersByNode.get(node.id)?.length ?? 0) - 3}
                    </text>
                  )}
                </g>
              )
            })}
          </g>

          {heroPos && (
            <g
              ref={heroGroupRef}
              className={`map-hero ${walking ? 'map-hero-walking' : ''}`}
              transform={`translate(${(heroPos.x + HERO_OFFSET.x).toFixed(1)} ${(heroPos.y + HERO_OFFSET.y).toFixed(1)})`}
              aria-hidden="true"
            >
              <HeroFigure />
            </g>
          )}
          </svg>
        </div>
      </div>

      {toast && (
        <div className="map-toast" role="status">
          {toast}
        </div>
      )}

      {card && !walking && (
        <NodeCard
          node={card}
          state={states.get(card.id) ?? 'locked'}
          stars={progress.levels[card.id]?.stars ?? 0}
          onClose={() => setCardNode(null)}
          onEnter={() => {
            playSfx('tap')
            if (card.kind === 'boss') navigate({ name: 'boss', routeId: card.route.id })
            else navigate({ name: 'level', levelId: card.id })
          }}
        />
      )}

      {showFork && forkBranches && !card && (
        <ForkPrompt branches={forkBranches} onChoose={chooseBranch} onClose={() => setForkDismissed(true)} />
      )}

      {!card && !showFork && (
        (() => {
          const first = Object.keys(progress.levels).length === 0 ? content.levels.find((l) => l.id === content.routes.find((r) => r.id === content.startRouteId)?.levelIds[0]) : undefined
          const firstCity = first && content.cities.find((c) => c.id === first.cityId)
          return first && firstCity ? (
            <div className="map-legend map-legend--start" aria-hidden="true">
              Start here: tap {firstCity.name} <b>{first.hanzi}</b>
            </div>
          ) : (
            <div className="map-legend" aria-hidden="true">
              Tap a glowing city to travel · drag to look around
            </div>
          )
        })()
      )}

      {!card && !showFork && !hallOpen && (
        <div className="map-hall-dock">
          <HallOfWarriors variant="strip" playerId={player.id} data={globalTop} />
        </div>
      )}

      {!card && !showFork && !hallOpen && (
        <button type="button" className="how-launch" data-sfx="paper" onClick={() => setHallOpen(true)}>
          Hall of Warriors
          {globalTop?.me && <span className="how-launch-rank">#{globalTop.me.rank}</span>}
        </button>
      )}

      {hallOpen && <HallOfWarriorsOverlay playerId={player.id} data={globalTop} onClose={closeHall} />}
    </div>
  )
}
