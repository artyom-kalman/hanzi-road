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
    dab(lastX, lastY, width / 2)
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
    for (let i = 1; i <= steps; i++) {
      const k = i / steps
      dab(lastX + dx * k, lastY + dy * k, (from + (to - from) * k) / 2)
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
          { transform: s(0, 0) },
          { transform: s(-px, px * 0.6) },
          { transform: s(px * 0.8, -px * 0.4) },
          { transform: s(-px * 0.5, px * 0.3) },
          { transform: s(px * 0.25, 0) },
          { transform: s(0, 0) },
        ],
        { duration: ms, easing: 'ease-out' },
      ),
    )
  }

  function punch(scale: number, ms: number) {
    if (reducedMotion()) return
    track(paper.animate([{ transform: `scale(${scale})` }, { transform: 'scale(1)' }], { duration: ms, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' }))
  }

  function splatter(x: number, y: number, power: number) {
    if (reducedMotion()) return
    const count = 6 + Math.round(power * 6)
    for (let i = 0; i < count; i++) {
      const drop = document.createElement('span')
      drop.className = 'level-ink-drop'
      const r = (2 + Math.random() * 5) * unit
      drop.style.width = `${r * 2}px`
      drop.style.height = `${r * 2}px`
      drop.style.left = `${x - r}px`
      drop.style.top = `${y - r}px`
      layer.appendChild(drop)
      const a = Math.random() * Math.PI * 2
      const d = (18 + Math.random() * 46) * unit * (0.7 + power * 0.7)
      const tx = Math.cos(a) * d
      const ty = Math.sin(a) * d
      track(
        drop.animate(
          [
            { transform: 'translate3d(0, 0, 0) scale(0.4)', opacity: 0.95 },
            { transform: `translate3d(${tx}px, ${ty}px, 0) scale(1)`, opacity: 0.85, offset: 0.45 },
            { transform: `translate3d(${tx * 1.08}px, ${ty * 1.08 + 3}px, 0) scale(0.8)`, opacity: 0 },
          ],
          { duration: 420 + Math.random() * 260, easing: 'cubic-bezier(0.1, 0.8, 0.3, 1)', fill: 'forwards' },
        ),
        () => drop.remove(),
      )
    }
  }

  function ring(color: string, delay: number) {
    if (reducedMotion()) return
    const el = document.createElement('span')
    el.className = 'level-ink-ring'
    el.style.borderColor = color
    layer.appendChild(el)
    track(
      el.animate(
        [
          { transform: 'scale(0.12)', opacity: 0.9 },
          { transform: 'scale(1.5)', opacity: 0 },
        ],
        { duration: 760, delay, easing: 'cubic-bezier(0.1, 0.7, 0.2, 1)', fill: 'both' },
      ),
      () => el.remove(),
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
      splatter(lastX, lastY, p)
      punch(1.012 + p * 0.006, 150)
      shake(2 + p, 170)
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
        ring(INK, 0)
        ring('#b3261e', 110)
        splatter(size / 2, size / 2, 1)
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
      layer.replaceChildren()
      clearCanvas()
    },
  }
}
