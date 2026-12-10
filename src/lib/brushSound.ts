import sfxManifest from '../game/sfx-manifest.json'
import { getSfxNodes, isMuted } from './audio'

// The sound of the brush itself: a looping bristle-drag texture that follows pointer
// speed, a contact thump on touch-down, and low impacts when a stroke lands or misses.
// Everything goes through the shared effects bus, so mute and master volume apply.

const BASE: string = sfxManifest.baseUrl
const VERSION: string = (sfxManifest as { version?: string }).version ?? ''
const CLIPS = new Set<string>((sfxManifest as { clips?: string[] }).clips ?? [])

const buffers = new Map<string, AudioBuffer>()
const requested = new Set<string>()
let noise: AudioBuffer | null = null

function nodes() {
  if (isMuted()) return null
  const n = getSfxNodes()
  if (!n || n.ctx.state !== 'running') return null
  return n
}

function load(ctx: AudioContext, name: string): void {
  if (!CLIPS.has(name) || requested.has(name)) return
  requested.add(name)
  void (async () => {
    try {
      const res = await fetch(`${BASE}/${name}.mp3${VERSION ? `?v=${encodeURIComponent(VERSION)}` : ''}`)
      if (!res.ok) return
      const bytes = await res.arrayBuffer()
      const buffer = await new Promise<AudioBuffer>((resolve, reject) => {
        const p = ctx.decodeAudioData(bytes, resolve, reject)
        if (p && typeof p.then === 'function') p.then(resolve, reject)
      })
      buffers.set(name, buffer)
    } catch {
      requested.delete(name) // keep the synthesized fallback, allow a retry later
    }
  })()
}

/** Start fetching the brush clips; safe to call repeatedly and before audio is unlocked. */
export function preloadBrushSounds(): void {
  const n = getSfxNodes()
  if (!n) return
  load(n.ctx, 'brushDrag')
  load(n.ctx, 'brushDown')
}

function noiseBuffer(ctx: AudioContext): AudioBuffer {
  if (!noise || noise.sampleRate !== ctx.sampleRate) {
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = noise.getChannelData(0)
    // Slightly brown-ish noise: closer to paper rasp than white hiss.
    let last = 0
    for (let i = 0; i < data.length; i++) {
      last = last * 0.6 + (Math.random() * 2 - 1) * 0.4
      data[i] = last * 1.8
    }
  }
  return noise
}

interface Drag {
  ctx: AudioContext
  src: AudioBufferSourceNode
  filter: BiquadFilterNode
  gain: GainNode
  sampled: boolean
}

let drag: Drag | null = null

function sineDrop(ctx: AudioContext, bus: AudioNode, from: number, to: number, level: number, dur: number): void {
  const t = ctx.currentTime
  const osc = ctx.createOscillator()
  const env = ctx.createGain()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(from, t)
  osc.frequency.exponentialRampToValueAtTime(to, t + dur)
  env.gain.setValueAtTime(0.0001, t)
  env.gain.exponentialRampToValueAtTime(level, t + 0.008)
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  osc.connect(env)
  env.connect(bus)
  osc.start(t)
  osc.stop(t + dur + 0.03)
}

function noiseBurst(ctx: AudioContext, bus: AudioNode, cutoff: number, level: number, dur: number): void {
  const t = ctx.currentTime
  const src = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const env = ctx.createGain()
  src.buffer = noiseBuffer(ctx)
  filter.type = 'lowpass'
  filter.frequency.value = cutoff
  env.gain.setValueAtTime(0.0001, t)
  env.gain.exponentialRampToValueAtTime(level, t + 0.006)
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  src.connect(filter)
  filter.connect(env)
  env.connect(bus)
  src.start(t, Math.random())
  src.stop(t + dur + 0.03)
}

/** Pointer touched the paper: contact thump, and the drag loop starts silent. */
export function brushDown(): void {
  brushUp()
  try {
    const n = nodes()
    if (!n) return
    const { ctx, bus } = n
    preloadBrushSounds()
    const t = ctx.currentTime

    const down = buffers.get('brushDown')
    if (down) {
      const s = ctx.createBufferSource()
      const g = ctx.createGain()
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 1400
      g.gain.value = 0.55
      s.buffer = down
      s.connect(lp)
      lp.connect(g)
      g.connect(bus)
      s.start(t)
    } else {
      noiseBurst(ctx, bus, 500, 0.25, 0.09)
    }
    sineDrop(ctx, bus, 120, 62, 0.28, 0.11)

    const sample = buffers.get('brushDrag')
    const src = ctx.createBufferSource()
    src.buffer = sample ?? noiseBuffer(ctx)
    src.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 500
    filter.Q.value = 0.4
    const gain = ctx.createGain()
    gain.gain.value = 0
    src.connect(filter)
    filter.connect(gain)
    gain.connect(bus)
    src.start(t, Math.random() * Math.max(0.1, src.buffer.duration - 0.2))
    drag = { ctx, src, filter, gain, sampled: !!sample }
  } catch {
    drag = null
  }
}

/** speed is 0 (still) to 1 (a fast slash). Call on every pointer move, and with 0 when it stops. */
export function brushMove(speed: number): void {
  const d = drag
  if (!d) return
  try {
    const v = Math.max(0, Math.min(1, speed))
    const t = d.ctx.currentTime
    // Rises fast with speed, falls a little slower, so it never clicks.
    const level = Math.pow(v, 0.6) * (d.sampled ? 1.5 : 0.5)
    d.gain.gain.setTargetAtTime(level, t, v > 0 ? 0.03 : 0.07)
    d.filter.frequency.setTargetAtTime(450 + v * v * 6500 + v * 1500, t, 0.04)
    d.src.playbackRate.setTargetAtTime(0.85 + v * 0.4, t, 0.08)
  } catch {
    // ignore
  }
}

/** Pointer lifted: fade the drag out and release the nodes. */
export function brushUp(): void {
  const d = drag
  if (!d) return
  drag = null
  try {
    const t = d.ctx.currentTime
    d.gain.gain.cancelScheduledValues(t)
    d.gain.gain.setTargetAtTime(0, t, 0.03)
    d.src.stop(t + 0.25)
    d.src.onended = () => {
      try {
        d.gain.disconnect()
      } catch {
        // ignore
      }
    }
  } catch {
    // ignore
  }
}

/** A stroke landed: low body under the blade sound. strength 0..1 from stroke speed. */
export function brushImpact(strength: number): void {
  try {
    const n = nodes()
    if (!n) return
    const s = Math.max(0, Math.min(1, strength))
    sineDrop(n.ctx, n.bus, 92 + s * 14, 46, 0.55 + s * 0.35, 0.2 + s * 0.06)
    noiseBurst(n.ctx, n.bus, 900 + s * 900, 0.12 + s * 0.1, 0.07)
  } catch {
    // ignore
  }
}

/** A wrong stroke: duller, deader, lower. */
export function brushThud(): void {
  try {
    const n = nodes()
    if (!n) return
    sineDrop(n.ctx, n.bus, 70, 36, 0.8, 0.3)
    noiseBurst(n.ctx, n.bus, 260, 0.35, 0.14)
  } catch {
    // ignore
  }
}

/** The last stroke: one deep hit under the bow release. */
export function brushFinish(): void {
  try {
    const n = nodes()
    if (!n) return
    sineDrop(n.ctx, n.bus, 110, 38, 1, 0.5)
    noiseBurst(n.ctx, n.bus, 1600, 0.2, 0.12)
  } catch {
    // ignore
  }
}
