import type { Level } from '../game/types'
import { api } from './api'

// Synthesized sound for Hanzi Road: plucked-string effects, gongs, a generative
// pentatonic ambience and pronunciation playback. No audio files besides
// optional pre-generated pronunciation clips.

export type Sfx = 'tap' | 'correct' | 'wrong' | 'stroke' | 'levelComplete' | 'bossHit' | 'bossWin' | 'bossLose' | 'travel'
type Mood = 'map' | 'level' | 'boss' | 'off'

const MUTE_KEY = 'hanzi-road:muted'
const MUSIC_LEVEL = 0.16
const DUCK_LEVEL = 0.25

let ctx: AudioContext | null = null
let master: GainNode | null = null
let sfxBus: GainNode | null = null
let musicBus: GainNode | null = null
let duckGain: GainNode | null = null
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
      musicBus.connect(duckGain)
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
      const data = noiseBuffer.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      if (desiredMood !== 'off') startMood(desiredMood)
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
  } catch {
    // audio unavailable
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
    osc.start(when)
    osc.stop(when + d + 0.1)
  })
  noiseBurst(when, dest, 1800, 0.8, gain * 0.4, 0.4)
}

export function playSfx(name: Sfx): void {
  try {
    const c = ready()
    if (!c || !sfxBus || muted) return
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
}

interface Voice {
  mood: Mood
  gain: GainNode
  stop(): void
}

let voice: Voice | null = null

function startMood(mood: Exclude<Mood, 'off'>): Voice | null {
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
    return o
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
        drones.forEach((o) => o.stop(now + 2))
        lfo.stop(now + 2)
      } catch {
        // already stopped
      }
      window.setTimeout(() => gain.disconnect(), 2200)
    },
  }
}

export function setMusic(mood: Mood): void {
  try {
    desiredMood = mood
    if (!ready()) return
    if (voice && voice.mood === mood) return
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
