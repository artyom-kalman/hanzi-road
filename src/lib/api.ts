import type { RealtimeChannel } from '@supabase/supabase-js'
import audioManifest from '../game/audio-manifest.json'
import type { GameApi, LeaderboardEntry, MapPresence, Player, Progress, Traveler } from '../game/types'
import { supabase } from './supabase'

const KEY = 'hanzi-road'
const MAP_CHANNEL = 'hanzi-road:map'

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

    const existingLocal = read<Player | null>('player', null)
    const initialName =
      existingLocal && existingLocal.id === user.id
        ? sanitizeName(existingLocal.name, defaultTravelerName())
        : defaultTravelerName()

    const { error: upsertErr } = await supabase
      .from('players')
      .upsert({ id: user.id, name: initialName }, { onConflict: 'id', ignoreDuplicates: true })
    if (upsertErr) throw upsertErr

    const { data: row, error: fetchErr } = await supabase
      .from('players')
      .select('id, name')
      .eq('id', user.id)
      .single()
    if (fetchErr) throw fetchErr

    const player: Player = { id: row.id as string, name: row.name as string }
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
  track: () => void
}

let activeMapSession: MapSession | null = null
let mapOpChain: Promise<void> = Promise.resolve()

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
    const updated: Player = { ...current, name: nextName }
    cachedPlayer = updated
    playerPromise = Promise.resolve(updated)
    write('player', updated)

    if (activeMapSession && activeMapSession.active) {
      activeMapSession.player = updated
      activeMapSession.track()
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

  async loadProgress(): Promise<Progress> {
    const player = await this.getPlayer()
    const local = read<Progress>('progress', emptyProgress)

    if (!supabase || !remoteReady) {
      return local
    }

    try {
      const [playerRes, levelsRes, bossesRes] = await Promise.all([
        supabase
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

      const progress: Progress = {
        levels,
        bosses,
        currentNodeId: (playerRes.data?.current_node_id as string | null) ?? null,
      }
      write('progress', progress)
      return progress
    } catch (err) {
      warnOnce('loadProgress failed', err)
      return local
    }
  },

  async setCurrentNode(nodeId: string | null): Promise<void> {
    const local = read<Progress>('progress', emptyProgress)
    write('progress', { ...local, currentNodeId: nodeId })

    const player = await this.getPlayer()
    if (!supabase || !remoteReady) return

    try {
      const { error } = await supabase
        .from('players')
        .update({ current_node_id: nodeId })
        .eq('id', player.id)
      if (error) throw error
    } catch (err) {
      warnOnce('setCurrentNode failed', err)
    }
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

    try {
      const { error: insertErr } = await supabase.from('boss_results').insert({
        player_id: player.id,
        boss_id: bossId,
        score: safeScore,
        won,
      })
      if (insertErr) throw insertErr

      if (won) {
        const { error: nodeErr } = await supabase
          .from('players')
          .update({ current_node_id: bossId })
          .eq('id', player.id)
        if (nodeErr) throw nodeErr
      }
    } catch (err) {
      warnOnce('submitBossResult failed', err)
    }

    return next
  },

  async getLeaderboard(bossId: string): Promise<LeaderboardEntry[]> {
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
  },

  subscribeLeaderboard(bossId: string, onChange: (entries: LeaderboardEntry[]) => void): () => void {
    if (!supabase) return () => {}

    let active = true
    let channel: RealtimeChannel | null = null

    void this.getPlayer().then(() => {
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
          () => {
            if (!active) return
            void api.getLeaderboard(bossId).then((entries) => {
              if (active) onChange(entries)
            })
          },
        )
        .subscribe((status, err) => {
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            warnOnce('leaderboard realtime channel failed', err)
          }
        })
    })

    return () => {
      active = false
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

    const session: MapSession = {
      active: true,
      subscribed: false,
      currentNodeId: read<Progress>('progress', emptyProgress).currentNodeId,
      player: cachedPlayer,
      channel: null,
      track() {
        if (!this.active || !this.subscribed || !this.channel || !this.player) return
        const payload: Traveler = {
          playerId: this.player.id,
          name: this.player.name,
          nodeId: this.currentNodeId,
        }
        void this.channel.track(payload).catch((err) => {
          warnOnce('map presence track failed', err)
        })
      },
    }

    activeMapSession = session

    // Serialize join/leave operations on the shared MAP_CHANNEL topic so StrictMode
    // mount -> unmount -> remount never collides on the same channel name.
    mapOpChain = mapOpChain.then(async () => {
      try {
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
            session.track()
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            warnOnce('map presence channel failed', err)
          }
        })
      } catch (err) {
        warnOnce('map presence init failed', err)
      }
    })

    return {
      move(nodeId: string | null) {
        session.currentNodeId = nodeId
        session.track()
      },
      leave() {
        if (!session.active) return
        session.active = false
        if (activeMapSession === session) {
          activeMapSession = null
        }
        mapOpChain = mapOpChain.then(async () => {
          if (!session.channel || !supabase) return
          const ch = session.channel
          session.channel = null
          session.subscribed = false
          try {
            await ch.untrack()
          } catch {
            // ignore teardown errors
          }
          try {
            await supabase.removeChannel(ch)
          } catch {
            // ignore teardown errors
          }
        })
      },
    }
  },

  audioUrl(levelId: string, kind: 'char' | 'word'): string | null {
    if (!audioBaseUrl) return null
    const clip = `${levelId}-${kind}`
    if (!audioClips.has(clip)) return null
    return `${audioBaseUrl}/${clip}.mp3`
  },
}
