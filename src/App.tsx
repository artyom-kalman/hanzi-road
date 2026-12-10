import { lazy, Suspense, useEffect, useState } from 'react'
import { content } from './game/content'
import type { Player, Progress, Screen } from './game/types'
import { api } from './lib/api'
import { playSfx, unlockAudio } from './lib/audio'
import Lanterns from './components/Lanterns'
import TitleScenery from './components/TitleScenery'
import MapScreen from './screens/MapScreen'

const loadLevelScreen = () => import('./screens/LevelScreen')
const loadBossScreen = () => import('./screens/BossScreen')
const LevelScreen = lazy(loadLevelScreen)
const BossScreen = lazy(loadBossScreen)

let screensPreloaded = false
function preloadScreensOnIdle(): () => void {
  if (screensPreloaded) return () => {}
  const run = () => {
    if (screensPreloaded) return
    screensPreloaded = true
    void loadLevelScreen()
    void loadBossScreen()
  }
  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
    cancelIdleCallback?: (id: number) => void
  }
  if (typeof win.requestIdleCallback === 'function') {
    const id = win.requestIdleCallback(run, { timeout: 3000 })
    return () => win.cancelIdleCallback?.(id)
  }
  const id = window.setTimeout(run, 1500)
  return () => window.clearTimeout(id)
}

// Deep link for testing and sharing: ?screen=level:<levelId> or ?screen=boss:<routeId>.
function deepLink(): Screen | null {
  try {
    const raw = new URLSearchParams(window.location.search).get('screen')
    if (!raw) return null
    const [kind, id] = raw.split(':')
    if (kind === 'map') return { name: 'map' }
    if (kind === 'level' && content.levels.some((l) => l.id === id)) return { name: 'level', levelId: id }
    if (kind === 'boss' && content.routes.some((r) => r.id === id)) return { name: 'boss', routeId: id }
  } catch {
    /* ignore */
  }
  return null
}

const initialScreen = deepLink()
const TITLE = ['汉', '字', '之', '路']

export default function App() {
  const [screen, setScreen] = useState<Screen>(initialScreen ?? { name: 'map' })
  const [started, setStarted] = useState(initialScreen !== null)
  const [player, setPlayer] = useState<Player | null>(null)
  const [progress, setProgress] = useState<Progress | null>(null)

  useEffect(() => {
    let cancelled = false
    Promise.all([api.getPlayer(), api.loadProgress()]).then(([loadedPlayer, loadedProgress]) => {
      if (cancelled) return
      setPlayer(loadedPlayer)
      setProgress(loadedProgress)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!started || screen.name !== 'map' || !player || !progress) return
    return preloadScreensOnIdle()
  }, [started, screen.name, player, progress])

  if (!started) {
    const hasProgress = !!progress && (Object.keys(progress.levels).length > 0 || Object.keys(progress.bosses).length > 0)
    const learned = progress ? Object.keys(progress.levels).length : 0
    return (
      <main className="title-screen ink-paper ink-wash">
        <div className="title-sun" aria-hidden="true" />
        <TitleScenery />
        <Lanterns variant="title" lightUp />
        <div className="title-inner">
          <h1 className="title-zh" lang="zh" aria-label="汉字之路">
            {TITLE.map((ch, i) => (
              <span key={ch} className="title-zh-char" style={{ animationDelay: `${0.15 + i * 0.28}s` }} aria-hidden="true">
                {ch}
              </span>
            ))}
          </h1>
          <div className="title-en-row">
            <span className="title-en ink-title">Hanzi Road</span>
            <span className="title-seal ink-seal ink-seal--sm" lang="zh" aria-hidden="true">
              路
            </span>
          </div>
          <hr className="ink-divider title-divider" />
          <p className="title-tagline">Cross China city by city. Every city teaches you one character: hear it, trace it, remember it.</p>
          <button
            className="ink-btn ink-btn--seal title-begin"
            autoFocus
            onClick={() => {
              unlockAudio()
              playSfx(hasProgress ? 'travel' : 'begin')
              setStarted(true)
            }}
          >
            {hasProgress ? 'Continue the journey' : 'Begin the journey'}
          </button>
          <p className="title-foot ink-muted">
            {hasProgress ? `${learned} of ${content.levels.length} characters learned` : `${content.levels.length} characters · ${content.routes.length} guardians · sound on`}
          </p>
        </div>
      </main>
    )
  }

  if (!player || !progress) return <div className="loading">路</div>

  const props = { content, progress, player, navigate: setScreen, onProgress: setProgress }
  const screenKey = screen.name === 'level' ? `level:${screen.levelId}` : screen.name === 'boss' ? `boss:${screen.routeId}` : 'map'

  return (
    <>
      {screen.name === 'level' ? (
        <Suspense fallback={<div className="loading">路</div>}>
          <LevelScreen key={screen.levelId} {...props} levelId={screen.levelId} />
        </Suspense>
      ) : screen.name === 'boss' ? (
        <Suspense fallback={<div className="loading">路</div>}>
          <BossScreen key={screen.routeId} {...props} routeId={screen.routeId} />
        </Suspense>
      ) : (
        <MapScreen {...props} />
      )}
      <div key={screenKey} className="ink-wipe" aria-hidden="true" />
    </>
  )
}
