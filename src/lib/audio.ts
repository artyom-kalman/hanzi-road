import type { Level } from '../game/types'
import { api } from './api'
import sfxManifest from '../game/sfx-manifest.json'

// Sound for Hanzi Road: generated effect and music clips (sfx-manifest.json) with a
// synthesized fallback for each (plucked strings, gongs, a generative pentatonic
// ambience), plus pronunciation playback.

export type Sfx =
  | 'tap'
  | 'correct'
  | 'wrong'
  | 'stroke'
  | 'levelComplete'
  | 'bossHit'
  | 'bossWin'
  | 'bossLose'
  | 'travel'
  | 'characterComplete'
  | 'begin'
  | 'bossIntro'
  | 'finalBlow'
  | 'hover'
  | 'bell'
  | 'paper'
  | 'lock'
  | 'roar'
  | 'horn'
  | 'armour'
  | 'star'
type Mood = 'map' | 'level' | 'boss' | 'title' | 'off'

const MUTE_KEY = 'hanzi-road:muted'
// Music tracks are peak-normalised, so this is their peak level under effects (0.7 bus) and speech (1.0).
const MUSIC_LEVEL = 0.24
const DUCK_LEVEL = 0.22 // music under speech
const HERO_DUCK_LEVEL = 0.45 // music under the big one-shot effects

let ctx: AudioContext | null = null
let master: GainNode | null = null
let sfxBus: GainNode | null = null
let musicBus: GainNode | null = null
let duckGain: GainNode | null = null
let heroDuck: GainNode | null = null
let noiseBuffer: AudioBuffer | null = null
let muted = readMuted()
let desiredMood: Mood = 'off'

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1'
  } catch {
    return false
  }
}

// C-major pentatonic (C D E G A) as semitone offsets.
const PENTA = [0, 2, 4, 7, 9]
function pentaFreq(degree: number, base = 261.63): number {
  const octave = Math.floor(degree / PENTA.length)
  const step = PENTA[((degree % PENTA.length) + PENTA.length) % PENTA.length]
  return base * Math.pow(2, octave + step / 12)
}

// Must be called from a user gesture before any sound can play.
export function unlockAudio(): void {
  try {
    if (!ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctor) return
      ctx = new Ctor()
      master = ctx.createGain()
      master.gain.value = muted ? 0 : 1
      master.connect(ctx.destination)
      sfxBus = ctx.createGain()
      sfxBus.gain.value = 0.7
      sfxBus.connect(master)
      duckGain = ctx.createGain()
      duckGain.gain.value = 1
      duckGain.connect(master)
      musicBus = ctx.createGain()
      musicBus.gain.value = MUSIC_LEVEL
      heroDuck = ctx.createGain()
      heroDuck.gain.value = 1
      heroDuck.connect(duckGain)
      musicBus.connect(heroDuck)
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
      const data = noiseBuffer.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      if (desiredMood !== 'off') voice = startMood(desiredMood)
      loadScreenSamples(ctx, desiredMood)
      scheduleIdleSfxPreload(ctx)
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
  } catch {
    // audio unavailable
  }
}

// ---------- Recorded instrument samples ----------
// Small UI/screen effects are fetched on demand (current screen first, remaining SFX
// during idle time). Long music tracks stream lazily through HTMLAudioElement into
// musicBus only when their mood is entered, never all three up front.

// Which of the generated bow candidates plays when a character is finished:
// 'characterComplete-1', '-2' or '-3' (audition them at /sounds.html).
const CHARACTER_COMPLETE_CLIP = 'characterComplete-1'

const SAMPLE_BASE: string = sfxManifest.baseUrl
// Changes on every generation run so regenerated clips are not served from the HTTP cache.
const SAMPLE_VERSION: string = (sfxManifest as { version?: string }).version ?? ''
const AVAILABLE_CLIPS = new Set<string>(
  (sfxManifest.clips as string[]).filter(
    (name) => !name.startsWith('characterComplete-') || name === CHARACTER_COMPLETE_CLIP,
  ),
)
const CORE_SFX = ['tap', 'travel', 'begin']
const SCREEN_SFX: Record<Exclude<Mood, 'off'>, string[]> = {
  map: [...CORE_SFX, 'hover', 'paper', 'lock', 'roar', 'horn', 'bell'],
  title: [...CORE_SFX, 'hover', 'bell', 'armour', 'horn', 'paper'],
  level: ['stroke-1', 'stroke-2', 'stroke-3', 'correct', 'wrong', CHARACTER_COMPLETE_CLIP, 'levelComplete'],
  boss: ['bossIntro', 'bossHit', 'finalBlow', 'bossWin', 'bossLose', 'wrong'],
}
const ALL_SFX = [...AVAILABLE_CLIPS].filter((name) => !name.startsWith('music-'))
const STROKE_VARIANTS = ['stroke-1', 'stroke-2', 'stroke-3']
// Per-effect gain into the sfx bus, derived from measured integrated loudness (ffmpeg ebur128)
// of each clip after its peak normalisation, not set by ear. Targets before the 0.7 bus:
// interface -17 LUFS (tap), feedback -14 (stroke, correct, wrong, travel), reward and impact -11
// (the rest). Capped at 1.4 so a peak-normalised clip cannot clip the bus; bossHit (1.4 dB under its
// band) and characterComplete (5 dB under, a peaky bow shot) hit that cap.
const SAMPLE_GAIN: Record<Sfx, number> = {
  tap: 0.44,
  stroke: 0.55,
  correct: 0.59,
  wrong: 0.62,
  travel: 1,
  levelComplete: 0.62,
  bossHit: 1.4,
  bossWin: 0.68,
  bossLose: 0.58,
  characterComplete: 1.4,
  begin: 1.38,
  bossIntro: 0.9,
  finalBlow: 0.62,
  // Interface details: hover is barely there, the rest sit around the tap / feedback bands.
  hover: 0.12,
  bell: 0.5,
  paper: 0.5,
  lock: 0.5,
  roar: 0.7,
  horn: 0.6,
  armour: 0.5,
  star: 0.4,
}
// Seconds the music dips for the effects that should own the moment.
const HERO_SFX: Partial<Record<Sfx, number>> = {
  characterComplete: 3,
  begin: 3.5,
  bossIntro: 3,
  finalBlow: 3.5,
  bossWin: 4.5,
  levelComplete: 3,
}
// Per-mood gain into the music bus (which is already scaled by MUSIC_LEVEL).
// From measured loudness (map -12.0, level -15.3, boss -10.3 LUFS): after MUSIC_LEVEL the tracks sit
// at about -25 / -27 / -24 LUFS, 7-13 dB under the effect bands.
const LOOP_GAIN: Record<Exclude<Mood, 'off'>, number> = { map: 0.93, level: 1.08, boss: 0.86, title: 1 }
// The generated tracks fade out over their last ~5 s (to below -60 dB in the last 2 s), so the
// loop wraps to the start before that fade instead of playing through it.
const LOOP_TAIL_S = 5

const buffers = new Map<string, AudioBuffer>()
const onsets = new Map<string, number>()
// Generated clips differ a lot in level, so each is scaled to a common peak.
const norms = new Map<string, number>()
const requestedClips = new Set<string>()
let idlePreloadScheduled = false

function sampleUrl(name: string): string {
  return `${SAMPLE_BASE}/${name}.mp3${SAMPLE_VERSION ? `?v=${encodeURIComponent(SAMPLE_VERSION)}` : ''}`
}

function findPeak(buffer: AudioBuffer): number {
  let peak = 0
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch)
    for (let i = 0; i < data.length; i++) {
      const v = Math.abs(data[i])
      if (v > peak) peak = v
    }
  }
  return peak
}

// Offset of the first audible sample, so effects start on the tap rather than after
// the encoder's leading silence.
function findOnset(buffer: AudioBuffer, peak: number): number {
  const data = buffer.getChannelData(0)
  const limit = Math.min(data.length, Math.floor(buffer.sampleRate * 0.5))
  const threshold = Math.max(peak * 0.05, 0.002)
  for (let i = 0; i < limit; i++) {
    if (Math.abs(data[i]) > threshold) return Math.max(0, i / buffer.sampleRate - 0.004)
  }
  return 0
}

function loadClip(c: AudioContext, name: string): void {
  if (!AVAILABLE_CLIPS.has(name) || requestedClips.has(name)) return
  requestedClips.add(name)
  void (async () => {
    try {
      const res = await fetch(sampleUrl(name))
      if (!res.ok) return
      const bytes = await res.arrayBuffer()
      const buffer = await new Promise<AudioBuffer>((resolve, reject) => {
        const p = c.decodeAudioData(bytes, resolve, reject)
        if (p && typeof p.then === 'function') p.then(resolve, reject)
      })
      const peak = findPeak(buffer)
      norms.set(name, peak > 0 ? Math.min(1 / peak, 8) : 1)
      onsets.set(name, findOnset(buffer, peak))
      buffers.set(name, buffer)
    } catch {
      // keep the synthesized fallback
    }
  })()
}

function loadScreenSamples(c: AudioContext, mood: Mood): void {
  for (const name of CORE_SFX) loadClip(c, name)
  if (mood !== 'off') {
    for (const name of SCREEN_SFX[mood]) loadClip(c, name)
  }
}

function scheduleIdleSfxPreload(c: AudioContext): void {
  if (idlePreloadScheduled) return
  idlePreloadScheduled = true
  const preloadRemaining = () => {
    for (const name of ALL_SFX) loadClip(c, name)
  }
  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
  }
  window.setTimeout(() => {
    if (typeof win.requestIdleCallback === 'function') {
      win.requestIdleCallback(preloadRemaining, { timeout: 6000 })
    } else {
      preloadRemaining()
    }
  }, 2500)
}

// Plays the recorded effect; returns false when it is not loaded yet.
function playSample(name: Sfx, rate?: number): boolean {
  const c = ready()
  if (!c || !sfxBus) return false
  let key: string = name
  if (name === 'stroke') {
    const loaded = STROKE_VARIANTS.filter((v) => buffers.has(v))
    if (!loaded.length) return false
    key = loaded[Math.floor(Math.random() * loaded.length)]
  }
  if (name === 'characterComplete') key = CHARACTER_COMPLETE_CLIP
  const buffer = buffers.get(key)
  if (!buffer) return false
  const src = c.createBufferSource()
  src.buffer = buffer
  if (name === 'stroke') src.playbackRate.value = 0.95 + Math.random() * 0.1
  else if (rate && Number.isFinite(rate) && rate > 0) src.playbackRate.value = Math.min(4, Math.max(0.25, rate))
  const gain = c.createGain()
  gain.gain.value = SAMPLE_GAIN[name] * (norms.get(key) ?? 1)
  src.connect(gain).connect(sfxBus)
  src.onended = () => {
    src.disconnect()
    gain.disconnect()
  }
  src.start(c.currentTime + 0.005, onsets.get(key) ?? 0)
  return true
}

// Lazily-created streaming tracks (HTMLAudioElement -> MediaElementAudioSourceNode -> musicBus)
// so long music files stream instead of decoding tens of MB of PCM up front.
interface StreamTrack {
  audio: HTMLAudioElement
  source: MediaElementAudioSourceNode
  gain: GainNode
  failed: boolean
  stopTimer: number | null
  gen: number
}
const streamTracks = new Map<Exclude<Mood, 'off'>, StreamTrack>()

function getStreamTrack(c: AudioContext, mood: Exclude<Mood, 'off'>): StreamTrack | null {
  const clipName = `music-${mood}`
  if (!AVAILABLE_CLIPS.has(clipName) || !musicBus) return null
  const existing = streamTracks.get(mood)
  if (existing) return existing.failed ? null : existing
  try {
    const audio = new Audio()
    audio.crossOrigin = 'anonymous'
    audio.loop = true
    audio.preload = 'auto'
    audio.src = sampleUrl(clipName)
    const source = c.createMediaElementSource(audio)
    const gain = c.createGain()
    gain.gain.value = 0.0001
    source.connect(gain).connect(musicBus)
    const track: StreamTrack = { audio, source, gain, failed: false, stopTimer: null, gen: 0 }
    audio.addEventListener('error', () => {
      track.failed = true
      if (voice && voice.sampled && voice.mood === mood && desiredMood === mood) {
        voice.stop()
        voice = startSynthMood(mood)
      }
    })
    let wrapping = false
    audio.addEventListener('timeupdate', () => {
      const d = audio.duration
      if (wrapping || !Number.isFinite(d) || d < 4 * LOOP_TAIL_S || d - audio.currentTime > LOOP_TAIL_S) return
      // Fading out for a mood change: let it finish rather than restart.
      if (track.stopTimer !== null || !voice || voice.mood !== mood) return
      wrapping = true
      const t = c.currentTime
      gain.gain.cancelScheduledValues(t)
      gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), t)
      gain.gain.linearRampToValueAtTime(0.0001, t + 0.08)
      window.setTimeout(() => {
        // Stay locked until the seek has really happened: timeupdate keeps reporting the old
        // position while seeking, which used to re-trigger the wrap and stutter the music.
        const release = () => {
          wrapping = false
        }
        audio.addEventListener('seeked', release, { once: true })
        window.setTimeout(release, 4000)
        try {
          audio.currentTime = 0
        } catch {
          // ignore
        }
        if (track.stopTimer !== null || !voice || voice.mood !== mood) return
        const t2 = c.currentTime
        gain.gain.cancelScheduledValues(t2)
        gain.gain.setValueAtTime(0.0001, t2)
        gain.gain.linearRampToValueAtTime(LOOP_GAIN[mood], t2 + 0.12)
      }, 90)
    })
    streamTracks.set(mood, track)
    return track
  } catch {
    return null
  }
}

function startStreamMood(mood: Exclude<Mood, 'off'>): Voice | null {
  const c = ready()
  if (!c || !musicBus) return null
  const track = getStreamTrack(c, mood)
  if (!track) return null

  if (track.stopTimer !== null) {
    window.clearTimeout(track.stopTimer)
    track.stopTimer = null
  }
  const gen = ++track.gen
  const now = c.currentTime
  const targetGain = LOOP_GAIN[mood]
  track.gain.gain.cancelScheduledValues(now)
  track.gain.gain.setValueAtTime(Math.max(track.gain.gain.value, 0.0001), now)
  track.gain.gain.exponentialRampToValueAtTime(targetGain, now + 1.5)

  void track.audio.play().catch(() => {
    // Autoplay blocked or network error: fall back to synth only if load actually failed.
    if (track.audio.error) {
      track.failed = true
      if (voice && voice.sampled && voice.mood === mood && desiredMood === mood) {
        voice.stop()
        voice = startSynthMood(mood)
      }
    }
  })

  return {
    mood,
    gain: track.gain,
    sampled: true,
    stop() {
      const stopNow = c.currentTime
      try {
        track.gain.gain.cancelScheduledValues(stopNow)
        track.gain.gain.setValueAtTime(Math.max(track.gain.gain.value, 0.0001), stopNow)
        track.gain.gain.exponentialRampToValueAtTime(0.0001, stopNow + 1.5)
      } catch {
        // already stopped
      }
      if (track.stopTimer !== null) window.clearTimeout(track.stopTimer)
      track.stopTimer = window.setTimeout(() => {
        track.stopTimer = null
        if (track.gen === gen) {
          try {
            track.audio.pause()
          } catch {
            // ignore
          }
        }
      }, 1600)
    },
  }
}

function ready(): AudioContext | null {
  return ctx && master && sfxBus && musicBus ? ctx : null
}

// A guzheng-like pluck: bright attack, slight downward bend into pitch, fast decay.
function pluck(freq: number, when: number, dest: AudioNode, gain = 0.35, decay = 1.2) {
  const c = ready()
  if (!c) return
  const osc = c.createOscillator()
  const osc2 = c.createOscillator()
  const filter = c.createBiquadFilter()
  const env = c.createGain()
  osc.type = 'triangle'
  osc2.type = 'sawtooth'
  osc.frequency.setValueAtTime(freq * 1.03, when)
  osc.frequency.exponentialRampToValueAtTime(freq, when + 0.06)
  osc2.frequency.setValueAtTime(freq * 1.03, when)
  osc2.frequency.exponentialRampToValueAtTime(freq, when + 0.06)
  osc2.detune.value = 4
  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(Math.min(freq * 8, 9000), when)
  filter.frequency.exponentialRampToValueAtTime(Math.max(freq * 1.5, 300), when + decay * 0.6)
  filter.Q.value = 2
  env.gain.setValueAtTime(0.0001, when)
  env.gain.exponentialRampToValueAtTime(gain, when + 0.004)
  env.gain.exponentialRampToValueAtTime(0.0001, when + decay)
  const mix2 = c.createGain()
  mix2.gain.value = 0.25
  osc.connect(filter)
  osc2.connect(mix2).connect(filter)
  filter.connect(env).connect(dest)
  osc.onended = () => {
    osc.disconnect()
    filter.disconnect()
    env.disconnect()
  }
  osc2.onended = () => {
    osc2.disconnect()
    mix2.disconnect()
  }
  osc.start(when)
  osc2.start(when)
  osc.stop(when + decay + 0.05)
  osc2.stop(when + decay + 0.05)
}

function noiseBurst(when: number, dest: AudioNode, freq: number, q: number, gain: number, dur: number) {
  const c = ready()
  if (!c || !noiseBuffer) return
  const src = c.createBufferSource()
  src.buffer = noiseBuffer
  const filter = c.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = freq
  filter.Q.value = q
  const env = c.createGain()
  env.gain.setValueAtTime(gain, when)
  env.gain.exponentialRampToValueAtTime(0.0001, when + dur)
  src.connect(filter).connect(env).connect(dest)
  src.onended = () => {
    src.disconnect()
    filter.disconnect()
    env.disconnect()
  }
  src.start(when)
  src.stop(when + dur + 0.05)
}

function woodblock(when: number, dest: AudioNode, freq = 190, gain = 0.6) {
  const c = ready()
  if (!c) return
  const osc = c.createOscillator()
  const env = c.createGain()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(freq * 1.4, when)
  osc.frequency.exponentialRampToValueAtTime(freq, when + 0.03)
  env.gain.setValueAtTime(0.0001, when)
  env.gain.exponentialRampToValueAtTime(gain, when + 0.003)
  env.gain.exponentialRampToValueAtTime(0.0001, when + 0.22)
  osc.connect(env).connect(dest)
  osc.onended = () => {
    osc.disconnect()
    env.disconnect()
  }
  osc.start(when)
  osc.stop(when + 0.3)
  noiseBurst(when, dest, freq * 4, 3, gain * 0.3, 0.05)
}

// Gong: inharmonic partials with a long decay and a slight pitch sag.
function gong(when: number, dest: AudioNode, base = 85, gain = 0.4, decay = 4) {
  const c = ready()
  if (!c) return
  const partials = [1, 1.48, 1.92, 2.56, 3.17, 4.12, 5.4]
  partials.forEach((ratio, i) => {
    const osc = c.createOscillator()
    const env = c.createGain()
    osc.type = 'sine'
    const f = base * ratio
    osc.frequency.setValueAtTime(f * 1.01, when)
    osc.frequency.exponentialRampToValueAtTime(f * 0.985, when + decay)
    const g = gain / (1 + i * 0.7)
    const d = decay / (1 + i * 0.35)
    env.gain.setValueAtTime(0.0001, when)
    env.gain.exponentialRampToValueAtTime(g, when + 0.015 + i * 0.01)
    env.gain.exponentialRampToValueAtTime(0.0001, when + d)
    osc.connect(env).connect(dest)
    osc.onended = () => {
      osc.disconnect()
      env.disconnect()
    }
    osc.start(when)
    osc.stop(when + d + 0.1)
  })
  noiseBurst(when, dest, 1800, 0.8, gain * 0.4, 0.4)
}

let sfxRequestedAt = -1e9
// When playSfx was last called (performance.now()), so the delegated button tap can stand down.
export function lastSfxAt(): number {
  return sfxRequestedAt
}

export function playSfx(name: Sfx, rate?: number): void {
  try {
    if (name !== 'hover') sfxRequestedAt = performance.now()
    const c = ready()
    if (!c || !sfxBus || muted) return
    dipMusic(HERO_SFX[name])
    if (playSample(name, rate)) return
    const t = c.currentTime + 0.01
    const bus = sfxBus
    switch (name) {
      case 'tap':
        pluck(pentaFreq(7), t, bus, 0.18, 0.4)
        break
      case 'stroke':
        pluck(pentaFreq(5 + Math.floor(Math.random() * 5)), t, bus, 0.25, 0.8)
        break
      case 'correct':
        pluck(pentaFreq(7), t, bus, 0.3, 1)
        pluck(pentaFreq(9), t + 0.09, bus, 0.3, 1.3)
        break
      case 'wrong':
        woodblock(t, bus, 150, 0.55)
        woodblock(t + 0.13, bus, 120, 0.45)
        break
      case 'travel':
        ;[4, 5, 7].forEach((d, i) => pluck(pentaFreq(d), t + i * 0.12, bus, 0.22, 0.9))
        break
      case 'levelComplete':
        ;[0, 2, 4, 5, 7, 9].forEach((d, i) => pluck(pentaFreq(d + 3), t + i * 0.09, bus, 0.28, 1.4))
        pluck(pentaFreq(12), t + 0.6, bus, 0.32, 2.2)
        pluck(pentaFreq(5), t + 0.6, bus, 0.2, 2.2)
        break
      case 'bossHit':
        gong(t, bus, 110, 0.35, 2.2)
        break
      case 'bossWin':
        gong(t, bus, 80, 0.45, 5)
        ;[5, 7, 9, 10, 12].forEach((d, i) => pluck(pentaFreq(d), t + 0.4 + i * 0.1, bus, 0.25, 1.6))
        break
      case 'bossLose':
        ;[9, 7, 5, 4, 2, 0].forEach((d, i) => pluck(pentaFreq(d, 220), t + i * 0.2, bus, 0.26, 1.4))
        gong(t + 1.2, bus, 60, 0.3, 3.5)
        break
      case 'characterComplete':
        // Bow shot: rising creak, low thrum with a rush of air, shimmering tail.
        noiseBurst(t, bus, 900, 6, 0.12, 0.35)
        pluck(pentaFreq(0, 65.41), t + 0.4, bus, 0.5, 2.2)
        noiseBurst(t + 0.4, bus, 2600, 0.7, 0.3, 0.5)
        ;[10, 12, 14, 17].forEach((d, i) => pluck(pentaFreq(d), t + 0.5 + i * 0.07, bus, 0.14, 2.4))
        break
      case 'begin':
        gong(t, bus, 65, 0.5, 5)
        ;[0, 2, 4, 5, 7].forEach((d, i) => pluck(pentaFreq(d), t + 0.5 + i * 0.16, bus, 0.2, 2))
        break
      case 'bossIntro':
        for (let i = 0; i < 10; i++) woodblock(t + 1.4 * (1 - Math.pow(1 - i / 10, 1.6)), bus, 70, 0.2 + i * 0.04)
        gong(t + 1.5, bus, 55, 0.5, 3.5)
        break
      case 'finalBlow':
        noiseBurst(t, bus, 4200, 1.2, 0.45, 0.22)
        gong(t + 0.16, bus, 60, 0.55, 5)
        woodblock(t + 0.16, bus, 50, 0.7)
        break
    }
  } catch {
    // never throw from sound
  }
}

// ---------- Generative ambient music ----------

interface MoodConfig {
  stepMs: number // time grid
  density: number // probability of a note per step
  low: number // lowest degree
  span: number // degrees above low
  drone: number // drone root frequency
  drum: boolean
}

const MOODS: Record<Exclude<Mood, 'off'>, MoodConfig> = {
  map: { stepMs: 520, density: 0.42, low: 3, span: 9, drone: 65.41, drum: false },
  level: { stepMs: 760, density: 0.26, low: 4, span: 7, drone: 73.42, drum: false },
  boss: { stepMs: 260, density: 0.5, low: 0, span: 8, drone: 55, drum: true },
  title: { stepMs: 640, density: 0.34, low: 2, span: 8, drone: 65.41, drum: true },
}

interface Voice {
  mood: Mood
  gain: GainNode
  sampled?: boolean
  stop(): void
}

let voice: Voice | null = null

function startMood(mood: Exclude<Mood, 'off'>): Voice | null {
  const stream = startStreamMood(mood)
  if (stream) return stream
  return startSynthMood(mood)
}

function startSynthMood(mood: Exclude<Mood, 'off'>): Voice | null {
  const c = ready()
  if (!c || !musicBus) return null
  const cfg = MOODS[mood]
  const gain = c.createGain()
  gain.gain.setValueAtTime(0.0001, c.currentTime)
  gain.gain.exponentialRampToValueAtTime(1, c.currentTime + 2.5)
  gain.connect(musicBus)

  // Soft drone: root and fifth through a lowpass, with a slow swell.
  const droneFilter = c.createBiquadFilter()
  droneFilter.type = 'lowpass'
  droneFilter.frequency.value = 400
  const droneGain = c.createGain()
  droneGain.gain.value = 0.22
  const lfo = c.createOscillator()
  const lfoGain = c.createGain()
  lfo.frequency.value = 0.07
  lfoGain.gain.value = 0.08
  lfo.connect(lfoGain).connect(droneGain.gain)
  const drones = [cfg.drone, cfg.drone * 1.5, cfg.drone * 2.003].map((f, i) => {
    const o = c.createOscillator()
    o.type = i === 0 ? 'sine' : 'triangle'
    o.frequency.value = f
    const g = c.createGain()
    g.gain.value = i === 0 ? 1 : 0.35
    o.connect(g).connect(droneFilter)
    o.start()
    return { o, g }
  })
  droneFilter.connect(droneGain).connect(gain)
  lfo.start()

  let step = 0
  let last = cfg.low + Math.floor(cfg.span / 2)
  let nextTime = c.currentTime + 0.3
  const tick = () => {
    const cc = ready()
    if (!cc) return
    while (nextTime < cc.currentTime + 0.6) {
      if (cfg.drum && step % 2 === 0) {
        woodblock(nextTime, gain, step % 8 === 0 ? 70 : 95, step % 8 === 0 ? 0.5 : 0.25)
      }
      if (Math.random() < cfg.density) {
        // Random walk on the scale keeps phrases melodic.
        last += [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)]
        if (last < cfg.low) last = cfg.low + 1
        if (last > cfg.low + cfg.span) last = cfg.low + cfg.span - 1
        pluck(pentaFreq(last, 196), nextTime, gain, 0.16, mood === 'boss' ? 0.9 : 2.4)
        if (Math.random() < 0.15) pluck(pentaFreq(last - 5, 196), nextTime + 0.02, gain, 0.08, 2.4)
      }
      step++
      nextTime += (cfg.stepMs / 1000) * (mood === 'boss' ? 1 : 0.85 + Math.random() * 0.3)
    }
  }
  const timer = window.setInterval(tick, 150)
  tick()

  return {
    mood,
    gain,
    stop() {
      window.clearInterval(timer)
      const now = c.currentTime
      try {
        gain.gain.cancelScheduledValues(now)
        gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), now)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.8)
        drones.forEach(({ o }) => o.stop(now + 2))
        lfo.stop(now + 2)
      } catch {
        // already stopped
      }
      window.setTimeout(() => {
        drones.forEach(({ o, g }) => {
          o.disconnect()
          g.disconnect()
        })
        lfo.disconnect()
        lfoGain.disconnect()
        droneFilter.disconnect()
        droneGain.disconnect()
        gain.disconnect()
      }, 2200)
    },
  }
}

export function setMusic(mood: Mood): void {
  try {
    desiredMood = mood
    const c = ready()
    if (!c) return
    if (mood !== 'off') loadScreenSamples(c, mood)
    if (voice && voice.mood === mood) {
      // A stream started before the first user gesture was blocked by autoplay: start it now.
      const track = mood !== 'off' ? streamTracks.get(mood) : undefined
      if (track && !track.failed && track.audio.paused) void track.audio.play().catch(() => {})
      return
    }
    voice?.stop()
    voice = null
    if (mood !== 'off') voice = startMood(mood)
  } catch {
    // ignore
  }
}

// ---------- Speech ----------

let speechToken = 0
let currentAudio: HTMLAudioElement | null = null
let currentResolve: (() => void) | null = null

function duck(on: boolean) {
  const c = ready()
  if (!c || !duckGain) return
  const now = c.currentTime
  duckGain.gain.cancelScheduledValues(now)
  duckGain.gain.setValueAtTime(duckGain.gain.value, now)
  duckGain.gain.linearRampToValueAtTime(on ? DUCK_LEVEL : 1, now + (on ? 0.15 : 0.8))
}

// Lets the narrator lower the music while it speaks and bring it back after.
export function duckMusic(on: boolean): void {
  try {
    duck(on)
  } catch {
    // never let a duck break playback
  }
}

// Briefly pulls the music down under a big effect, independent of the speech duck.
function dipMusic(seconds: number | undefined) {
  const c = ready()
  if (!c || !heroDuck || !seconds) return
  const now = c.currentTime
  heroDuck.gain.cancelScheduledValues(now)
  heroDuck.gain.setValueAtTime(heroDuck.gain.value, now)
  heroDuck.gain.linearRampToValueAtTime(HERO_DUCK_LEVEL, now + 0.12)
  heroDuck.gain.setValueAtTime(HERO_DUCK_LEVEL, now + seconds)
  heroDuck.gain.linearRampToValueAtTime(1, now + seconds + 1.2)
}

function getVoices(): Promise<SpeechSynthesisVoice[]> {
  const synth = window.speechSynthesis
  const list = synth.getVoices()
  if (list.length) return Promise.resolve(list)
  return new Promise((resolve) => {
    const done = () => {
      synth.removeEventListener('voiceschanged', done)
      resolve(synth.getVoices())
    }
    synth.addEventListener('voiceschanged', done)
    window.setTimeout(done, 1200)
  })
}

function pickVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const zh = voices.filter((v) => /^zh|^cmn/i.test(v.lang))
  if (!zh.length) return null
  const score = (v: SpeechSynthesisVoice) => {
    let s = 0
    const lang = v.lang.toLowerCase().replace('_', '-')
    if (lang === 'zh-cn' || lang.startsWith('cmn')) s += 10
    if (/hans|mainland|putonghua|mandarin/i.test(v.name)) s += 4
    if (/natural|neural|premium|enhanced|google/i.test(v.name)) s += 5
    if (/hk|tw|cantonese|yue/i.test(lang + v.name)) s -= 8
    if (v.localService) s += 1
    return s
  }
  return zh.sort((a, b) => score(b) - score(a))[0]
}

/** Stops any pronunciation in progress (safe to call anytime). */
export function stopSpeech(): void {
  speechToken++
  try {
    currentAudio?.pause()
  } catch {
    // ignore
  }
  currentAudio = null
  try {
    window.speechSynthesis?.cancel()
  } catch {
    // ignore
  }
  const r = currentResolve
  currentResolve = null
  r?.()
  duck(false)
}

// Speaks the character (or its example word). Uses the pre-generated clip when one exists.
export function speak(level: Level, kind: 'char' | 'word' = 'char'): Promise<void> {
  if (!ready() || muted) return Promise.resolve()
  stopSpeech()
  const token = ++speechToken
  const text = kind === 'word' ? level.example.hanzi : level.hanzi

  return new Promise<void>((resolve) => {
    let finished = false
    const finish = () => {
      if (finished) return
      finished = true
      if (currentResolve === finish) currentResolve = null
      if (token === speechToken) duck(false)
      resolve()
    }
    currentResolve = finish
    duck(true)

    const synthFallback = () => {
      if (token !== speechToken) return finish()
      try {
        const synth = window.speechSynthesis
        if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return finish()
        void getVoices().then((voices) => {
          if (token !== speechToken) return finish()
          const u = new SpeechSynthesisUtterance(text)
          u.lang = 'zh-CN'
          const v = pickVoice(voices)
          if (v) u.voice = v
          u.rate = kind === 'char' ? 0.7 : 0.8
          u.onend = finish
          u.onerror = finish
          synth.cancel()
          synth.speak(u)
          // Safety net: some engines never fire onend.
          window.setTimeout(finish, 6000)
        }, finish)
      } catch {
        finish()
      }
    }

    let url: string | null = null
    try {
      url = api.audioUrl(level.id, kind)
    } catch {
      url = null
    }
    if (!url) return synthFallback()
    try {
      const audio = new Audio(url)
      currentAudio = audio
      audio.onended = finish
      audio.onerror = () => {
        if (currentAudio === audio) currentAudio = null
        synthFallback()
      }
      audio.play().catch(() => {
        if (currentAudio === audio) currentAudio = null
        synthFallback()
      })
      window.setTimeout(finish, 8000)
    } catch {
      synthFallback()
    }
  })
}

export function setMuted(value: boolean): void {
  muted = value
  try {
    localStorage.setItem(MUTE_KEY, value ? '1' : '0')
  } catch {
    // storage unavailable
  }
  try {
    if (value) stopSpeech()
    const c = ready()
    if (c && master) {
      master.gain.cancelScheduledValues(c.currentTime)
      master.gain.setValueAtTime(master.gain.value, c.currentTime)
      master.gain.linearRampToValueAtTime(value ? 0 : 1, c.currentTime + 0.1)
    }
  } catch {
    // ignore
  }
}

export function isMuted(): boolean {
  return muted
}

// Shared context and effects bus for brushSound.ts; null until audio is unlocked.
export function getSfxNodes(): { ctx: AudioContext; bus: GainNode } | null {
  return ctx && sfxBus ? { ctx, bus: sfxBus } : null
}
