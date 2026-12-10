import { brushDown, brushFinish, brushImpact, brushMove, brushThud, brushUp, preloadBrushSounds } from '../../lib/brushSound'

// Physical feedback for the Trace step: a living brush line on a canvas over
// hanzi-writer's own line, ink splatter, punch and shake, haptics, and the drag sound.
// It only listens (passively, in the capture phase) on the writing square; hanzi-writer
// keeps receiving every pointer event on its own SVG.

export interface BrushFx {
  strokeLanded(): void
  mistake(): void
  complete(): void
  destroy(): void
}

const INK = '#1c1814'

function reducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

function vibrate(pattern: number | number[]): void {
  try {
    navigator.vibrate?.(pattern)
  } catch {
    // ignore
  }
}

export function createBrushFx(paper: HTMLElement, canvas: HTMLCanvasElement, layer: HTMLElement, size: number): BrushFx {
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  canvas.width = Math.round(size * dpr)
  canvas.height = Math.round(size * dpr)
  const g = canvas.getContext('2d')
  if (g) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.fillStyle = INK
  }
  const scroll = paper.closest<HTMLElement>('.level-scroll')
  const unit = size / 320 // everything scales with the square

  let alive = true
  let drawing = false
  let pointerId = -1
  let lastX = 0
  let lastY = 0
  let lastT = 0
  let width = 0
  let travelled = 0
  let startT = 0
  let strokeSpeed = 0.5 // 0..1, of the stroke just drawn
  let stillTimer = 0
  // Dry-brush hairs: fixed per stroke, so the streaks run along the line instead of flickering.
  let hairs: { off: number; freq: number; phase: number; cut: number }[] = []
  let stains: HTMLElement[] = []
  const animations = new Set<Animation>()
  const timers = new Set<number>()

  function local(e: PointerEvent): [number, number] {
    const r = paper.getBoundingClientRect()
    return [((e.clientX - r.left) / (r.width || size)) * size, ((e.clientY - r.top) / (r.height || size)) * size]
  }

  function clearCanvas() {
    g?.clearRect(0, 0, size, size)
  }

  // One bristly dab: a filled circle with a few offset satellites for a rough edge.
  function dab(x: number, y: number, r: number) {
    if (!g) return
    g.globalAlpha = 0.9
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
    if (r > 2) {
      g.globalAlpha = 0.55
      for (let i = 0; i < 2; i++) {
        const a = Math.random() * Math.PI * 2
        const rr = r * (0.25 + Math.random() * 0.3)
        g.beginPath()
        g.arc(x + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.85, rr, 0, Math.PI * 2)
        g.fill()
      }
    }
  }

  function onDown(e: PointerEvent) {
    if (!alive || (e.pointerType === 'mouse' && e.button !== 0)) return
    drawing = true
    pointerId = e.pointerId
    ;[lastX, lastY] = local(e)
    lastT = e.timeStamp
    startT = e.timeStamp
    travelled = 0
    width = 3 * unit // tapered entry: the tip touches first
    canvas.classList.remove('is-fading')
    clearCanvas()
    hairs = Array.from({ length: 7 }, (_, i) => ({
      off: -1 + (i / 6) * 2 + (Math.random() - 0.5) * 0.18,
      freq: 0.05 + Math.random() * 0.09,
      phase: Math.random() * 6.28,
      cut: 0.15 + Math.random() * 0.7,
    }))
    // The brush lands heavy: a lopsided blot before the line starts.
    dab(lastX, lastY, 5.2 * unit)
    dab(lastX + 2.6 * unit, lastY + 1.8 * unit, 3.4 * unit)
    dab(lastX - 1.4 * unit, lastY + 3 * unit, 2.2 * unit)
    brushDown()
  }

  function onMove(e: PointerEvent) {
    if (!drawing || e.pointerId !== pointerId) return
    const [x, y] = local(e)
    const dx = x - lastX
    const dy = y - lastY
    const dist = Math.hypot(dx, dy)
    if (dist < 0.5) return
    const dt = Math.max(1, e.timeStamp - lastT)
    const v = Math.min(1, dist / dt / (1.4 * unit)) // 0 slow .. 1 fast slash
    // Slow = the brush sinks and the line swells; fast = it lifts and thins.
    let target = (19 - 13 * Math.pow(v, 0.7)) * unit
    // Taper in over the first stretch of the stroke.
    target *= Math.min(1, 0.25 + travelled / (26 * unit))
    const from = width
    const to = width + (target - width) * 0.3
    const steps = Math.max(1, Math.ceil(dist / Math.max(1, to * 0.22)))
    // Past a certain speed the brush runs dry: the band breaks into parallel hairs with gaps.
    const dry = travelled > 20 * unit ? Math.max(0, (v - 0.45) / 0.55) : 0
    const nx = -dy / dist
    const ny = dx / dist
    for (let i = 1; i <= steps; i++) {
      const k = i / steps
      const px = lastX + dx * k
      const py = lastY + dy * k
      const r = (from + (to - from) * k) / 2
      if (dry <= 0 || !g) {
        dab(px, py, r)
        continue
      }
      const along = travelled + dist * k
      const hr = Math.max(0.5, r * 0.17)
      const spread = r * 1.25
      for (const h of hairs) {
        if (Math.sin(along * h.freq + h.phase) * 0.5 + 0.5 < dry * h.cut) continue
        g.globalAlpha = 0.86
        g.beginPath()
        g.arc(px + nx * h.off * spread, py + ny * h.off * spread, hr, 0, Math.PI * 2)
        g.fill()
      }
    }
    width = to
    travelled += dist
    lastX = x
    lastY = y
    lastT = e.timeStamp
    brushMove(v)
    window.clearTimeout(stillTimer)
    stillTimer = window.setTimeout(() => brushMove(0), 70)
  }

  function onUp(e: PointerEvent) {
    if (!drawing || e.pointerId !== pointerId) return
    drawing = false
    window.clearTimeout(stillTimer)
    brushUp()
    const dur = Math.max(1, e.timeStamp - startT)
    strokeSpeed = Math.min(1, travelled / dur / (0.9 * unit))
    // Tapered exit: a short flick thinning out along the last direction.
    canvas.classList.add('is-fading')
  }

  function track(a: Animation, after?: () => void) {
    animations.add(a)
    const done = () => {
      animations.delete(a)
      after?.()
    }
    a.onfinish = done
    a.oncancel = done
  }

  function shake(px: number, ms: number) {
    if (!scroll || reducedMotion()) return
    const s = (x: number, y: number) => `translate3d(${x}px, ${y}px, 0)`
    track(
      scroll.animate(
        [
          { transform: s(0, 0), offset: 0 },
          { transform: s(-px, px * 0.7), offset: 0.1 },
          { transform: s(px * 0.55, -px * 0.3), offset: 0.26 },
          { transform: s(-px * 0.18, px * 0.1), offset: 0.5 },
          { transform: s(0, 0), offset: 1 },
        ],
        { duration: ms, easing: 'linear' },
      ),
    )
  }

  function punch(scale: number, ms: number) {
    if (reducedMotion()) return
    track(paper.animate(
        [
          { transform: 'scale(1)', offset: 0, easing: 'cubic-bezier(0.3, 0, 0.1, 1)' },
          { transform: `scale(${scale})`, offset: 0.14, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' },
          { transform: 'scale(1)', offset: 1 },
        ],
        { duration: ms },
      ))
  }

  function clearStains() {
    stains.forEach((el) => el.remove())
    stains = []
  }

  // Ink that lands and stays: a few uneven blots near the end of the stroke that soak
  // into the paper and remain as a pale stain until the next stroke.
  function blots(x: number, y: number, power: number) {
    clearStains()
    const count = 3 + Math.round(power * 2)
    const still = reducedMotion()
    for (let i = 0; i < count; i++) {
      const el = document.createElement('span')
      el.className = 'ink-blot'
      // One main blot, the rest much smaller and further off.
      const r = (i === 0 ? 5 + power * 4 : 1.2 + Math.random() * 3.2) * unit
      const a = Math.random() * Math.PI * 2
      const d = i === 0 ? 3 * unit : (9 + Math.random() * 22) * unit * (0.6 + power)
      const rad = () => 38 + Math.round(Math.random() * 30)
      el.style.width = `${r * 2 * (0.85 + Math.random() * 0.5)}px`
      el.style.height = `${r * 2}px`
      el.style.left = `${Math.max(2, Math.min(size - 2, x + Math.cos(a) * d)) - r}px`
      el.style.top = `${Math.max(2, Math.min(size - 2, y + Math.sin(a) * d)) - r}px`
      el.style.borderRadius = `${rad()}% ${rad()}% ${rad()}% ${rad()}% / ${rad()}% ${rad()}% ${rad()}% ${rad()}%`
      const rot = Math.round(Math.random() * 180)
      layer.appendChild(el)
      stains.push(el)
      if (still) {
        el.style.opacity = '0.14'
        continue
      }
      track(
        el.animate(
          [
            { transform: `rotate(${rot}deg) scale(0.5)`, opacity: 0.92, offset: 0, easing: 'cubic-bezier(0.1, 0.9, 0.2, 1)' },
            { transform: `rotate(${rot}deg) scale(1)`, opacity: 0.88, offset: 0.07, easing: 'cubic-bezier(0.4, 0, 0.7, 0.4)' },
            { transform: `rotate(${rot}deg) scale(1.12)`, opacity: 0.14, offset: 1 },
          ],
          { duration: 1300 + Math.random() * 900, delay: i * 22, fill: 'both' },
        ),
      )
    }
  }

  // The calligrapher's seal on finished work.
  function seal() {
    const el = document.createElement('span')
    el.className = 'ink-seal'
    el.textContent = '\u6210'
    layer.appendChild(el)
    if (reducedMotion()) return
    track(
      el.animate(
        [
          { transform: 'rotate(-13deg) scale(2.3)', opacity: 0, offset: 0, easing: 'cubic-bezier(0.7, 0, 0.9, 0.5)' },
          { transform: 'rotate(-5deg) scale(0.93)', opacity: 1, offset: 0.42, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' },
          { transform: 'rotate(-6deg) scale(1)', opacity: 1, offset: 1 },
        ],
        { duration: 330 },
      ),
    )
  }

  const opts: AddEventListenerOptions = { passive: true, capture: true }
  paper.addEventListener('pointerdown', onDown, opts)
  paper.addEventListener('pointermove', onMove, opts)
  window.addEventListener('pointerup', onUp, opts)
  window.addEventListener('pointercancel', onUp, opts)
  preloadBrushSounds()

  return {
    strokeLanded() {
      if (!alive) return
      clearCanvas()
      const p = strokeSpeed
      brushImpact(p)
      blots(lastX, lastY, p)
      punch(1.012 + p * 0.006, 190)
      shake(2 + p, 200)
      vibrate(12)
    },
    mistake() {
      if (!alive) return
      clearCanvas()
      brushThud()
      shake(6, 300)
      vibrate([28, 50, 28])
    },
    complete() {
      if (!alive) return
      // Lands just after the last stroke's own impact.
      const t = window.setTimeout(() => {
        timers.delete(t)
        if (!alive) return
        brushFinish()
        seal()
        punch(1.03, 260)
        shake(7, 420)
        vibrate([20, 40, 60, 40, 90])
      }, 90)
      timers.add(t)
    },
    destroy() {
      alive = false
      drawing = false
      paper.removeEventListener('pointerdown', onDown, opts)
      paper.removeEventListener('pointermove', onMove, opts)
      window.removeEventListener('pointerup', onUp, opts)
      window.removeEventListener('pointercancel', onUp, opts)
      window.clearTimeout(stillTimer)
      timers.forEach((t) => window.clearTimeout(t))
      timers.clear()
      brushUp()
      ;[...animations].forEach((a) => {
        try {
          a.cancel()
        } catch {
          // ignore
        }
      })
      animations.clear()
      stains = []
      layer.replaceChildren()
      clearCanvas()
    },
  }
}
