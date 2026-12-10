import { lastSfxAt, playSfx, unlockAudio, type Sfx } from './audio'

// One delegated mechanism for interface sound, so call sites only need attributes:
//  - pointerdown on [data-sfx="<name>"] plays that effect ("none" silences the element);
//  - the mouse moving onto a button, [role="button"] or [data-sfx-hover] plays a quiet tick;
//  - a click on a plain button plays `tap`, unless its own handler already played something.

const HOVER_SELECTOR = 'button, [role="button"], [data-sfx-hover]'
const HOVER_GAP_MS = 70
const ELEMENT_GAP_MS = 180

let installed = false
let gestured = false
let lastHover = 0
const lastPlayed = new WeakMap<Element, number>()

function closest(target: EventTarget | null, selector: string): Element | null {
  return target instanceof Element ? target.closest(selector) : null
}

function isDisabled(el: Element): boolean {
  return (el as HTMLButtonElement).disabled === true || el.getAttribute('aria-disabled') === 'true'
}

export function installUiSounds(): void {
  if (installed || typeof document === 'undefined') return
  installed = true

  document.addEventListener(
    'pointerdown',
    (e) => {
      try {
        gestured = true
        const el = closest(e.target, '[data-sfx]')
        if (!el || isDisabled(el)) return
        const name = el.getAttribute('data-sfx')
        if (!name || name === 'none') return
        const now = performance.now()
        if (now - (lastPlayed.get(el) ?? 0) < ELEMENT_GAP_MS) return
        lastPlayed.set(el, now)
        unlockAudio()
        playSfx(name as Sfx)
      } catch {
        // sound must never break interaction
      }
    },
    { passive: true },
  )

  document.addEventListener('keydown', () => void (gestured = true), { passive: true })

  document.addEventListener(
    'pointerover',
    (e) => {
      try {
        if (!gestured || e.pointerType !== 'mouse') return
        const el = closest(e.target, HOVER_SELECTOR)
        if (!el || isDisabled(el)) return
        // Only when the pointer enters the element, not when it moves between its children.
        if (e.relatedTarget instanceof Node && el.contains(e.relatedTarget)) return
        const now = performance.now()
        if (now - lastHover < HOVER_GAP_MS) return
        lastHover = now
        playSfx('hover')
      } catch {
        // ignore
      }
    },
    { passive: true },
  )

  // Runs after the button's own handlers (React dispatches from the root, below document).
  document.addEventListener(
    'click',
    (e) => {
      try {
        const el = closest(e.target, 'button')
        if (!el || isDisabled(el) || el.closest('[data-sfx]')) return
        if (performance.now() - lastSfxAt() < 60) return // its handler already made a sound
        playSfx('tap')
      } catch {
        // ignore
      }
    },
    { passive: true },
  )
}
