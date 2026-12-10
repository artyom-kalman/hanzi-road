import type { City, GameContent, Level, Progress, Route } from '../../game/types'

// Equirectangular projection fitted to China, with longitude squashed by cos(35°).
const LON0 = 72
const LON1 = 137
const LAT0 = 14.5
const LAT1 = 55
const K = 18
const COS = Math.cos((35 * Math.PI) / 180)

export const MAP_W = Math.round((LON1 - LON0) * COS * K)
export const MAP_H = Math.round((LAT1 - LAT0) * K)

export interface Pt {
  x: number
  y: number
}

export function project(lon: number, lat: number): Pt {
  return { x: (lon - LON0) * COS * K, y: (LAT1 - lat) * K }
}

export function ringPath(points: [number, number][], close = true): string {
  const d = points
    .map(([lon, lat], i) => {
      const p = project(lon, lat)
      return `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`
    })
    .join('')
  return close ? `${d}Z` : d
}

// Smooth open curve through lon/lat points (Catmull-Rom to cubic Bézier).
export function smoothPath(points: [number, number][]): string {
  const p = points.map(([lon, lat]) => project(lon, lat))
  let d = `M${p[0].x.toFixed(1)} ${p[0].y.toFixed(1)}`
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] ?? p[i]
    const b = p[i]
    const c = p[i + 1]
    const e = p[i + 2] ?? c
    const c1 = { x: b.x + (c.x - a.x) / 6, y: b.y + (c.y - a.y) / 6 }
    const c2 = { x: c.x - (e.x - b.x) / 6, y: c.y - (e.y - b.y) / 6 }
    d += `C${c1.x.toFixed(1)} ${c1.y.toFixed(1)} ${c2.x.toFixed(1)} ${c2.y.toFixed(1)} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`
  }
  return d
}

export type NodeState = 'completed' | 'available' | 'locked'

export interface MapNode {
  /** City label placement relative to the node centre, chosen to avoid neighbours. */
  label?: { dx: number; dy: number; anchor: 'middle' | 'start' | 'end' }
  id: string // level id or boss id
  kind: 'level' | 'boss'
  route: Route
  index: number // position in route; boss = levelIds.length
  x: number
  y: number
  city: City | undefined
  level?: Level
}

export interface Edge {
  a: string
  b: string
  c: Pt // quadratic control point, shared by both directions
}

export interface MapModel {
  nodes: MapNode[]
  byId: Map<string, MapNode>
  edges: Map<string, Edge> // key "a|b" and "b|a"
  adjacency: Map<string, string[]>
  routeChains: Map<string, string[]> // node ids drawn for each route, including the connector start
  startNodeId: string | null
}

function hash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return h
}

export function buildModel(content: GameContent): MapModel {
  const cities = new Map(content.cities.map((c) => [c.id, c]))
  const levels = new Map(content.levels.map((l) => [l.id, l]))
  const routes = new Map(content.routes.map((r) => [r.id, r]))
  const nodes: MapNode[] = []

  for (const route of content.routes) {
    route.levelIds.forEach((id, index) => {
      const level = levels.get(id)
      const city = level ? cities.get(level.cityId) : undefined
      const p = city ? project(city.lon, city.lat) : { x: MAP_W / 2, y: MAP_H / 2 }
      nodes.push({ id, kind: 'level', route, index, ...p, city, level })
    })
    const city = cities.get(route.boss.cityId)
    const p = city ? project(city.lon, city.lat) : { x: MAP_W / 2, y: MAP_H / 2 }
    nodes.push({ id: route.boss.id, kind: 'boss', route, index: route.levelIds.length, ...p, city })
  }

  // Push apart nodes that share or nearly share a city, with a weak pull home.
  const home = nodes.map((n) => ({ x: n.x, y: n.y }))
  for (let iter = 0; iter < 80; iter++) {
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i]
        const b = nodes[j]
        const min = a.kind === 'boss' || b.kind === 'boss' ? 58 : 46
        let dx = b.x - a.x
        let dy = b.y - a.y
        let dist = Math.hypot(dx, dy)
        if (dist >= min) continue
        if (dist < 0.01) {
          const ang = (hash(a.id + b.id) % 360) * (Math.PI / 180)
          dx = Math.cos(ang)
          dy = Math.sin(ang)
          dist = 1
        }
        const push = (min - dist) / 2
        a.x -= (dx / dist) * push
        a.y -= (dy / dist) * push
        b.x += (dx / dist) * push
        b.y += (dy / dist) * push
      }
    }
    nodes.forEach((n, i) => {
      n.x += (home[i].x - n.x) * 0.04
      n.y += (home[i].y - n.y) * 0.04
      n.x = Math.min(MAP_W - 30, Math.max(30, n.x))
      n.y = Math.min(MAP_H - 40, Math.max(30, n.y))
    })
  }

  placeLabels(nodes)

  const byId = new Map(nodes.map((n) => [n.id, n]))
  const edges = new Map<string, Edge>()
  const adjacency = new Map<string, string[]>()
  const routeChains = new Map<string, string[]>()

  const link = (a: string, b: string) => {
    const A = byId.get(a)
    const B = byId.get(b)
    if (!A || !B || edges.has(`${a}|${b}`)) return
    const len = Math.hypot(B.x - A.x, B.y - A.y)
    const sign = hash(a < b ? a + b : b + a) % 2 ? 1 : -1
    const nx = -(B.y - A.y) / (len || 1)
    const ny = (B.x - A.x) / (len || 1)
    const c = { x: (A.x + B.x) / 2 + nx * len * 0.16 * sign, y: (A.y + B.y) / 2 + ny * len * 0.16 * sign }
    edges.set(`${a}|${b}`, { a, b, c })
    edges.set(`${b}|${a}`, { a: b, b: a, c })
    adjacency.set(a, [...(adjacency.get(a) ?? []), b])
    adjacency.set(b, [...(adjacency.get(b) ?? []), a])
  }

  for (const route of content.routes) {
    const parent = route.requiresRouteId ? routes.get(route.requiresRouteId) : undefined
    const chain = [...(parent ? [parent.boss.id] : []), ...route.levelIds, route.boss.id]
    routeChains.set(route.id, chain)
    for (let i = 0; i < chain.length - 1; i++) link(chain[i], chain[i + 1])
  }

  const start = routes.get(content.startRouteId) ?? content.routes[0]
  return { nodes, byId, edges, adjacency, routeChains, startNodeId: start?.levelIds[0] ?? null }
}

export function chainPath(model: MapModel, chain: string[]): string {
  const first = model.byId.get(chain[0])
  if (!first) return ''
  let d = `M${first.x.toFixed(1)} ${first.y.toFixed(1)}`
  for (let i = 0; i < chain.length - 1; i++) {
    const e = model.edges.get(`${chain[i]}|${chain[i + 1]}`)
    const b = model.byId.get(chain[i + 1])
    if (!e || !b) continue
    d += `Q${e.c.x.toFixed(1)} ${e.c.y.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`
  }
  return d
}

export function findWalk(model: MapModel, from: string, to: string): string[] {
  if (from === to) return [from]
  const prev = new Map<string, string>([[from, from]])
  const queue = [from]
  while (queue.length) {
    const cur = queue.shift()!
    for (const next of model.adjacency.get(cur) ?? []) {
      if (prev.has(next)) continue
      prev.set(next, cur)
      if (next === to) {
        const path = [to]
        while (path[0] !== from) path.unshift(prev.get(path[0])!)
        return path
      }
      queue.push(next)
    }
  }
  return [from, to]
}

export function routeOpen(content: GameContent, route: Route, progress: Progress): boolean {
  if (!route.requiresRouteId) return true
  const parent = content.routes.find((r) => r.id === route.requiresRouteId)
  return !!parent && !!progress.bosses[parent.boss.id]
}

export function nodeState(content: GameContent, node: MapNode, progress: Progress): NodeState {
  const { route } = node
  if (node.kind === 'boss') {
    if (progress.bosses[node.id]) return 'completed'
    return route.levelIds.every((id) => progress.levels[id]) ? 'available' : 'locked'
  }
  if (progress.levels[node.id]) return 'completed'
  if (node.index === 0) return routeOpen(content, route, progress) ? 'available' : 'locked'
  return progress.levels[route.levelIds[node.index - 1]] ? 'available' : 'locked'
}

export function lockedReason(content: GameContent, node: MapNode, model: MapModel): string {
  const { route } = node
  if (node.kind === 'boss') return `Learn all ${route.levelIds.length} characters of ${route.name} to face ${route.boss.name}.`
  if (node.index === 0) {
    const parent = content.routes.find((r) => r.id === route.requiresRouteId)
    return parent ? `Defeat ${parent.boss.name} at the end of ${parent.name} first.` : 'This road is closed.'
  }
  const prev = model.byId.get(route.levelIds[node.index - 1])
  return `Learn ${prev?.level?.hanzi ?? 'the previous character'} in ${prev?.city?.name ?? 'the previous city'} first.`
}

type Box = [number, number, number, number] // x0, y0, x1, y1

// Pick a label spot for every node: below by default, otherwise left, right or above,
// whichever does not sit on a neighbouring node or an already placed label.
function placeLabels(nodes: MapNode[]) {
  const placed: Box[] = []
  const hitsNode = (box: Box, self: MapNode, pad = 0) =>
    nodes.some((m) => {
      if (m === self) return false
      const r = (m.kind === 'boss' ? 40 : 23) + pad
      const cx = Math.max(box[0], Math.min(m.x, box[2]))
      const cy = Math.max(box[1], Math.min(m.y, box[3]))
      return Math.hypot(m.x - cx, m.y - cy) < r
    })
  const hitsLabel = (box: Box) => placed.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])
  for (const n of nodes) {
    const boss = n.kind === 'boss'
    const r = boss ? 28 : 19
    const text = boss ? n.route.boss.name : (n.city?.name ?? '')
    const w = text.length * (boss ? 9.5 : 7.6) + 6
    const h = boss ? 20 : 16
    const below = boss ? r + 26 : r + 16
    const side = boss ? r + 15 : r + 7
    // The traveller stands to the upper right of a node, so right-hand labels need more room.
    const options: { dx: number; dy: number; anchor: 'middle' | 'start' | 'end'; box: Box; pad?: number }[] = [
      { dx: 0, dy: below, anchor: 'middle', box: [n.x - w / 2, n.y + below - h + 4, n.x + w / 2, n.y + below + 4] },
      { dx: -side, dy: 5, anchor: 'end', box: [n.x - side - w, n.y - h / 2, n.x - side, n.y + h / 2] },
      { dx: side, dy: 5, anchor: 'start', box: [n.x + side, n.y - h / 2, n.x + side + w, n.y + h / 2], pad: 22 },
      { dx: 0, dy: -(r + 22), anchor: 'middle', box: [n.x - w / 2, n.y - r - 22 - h + 4, n.x + w / 2, n.y - r - 18] },
    ]
    const inMap = (b: Box) => b[0] > 4 && b[2] < MAP_W - 4 && b[1] > 4 && b[3] < MAP_H - 4
    const pick = options.find((o) => inMap(o.box) && !hitsNode(o.box, n, o.pad) && !hitsLabel(o.box)) ?? options.find((o) => inMap(o.box) && !hitsNode(o.box, n, o.pad)) ?? options[0]
    n.label = { dx: pick.dx, dy: pick.dy, anchor: pick.anchor }
    placed.push(pick.box)
  }
}
