import manifest from '../game/narration-manifest.json'
import { duckMusic, getSfxNodes, isMuted } from './audio'

const clips = new Set<string>(manifest.clips as string[])
const NARRATION_VOLUME = 0.95

let current: HTMLAudioElement | null = null
let timer: number | null = null
let token = 0

function release(audio: HTMLAudioElement) {
  if (current !== audio) return
  current = null
  duckMusic(false)
}

export function stopNarration(): void {
  try {
    token++
    if (timer != null) {
      window.clearTimeout(timer)
      timer = null
    }
    const audio = current
    if (audio) {
      current = null
      audio.pause()
      audio.removeAttribute('src')
      duckMusic(false)
    }
  } catch {
    // narration is decoration; never break the game
  }
}

function start(id: string, mine: number) {
  try {
    if (mine !== token) return
    // Muted, or audio not yet unlocked by a user gesture: stay silent.
    if (isMuted() || !getSfxNodes()) return
    const audio = new Audio(`${manifest.baseUrl}/${id}.mp3?v=${encodeURIComponent(manifest.version)}`)
    audio.volume = NARRATION_VOLUME
    audio.preload = 'auto'
    current = audio
    audio.addEventListener('ended', () => release(audio))
    audio.addEventListener('error', () => release(audio))
    audio.addEventListener('playing', () => {
      if (current !== audio) return
      if (isMuted()) stopNarration()
      else duckMusic(true)
    })
    const p = audio.play()
    if (p && typeof p.catch === 'function') p.catch(() => release(audio))
  } catch {
    current = null
  }
}

// Plays narration/<id>.mp3. Silent when the clip is missing, sound is muted or audio is locked.
export function narrate(id: string, opts?: { delayMs?: number }): void {
  try {
    if (!clips.has(id) || !manifest.baseUrl) return
    stopNarration()
    const mine = token
    const delay = opts?.delayMs ?? 0
    if (delay > 0) {
      timer = window.setTimeout(() => {
        timer = null
        start(id, mine)
      }, delay)
    } else {
      start(id, mine)
    }
  } catch {
    // never throws
  }
}
