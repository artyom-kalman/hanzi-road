import type { RealtimeChannel } from '@supabase/supabase-js'
import audioManifest from '../game/audio-manifest.json'
import type { GameApi, GlobalEntry, GlobalTop, LeaderboardEntry, MapPresence, Player, Progress, Traveler } from '../game/types'
import { supabase } from './supabase'

const KEY = 'hanzi-road'
const MAP_CHANNEL = 'hanzi-road:map'
const LEADERBOARD_DEBOUNCE_MS = 400
const PRESENCE_TRACK_MIN_MS = 250
const NODE_UPDATE_DEBOUNCE_MS = 300

function read<T>(name: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`${KEY}:${name}`)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function write(name: string, value: unknown): void {
  try {
    localStorage.setItem(`${KEY}:${name}`, JSON.stringify(value))
  } catch {
    // storage unavailable: keep going in memory
  }
}

const emptyProgress: Progress = { levels: {}, bosses: {}, currentNodeId: null }

let warnedFallback = false
function warnOnce(reason: string, err?: unknown): void {
  if (warnedFallback) return
  warnedFallback = true
  const detail = err instanceof Error ? err.message : err ? String(err) : ''
  console.warn(`[hanzi-road] Falling back to local storage (${reason})${detail ? `: ${detail}` : ''}`)
}

function defaultTravelerName(): string {
  const num = Math.floor(1000 + Math.random() * 9000)
  return `Traveler ${num}`
}

function sanitizeName(raw: string, fallback: string): string {
  const trimmed = raw.trim().slice(0, 24)
  return trimmed.length > 0 ? trimmed : fallback
}

function clampStars(value: number): 1 | 2 | 3 {
  if (value >= 3) return 3
  if (value <= 1) return 1
  return 2
}

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(1_000_000, Math.round(value)))
}

function dedupeLeaderboard(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  const bestByPlayer = new Map<string, LeaderboardEntry>()
  for (const entry of entries) {
    const prev = bestByPlayer.get(entry.playerId)
    if (
      !prev ||
      entry.score > prev.score ||
      (entry.score === prev.score && entry.createdAt < prev.createdAt)
    ) {
      bestByPlayer.set(entry.playerId, entry)
    }
  }
  return Array.from(bestByPlayer.values())
    .sort((a, b) => b.score - a.score || a.createdAt.localeCompare(b.createdAt))
    .slice(0, 10)
}

function getOrCreateLocalPlayer(): Player {
  const existing = read<Player | null>('player', null)
  if (existing && typeof existing.id === 'string' && typeof existing.name === 'string') {
    return existing
  }
  const created: Player = { id: crypto.randomUUID(), name: defaultTravelerName() }
  write('player', created)
  return created
}

// Audio manifest lookup (synchronous)
const audioBaseUrl = typeof audioManifest.baseUrl === 'string' ? audioManifest.baseUrl.replace(/\/+$/, '') : ''
const audioClips = new Set<string>(Array.isArray(audioManifest.clips) ? audioManifest.clips : [])

// Shared player initialization state
let playerPromise: Promise<Player> | null = null
let cachedPlayer: Player | null = null
let remoteReady = false

// One-shot prefetched current_node_id from initPlayer() so the initial loadProgress()
// avoids a redundant players table query.
let prefetchedCurrentNode: { available: boolean; value: string | null } = { available: false, value: null }

// In-flight request deduplication (prevents double fetches under StrictMode or concurrent mounts)
let inFlightProgress: Promise<Progress> | null = null
const inFlightLeaderboards = new Map<string, Promise<LeaderboardEntry[]>>()

// Coalesced current_node_id persistence
let lastSyncedNodeId: string | null | undefined = undefined
let nodeUpdateTimer: ReturnType<typeof setTimeout> | null = null
let pendingNodeId: string | null = null
let pendingNodeResolvers: Array<() => void> = []

function cancelPendingNodeUpdate(syncedNodeId: string | null): void {
  lastSyncedNodeId = syncedNodeId
  if (nodeUpdateTimer !== null) {
    clearTimeout(nodeUpdateTimer)
    nodeUpdateTimer = null
  }
  const resolvers = pendingNodeResolvers
  pendingNodeResolvers = []
  for (const resolve of resolvers) resolve()
}

async function initPlayer(): Promise<Player> {
  if (!supabase) {
    warnOnce('Supabase env not configured')
    const local = getOrCreateLocalPlayer()
    cachedPlayer = local
    return local
  }

  try {
    const { data: sessionData, error: sessionErr } = await supabase.auth.getSession()
    if (sessionErr) throw sessionErr

    let user = sessionData.session?.user ?? null
    if (!user) {
      const { data: signInData, error: signInErr } = await supabase.auth.signInAnonymously()
      if (signInErr) throw signInErr
      user = signInData.user
    }
    if (!user) throw new Error('Anonymous sign-in returned no user')

    // Read existing player row first (1 round-trip for returning users, no write needed).
    const { data: existingRow, error: readErr } = await supabase
      .from('players')
      .select('id, name, current_node_id')
      .eq('id', user.id)
      .maybeSingle()
    if (readErr) throw readErr

    let row = existingRow
    if (!row) {
      const existingLocal = read<Player | null>('player', null)
      const initialName =
        existingLocal && existingLocal.id === user.id
          ? sanitizeName(existingLocal.name, defaultTravelerName())
          : defaultTravelerName()

      const { data: insertedRow, error: upsertErr } = await supabase
        .from('players')
        .upsert({ id: user.id, name: initialName }, { onConflict: 'id', ignoreDuplicates: true })
        .select('id, name, current_node_id')
        .maybeSingle()
      if (upsertErr) throw upsertErr

      if (insertedRow) {
        row = insertedRow
      } else {
        // Row was created concurrently by another tab; fetch it.
        const { data: fetchedRow, error: fetchErr } = await supabase
          .from('players')
          .select('id, name, current_node_id')
          .eq('id', user.id)
          .single()
        if (fetchErr) throw fetchErr
        row = fetchedRow
      }
    }

    const player: Player = { id: row.id as string, name: row.name as string }
    const nodeId = (row.current_node_id as string | null) ?? null
    prefetchedCurrentNode = { available: true, value: nodeId }
    lastSyncedNodeId = nodeId
    cachedPlayer = player
    remoteReady = true
    write('player', player)
    return player
  } catch (err) {
    warnOnce('auth/player init failed', err)
    remoteReady = false
    const local = getOrCreateLocalPlayer()
    cachedPlayer = local
    return local
  }
}

// Realtime state for leaderboard channels and shared map presence
let channelSeq = 0

interface MapSession {
  active: boolean
  subscribed: boolean
  currentNodeId: string | null
  player: Player | null
  channel: RealtimeChannel | null
  lastTrackedKey: string | null
  lastTrackAt: number
  trackTimer: ReturnType<typeof setTimeout> | null
  track: (immediate?: boolean) => void
  clearTrackTimer: () => void
}

let activeMapSession: MapSession | null = null
let mapOpChain: Promise<void> = Promise.resolve()

function enqueueMapOp(op: () => Promise<void>): void {
  mapOpChain = mapOpChain
    .then(op)
    .catch((err) => {
      warnOnce('map presence operation failed', err)
    })
}

function teardownMapSession(session: MapSession): void {
  if (!session.active) return
  session.active = false
  session.clearTrackTimer()
  if (activeMapSession === session) {
    activeMapSession = null
  }
  enqueueMapOp(async () => {
    if (!session.channel || !supabase) return
    const ch = session.channel
    const wasSubscribed = session.subscribed
    session.channel = null
    session.subscribed = false
    if (wasSubscribed) {
      try {
        await ch.untrack()
      } catch {
        // ignore teardown errors
      }
    }
    try {
      await supabase.removeChannel(ch)
    } catch {
      // ignore teardown errors
    }
  })
}

// Hall of Warriors helpers
const GLOBAL_TOP_DEBOUNCE_MS = 500

function toGlobalEntry(row: Record<string, unknown>): GlobalEntry {
  return {
    playerId: String(row.player_id),
    name: String(row.name ?? ''),
    totalScore: Number(row.total_score) || 0,
    characters: Number(row.characters) || 0,
    stars: Number(row.stars) || 0,
    bossesDefeated: Number(row.bosses_defeated) || 0,
    rank: Number(row.rank) || 0,
  }
}

// Offline: only the current player, computed from local progress the same way the SQL does.
function localGlobalTop(player: Player): GlobalTop {
  const progress = read<Progress>('progress', emptyProgress)
  const levels = Object.values(progress.levels ?? {})
  const bosses = Object.values(progress.bosses ?? {})
  const stars = levels.reduce((sum, l) => sum + (Number(l.stars) || 0), 0)
  const totalScore = bosses.reduce((sum, b) => sum + (Number(b.bestScore) || 0), 0) + 50 * stars
  if (totalScore <= 0) return { top: [], me: null }
  const me: GlobalEntry = {
    playerId: player.id,
    name: player.name,
    totalScore,
    characters: levels.length,
    stars,
    bossesDefeated: bosses.length,
    rank: 1,
  }
  return { top: [me], me }
}

let inFlightGlobalTop: Promise<GlobalTop> | null = null

export const api: GameApi = {
  getPlayer(): Promise<Player> {
    if (!playerPromise) {
      playerPromise = initPlayer()
    }
    return playerPromise
  },

  async setPlayerName(name: string): Promise<Player> {
    const current = await this.getPlayer()
    const nextName = sanitizeName(name, current.name)
    if (nextName === current.name) return current

    const updated: Player = { ...current, name: nextName }
    cachedPlayer = updated
    playerPromise = Promise.resolve(updated)
    write('player', updated)

    if (activeMapSession && activeMapSession.active) {
      activeMapSession.player = updated
      activeMapSession.track(true)
    }

    if (supabase && remoteReady) {
      try {
        const { error } = await supabase
          .from('players')
          .update({ name: nextName })
          .eq('id', updated.id)
        if (error) throw error
      } catch (err) {
        warnOnce('setPlayerName failed', err)
      }
    }

    return updated
  },

  loadProgress(): Promise<Progress> {
    if (inFlightProgress) return inFlightProgress

    const run = (async (): Promise<Progress> => {
      const player = await this.getPlayer()
      const local = read<Progress>('progress', emptyProgress)

      if (!supabase || !remoteReady) {
        return local
      }

      try {
        const usePrefetched = prefetchedCurrentNode.available
        const prefetchedValue = prefetchedCurrentNode.value
        prefetchedCurrentNode = { available: false, value: null }

        const [playerRes, levelsRes, bossesRes] = await Promise.all([
          usePrefetched
            ? Promise.resolve({ data: { current_node_id: prefetchedValue }, error: null })
            : supabase
                .from('players')
                .select('current_node_id')
                .eq('id', player.id)
                .maybeSingle(),
          supabase
            .from('level_progress')
            .select('level_id, stars, completed_at')
            .eq('player_id', player.id),
          supabase
            .from('boss_results')
            .select('boss_id, score, created_at')
            .eq('player_id', player.id)
            .eq('won', true),
        ])

        if (playerRes.error) throw playerRes.error
        if (levelsRes.error) throw levelsRes.error
        if (bossesRes.error) throw bossesRes.error

        const levels: Progress['levels'] = {}
        for (const row of levelsRes.data ?? []) {
          const levelId = row.level_id as string
          levels[levelId] = {
            stars: clampStars(Number(row.stars)),
            completedAt: row.completed_at as string,
          }
        }

        const bosses: Progress['bosses'] = {}
        for (const row of bossesRes.data ?? []) {
          const bossId = row.boss_id as string
          const score = Number(row.score)
          const createdAt = row.created_at as string
          const prev = bosses[bossId]
          if (!prev) {
            bosses[bossId] = { bestScore: score, defeatedAt: createdAt }
          } else {
            bosses[bossId] = {
              bestScore: Math.max(prev.bestScore, score),
              defeatedAt: createdAt < prev.defeatedAt ? createdAt : prev.defeatedAt,
            }
          }
        }

        const currentNodeId = (playerRes.data?.current_node_id as string | null) ?? null
        lastSyncedNodeId = currentNodeId
        const progress: Progress = { levels, bosses, currentNodeId }
        write('progress', progress)
        return progress
      } catch (err) {
        warnOnce('loadProgress failed', err)
        return local
      }
    })().finally(() => {
      inFlightProgress = null
    })

    inFlightProgress = run
    return run
  },

  async setCurrentNode(nodeId: string | null): Promise<void> {
    const local = read<Progress>('progress', emptyProgress)
    if (local.currentNodeId !== nodeId) {
      write('progress', { ...local, currentNodeId: nodeId })
    }

    const player = await this.getPlayer()
    if (!supabase || !remoteReady) return
    if (nodeId === lastSyncedNodeId && nodeUpdateTimer === null) return

    pendingNodeId = nodeId
    return new Promise<void>((resolve) => {
      pendingNodeResolvers.push(resolve)
      if (nodeUpdateTimer !== null) {
        clearTimeout(nodeUpdateTimer)
      }
      nodeUpdateTimer = setTimeout(async () => {
        nodeUpdateTimer = null
        const targetNodeId = pendingNodeId
        const resolvers = pendingNodeResolvers
        pendingNodeResolvers = []

        if (supabase && remoteReady && targetNodeId !== lastSyncedNodeId) {
          try {
            const { error } = await supabase
              .from('players')
              .update({ current_node_id: targetNodeId })
              .eq('id', player.id)
            if (error) throw error
            lastSyncedNodeId = targetNodeId
          } catch (err) {
            warnOnce('setCurrentNode failed', err)
          }
        }
        for (const done of resolvers) done()
      }, NODE_UPDATE_DEBOUNCE_MS)
    })
  },

  async completeLevel(levelId: string, stars: 1 | 2 | 3): Promise<Progress> {
    const progress = read<Progress>('progress', emptyProgress)
    const previous = progress.levels[levelId]
    const bestStars = previous && previous.stars > stars ? previous.stars : clampStars(stars)
    const completedAt = previous?.completedAt ?? new Date().toISOString()

    let next: Progress = {
      ...progress,
      currentNodeId: levelId,
      levels: {
        ...progress.levels,
        [levelId]: { stars: bestStars, completedAt },
      },
    }
    write('progress', next)

    const player = await this.getPlayer()
    if (!supabase || !remoteReady) return next

    cancelPendingNodeUpdate(levelId)

    try {
      const [levelRes, playerRes] = await Promise.all([
        supabase
          .from('level_progress')
          .upsert(
            {
              player_id: player.id,
              level_id: levelId,
              stars: bestStars,
              completed_at: completedAt,
            },
            { onConflict: 'player_id,level_id' },
          )
          .select('stars, completed_at')
          .single(),
        supabase
          .from('players')
          .update({ current_node_id: levelId })
          .eq('id', player.id),
      ])

      if (levelRes.error) throw levelRes.error
      if (playerRes.error) throw playerRes.error

      if (levelRes.data) {
        next = {
          ...next,
          levels: {
            ...next.levels,
            [levelId]: {
              stars: clampStars(Number(levelRes.data.stars)),
              completedAt: levelRes.data.completed_at as string,
            },
          },
        }
        write('progress', next)
      }
    } catch (err) {
      warnOnce('completeLevel failed', err)
    }

    return next
  },

  async submitBossResult(bossId: string, { score, won }: { score: number; won: boolean }): Promise<Progress> {
    const safeScore = clampScore(score)
    const now = new Date().toISOString()
    const player = await this.getPlayer()
    const progress = read<Progress>('progress', emptyProgress)

    const localBoard = read<LeaderboardEntry[]>(`board:${bossId}`, [])
    localBoard.push({ playerId: player.id, name: player.name, score: safeScore, createdAt: now })
    write(`board:${bossId}`, dedupeLeaderboard(localBoard))

    let next = progress
    if (won) {
      const previous = progress.bosses[bossId]
      next = {
        ...progress,
        currentNodeId: bossId,
        bosses: {
          ...progress.bosses,
          [bossId]: {
            bestScore: Math.max(previous?.bestScore ?? 0, safeScore),
            defeatedAt: previous?.defeatedAt ?? now,
          },
        },
      }
      write('progress', next)
    }

    if (!supabase || !remoteReady) return next

    if (won) {
      cancelPendingNodeUpdate(bossId)
    }

    try {
      const insertPromise = supabase.from('boss_results').insert({
        player_id: player.id,
        boss_id: bossId,
        score: safeScore,
        won,
      })

      if (won) {
        const [insertRes, nodeRes] = await Promise.all([
          insertPromise,
          supabase
            .from('players')
            .update({ current_node_id: bossId })
            .eq('id', player.id),
        ])
        if (insertRes.error) throw insertRes.error
        if (nodeRes.error) throw nodeRes.error
      } else {
        const { error: insertErr } = await insertPromise
        if (insertErr) throw insertErr
      }
    } catch (err) {
      warnOnce('submitBossResult failed', err)
    }

    return next
  },

  getLeaderboard(bossId: string): Promise<LeaderboardEntry[]> {
    const existing = inFlightLeaderboards.get(bossId)
    if (existing) return existing

    const run = (async (): Promise<LeaderboardEntry[]> => {
      const localFallback = () => dedupeLeaderboard(read<LeaderboardEntry[]>(`board:${bossId}`, []))

      await this.getPlayer()
      if (!supabase || !remoteReady) {
        return localFallback()
      }

      try {
        const { data, error } = await supabase
          .from('boss_leaderboard')
          .select('player_id, name, score, created_at')
          .eq('boss_id', bossId)
          .order('score', { ascending: false })
          .order('created_at', { ascending: true })
          .limit(10)

        if (error) throw error

        const entries: LeaderboardEntry[] = (data ?? []).map((row) => ({
          playerId: row.player_id as string,
          name: row.name as string,
          score: Number(row.score),
          createdAt: row.created_at as string,
        }))
        write(`board:${bossId}`, entries)
        return entries
      } catch (err) {
        warnOnce('getLeaderboard failed', err)
        return localFallback()
      }
    })().finally(() => {
      inFlightLeaderboards.delete(bossId)
    })

    inFlightLeaderboards.set(bossId, run)
    return run
  },

  subscribeLeaderboard(bossId: string, onChange: (entries: LeaderboardEntry[]) => void): () => void {
    if (!supabase) return () => {}

    let active = true
    let channel: RealtimeChannel | null = null
    let debounceTimer: ReturnType<typeof setTimeout> | null = null
    let fetchSeq = 0

    const scheduleRefresh = () => {
      if (!active) return
      if (debounceTimer !== null) {
        clearTimeout(debounceTimer)
      }
      debounceTimer = setTimeout(() => {
        debounceTimer = null
        if (!active) return
        const seq = ++fetchSeq
        void api
          .getLeaderboard(bossId)
          .then((entries) => {
            if (active && seq === fetchSeq) onChange(entries)
          })
          .catch(() => {
            // getLeaderboard already logs and falls back
          })
      }, LEADERBOARD_DEBOUNCE_MS)
    }

    void this.getPlayer()
      .then(() => {
        if (!active || !supabase || !remoteReady) return

        const client = supabase
        channel = client
          .channel(`boss-leaderboard:${bossId}:${++channelSeq}`)
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'boss_results',
              filter: `boss_id=eq.${bossId}`,
            },
            scheduleRefresh,
          )
          .subscribe((status, err) => {
            if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
              warnOnce('leaderboard realtime channel failed', err)
            }
          })
      })
      .catch(() => {
        // initPlayer handles fallback
      })

    return () => {
      active = false
      if (debounceTimer !== null) {
        clearTimeout(debounceTimer)
        debounceTimer = null
      }
      if (channel && supabase) {
        const ch = channel
        channel = null
        void supabase.removeChannel(ch).catch(() => {})
      }
    }
  },

  joinMap(onChange: (travelers: Traveler[]) => void): MapPresence {
    if (!supabase) {
      return { move() {}, leave() {} }
    }

    // Ensure any leaked prior map session is torn down before opening a new one.
    if (activeMapSession && activeMapSession.active) {
      teardownMapSession(activeMapSession)
    }

    const session: MapSession = {
      active: true,
      subscribed: false,
      currentNodeId: read<Progress>('progress', emptyProgress).currentNodeId,
      player: cachedPlayer,
      channel: null,
      lastTrackedKey: null,
      lastTrackAt: 0,
      trackTimer: null,
      clearTrackTimer() {
        if (this.trackTimer !== null) {
          clearTimeout(this.trackTimer)
          this.trackTimer = null
        }
      },
      track(immediate = false) {
        if (!this.active || !this.subscribed || !this.channel || !this.player) return
        const key = `${this.player.id}|${this.player.name}|${this.currentNodeId ?? ''}`
        if (key === this.lastTrackedKey) return

        const sendNow = () => {
          this.trackTimer = null
          if (!this.active || !this.subscribed || !this.channel || !this.player) return
          const latestKey = `${this.player.id}|${this.player.name}|${this.currentNodeId ?? ''}`
          if (latestKey === this.lastTrackedKey) return
          this.lastTrackedKey = latestKey
          this.lastTrackAt = Date.now()
          const payload: Traveler = {
            playerId: this.player.id,
            name: this.player.name,
            nodeId: this.currentNodeId,
          }
          void this.channel.track(payload).catch((err) => {
            this.lastTrackedKey = null
            warnOnce('map presence track failed', err)
          })
        }

        const elapsed = Date.now() - this.lastTrackAt
        if (immediate || elapsed >= PRESENCE_TRACK_MIN_MS) {
          this.clearTrackTimer()
          sendNow()
        } else if (this.trackTimer === null) {
          this.trackTimer = setTimeout(sendNow, PRESENCE_TRACK_MIN_MS - elapsed)
        }
      },
    }

    activeMapSession = session

    // Serialize join/leave operations on the shared MAP_CHANNEL topic so StrictMode
    // mount -> unmount -> remount never collides on the same channel name.
    enqueueMapOp(async () => {
      const player = await this.getPlayer()
      if (!session.active || !supabase || !remoteReady) return

      session.player = player
      const client = supabase
      const ch = client.channel(MAP_CHANNEL, {
        config: { presence: { key: player.id } },
      })
      session.channel = ch

      ch.on('presence', { event: 'sync' }, () => {
        if (!session.active) return
        const state = ch.presenceState<Traveler>()
        const deduped = new Map<string, Traveler>()
        for (const presences of Object.values(state)) {
          for (const item of presences) {
            if (item && typeof item.playerId === 'string' && typeof item.name === 'string') {
              deduped.set(item.playerId, {
                playerId: item.playerId,
                name: item.name,
                nodeId: typeof item.nodeId === 'string' ? item.nodeId : null,
              })
            }
          }
        }
        onChange(Array.from(deduped.values()))
      })

      ch.subscribe((status, err) => {
        if (status === 'SUBSCRIBED') {
          if (!session.active) return
          session.subscribed = true
          session.track(true)
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          warnOnce('map presence channel failed', err)
        }
      })
    })

    return {
      move(nodeId: string | null) {
        if (!session.active) return
        if (session.currentNodeId === nodeId) return
        session.currentNodeId = nodeId
        session.track()
      },
      leave() {
        teardownMapSession(session)
      },
    }
  },

  getGlobalTop(): Promise<GlobalTop> {
    if (inFlightGlobalTop) return inFlightGlobalTop
    const run = (async (): Promise<GlobalTop> => {
      let player: Player
      try {
        player = await this.getPlayer()
      } catch {
        return { top: [], me: null }
      }
      if (!supabase || !remoteReady) return localGlobalTop(player)
      try {
        const [topRes, meRes] = await Promise.all([
          supabase.rpc('global_top', { limit_count: 10 }),
          supabase.rpc('global_me'),
        ])
        if (topRes.error) throw topRes.error
        if (meRes.error) throw meRes.error
        const top = ((topRes.data ?? []) as Record<string, unknown>[]).map(toGlobalEntry)
        const meRow = ((meRes.data ?? []) as Record<string, unknown>[])[0]
        return { top, me: meRow ? toGlobalEntry(meRow) : null }
      } catch (err) {
        warnOnce('getGlobalTop failed', err)
        return localGlobalTop(player)
      }
    })().finally(() => {
      inFlightGlobalTop = null
    })
    inFlightGlobalTop = run
    return run
  },

  subscribeGlobalTop(onChange: (top: GlobalTop) => void): () => void {
    if (!supabase) return () => {}

    let active = true
    let channel: RealtimeChannel | null = null
    let debounceTimer: ReturnType<typeof setTimeout> | null = null
    let fetchSeq = 0

    const scheduleRefresh = () => {
      if (!active) return
      if (debounceTimer !== null) clearTimeout(debounceTimer)
      debounceTimer = setTimeout(() => {
        debounceTimer = null
        if (!active) return
        const seq = ++fetchSeq
        void api
          .getGlobalTop()
          .then((next) => {
            if (active && seq === fetchSeq) onChange(next)
          })
          .catch(() => {})
      }, GLOBAL_TOP_DEBOUNCE_MS)
    }

    void this.getPlayer()
      .then(() => {
        if (!active || !supabase || !remoteReady) return
        channel = supabase
          .channel(`global-top:${++channelSeq}`)
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'boss_results' }, scheduleRefresh)
          .subscribe((status, err) => {
            if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
              warnOnce('global top realtime channel failed', err)
            }
          })
      })
      .catch(() => {})

    return () => {
      active = false
      if (debounceTimer !== null) {
        clearTimeout(debounceTimer)
        debounceTimer = null
      }
      if (channel && supabase) {
        const ch = channel
        channel = null
        void supabase.removeChannel(ch).catch(() => {})
      }
    }
  },

  audioUrl(levelId: string, kind: 'char' | 'word'): string | null {
    if (!audioBaseUrl) return null
    const clip = `${levelId}-${kind}`
    if (!audioClips.has(clip)) return null
    return `${audioBaseUrl}/${clip}.mp3`
  },
}
