import type { GameContent, Level, Route } from '../../game/types'

export type QuestionKind = 'charToMeaning' | 'meaningToChar' | 'soundToChar' | 'charToPinyin'

export interface Option {
  levelId: string
  label: string
}

export interface Question {
  key: number
  kind: QuestionKind
  level: Level
  options: Option[]
  correctIndex: number
}

const KINDS: QuestionKind[] = ['charToMeaning', 'meaningToChar', 'soundToChar', 'charToPinyin']

export function stripTones(pinyin: string): string {
  return pinyin.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export function buildPool(content: GameContent, route: Route): Level[] {
  const ids = [...route.levelIds]
  if (route.requiresRouteId) {
    const required = content.routes.find((r) => r.id === route.requiresRouteId)
    if (required) ids.push(...required.levelIds)
  }
  const unique = [...new Set(ids)]
  return unique.map((id) => content.levels.find((l) => l.id === id)).filter((l): l is Level => !!l)
}

function labelFor(kind: QuestionKind, level: Level): string {
  if (kind === 'charToMeaning') return level.meaning
  if (kind === 'charToPinyin') return level.pinyin
  return level.hanzi
}

// Comparison key: two options with the same key would be indistinguishable answers.
// For pinyin we compare without tone marks so options differ by more than tone.
function strictKey(kind: QuestionKind, level: Level): string {
  if (kind === 'charToPinyin') return stripTones(level.pinyin)
  return labelFor(kind, level).toLowerCase()
}

function looseKey(kind: QuestionKind, level: Level): string {
  return labelFor(kind, level).toLowerCase()
}

function pickDistractors(kind: QuestionKind, answer: Level, all: Level[]): Level[] {
  const chosen: Level[] = []
  const strictUsed = new Set([strictKey(kind, answer)])
  const looseUsed = new Set([looseKey(kind, answer)])
  const candidates = shuffle(all.filter((l) => l.id !== answer.id && l.hanzi !== answer.hanzi))
  // First pass: options that differ by more than tone marks. Second pass: anything distinct.
  for (const pass of ['strict', 'loose'] as const) {
    for (const level of candidates) {
      if (chosen.length >= 3) break
      if (chosen.includes(level)) continue
      const sk = strictKey(kind, level)
      const lk = looseKey(kind, level)
      if (looseUsed.has(lk)) continue
      if (pass === 'strict' && strictUsed.has(sk)) continue
      chosen.push(level)
      strictUsed.add(sk)
      looseUsed.add(lk)
    }
  }
  return chosen
}

export function makeQuestion(
  key: number,
  pool: Level[],
  allLevels: Level[],
  lastLevelId: string | null,
): Question {
  const choices = pool.length > 1 ? pool.filter((l) => l.id !== lastLevelId) : pool
  const level = choices[Math.floor(Math.random() * choices.length)]
  const kind = KINDS[Math.floor(Math.random() * KINDS.length)]
  const distractors = pickDistractors(kind, level, allLevels)
  const options = shuffle([level, ...distractors]).map((l) => ({ levelId: l.id, label: labelFor(kind, l) }))
  return { key, kind, level, options, correctIndex: options.findIndex((o) => o.levelId === level.id) }
}

export function multiplierFor(combo: number): number {
  return Math.min(3, 1 + Math.max(0, combo - 1) * 0.5)
}
