// Shared contract. Every screen and the data layer code against these types.
// Change them only by agreement with the orchestrator.

export type Tone = 1 | 2 | 3 | 4 | 5 // 5 = neutral

export interface City {
  id: string // slug, e.g. "beijing"
  name: string // "Beijing"
  nameZh: string // "北京"
  pinyin: string // "Běijīng"
  lon: number // real longitude, degrees east
  lat: number // real latitude, degrees north
  fact: string // one or two sentences shown after the level
}

export interface Level {
  id: string // slug, e.g. "bei"
  hanzi: string // exactly one character, e.g. "北"
  pinyin: string // with tone mark, e.g. "běi"
  tone: Tone
  meaning: string // short English gloss, e.g. "north"
  cityId: string
  mnemonic: string // one sentence tying the shape to the meaning
  example: { hanzi: string; pinyin: string; meaning: string } // a word using the character
}

export interface Boss {
  id: string // slug
  name: string
  nameZh: string
  title: string // e.g. "Guardian of the Northern Gate"
  cityId: string // where the boss stands, at the end of the route
  taunt: string
  hp: number // number of correct answers needed to win
  secondsPerQuestion: number
}

export interface Route {
  id: string
  name: string
  nameZh: string
  description: string
  color: string // CSS colour for the road on the map
  levelIds: string[] // in travel order
  boss: Boss
  requiresRouteId: string | null // route whose boss must be beaten first; null for the starter
}

export interface GameContent {
  cities: City[]
  levels: Level[]
  routes: Route[]
  startRouteId: string
}

export interface Progress {
  levels: Record<string, { stars: 1 | 2 | 3; completedAt: string }>
  bosses: Record<string, { bestScore: number; defeatedAt: string }>
  currentNodeId: string | null // level id or boss id where the hero stands
}

export interface Player {
  id: string
  name: string
}

export interface LeaderboardEntry {
  playerId: string
  name: string
  score: number
  createdAt: string
}

export interface GlobalEntry {
  playerId: string
  name: string
  totalScore: number
  characters: number
  stars: number
  bossesDefeated: number
  rank: number
}

export interface GlobalTop {
  top: GlobalEntry[]
  me: GlobalEntry | null // the current player's own row with their real rank, or null if they have no score yet
}

export interface Traveler {
  playerId: string
  name: string
  nodeId: string | null
}

export interface MapPresence {
  move(nodeId: string | null): void
  leave(): void
}

export interface GameApi {
  getPlayer(): Promise<Player>
  setPlayerName(name: string): Promise<Player>
  loadProgress(): Promise<Progress>
  setCurrentNode(nodeId: string | null): Promise<void>
  completeLevel(levelId: string, stars: 1 | 2 | 3): Promise<Progress>
  submitBossResult(bossId: string, result: { score: number; won: boolean }): Promise<Progress>
  getLeaderboard(bossId: string): Promise<LeaderboardEntry[]>
  subscribeLeaderboard(bossId: string, onChange: (entries: LeaderboardEntry[]) => void): () => void
  joinMap(onChange: (travelers: Traveler[]) => void): MapPresence
  // Hall of Warriors: global top across the whole game, plus the caller's own rank.
  getGlobalTop(): Promise<GlobalTop>
  subscribeGlobalTop(onChange: (top: GlobalTop) => void): () => void
  // Pre-generated pronunciation clip, or null when none exists (fall back to speech synthesis).
  audioUrl(levelId: string, kind: 'char' | 'word'): string | null
}

// Navigation between screens, owned by App.tsx.
export type Screen =
  | { name: 'map' }
  | { name: 'level'; levelId: string }
  | { name: 'boss'; routeId: string }

export interface ScreenProps {
  content: GameContent
  progress: Progress
  player: Player
  navigate(screen: Screen): void
  // Call after any api call that returns a new Progress.
  onProgress(progress: Progress): void
}
