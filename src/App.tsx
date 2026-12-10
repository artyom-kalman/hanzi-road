import { lazy, Suspense, useEffect, useState } from 'react'
import { content } from './game/content'
import type { Player, Progress, Screen } from './game/types'
import { api } from './lib/api'
import { playSfx, unlockAudio } from './lib/audio'
import TitleScreen from './screens/TitleScreen'
import MapScreen from './screens/MapScreen'
import { Briefing, briefingSeen, markBriefingSeen } from './screens/Briefing'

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

// Preview only: ?screen=briefing renders the first-time briefing directly.
function previewBriefing(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('screen') === 'briefing'
  } catch {
    return false
  }
}
const initialBriefing = previewBriefing()

export default function App() {
  const [screen, setScreen] = useState<Screen>(initialScreen ?? { name: 'map' })
  const [started, setStarted] = useState(initialScreen !== null || initialBriefing)
  const [briefing, setBriefing] = useState(initialBriefing)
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
      <TitleScreen
        hasProgress={hasProgress}
        learned={learned}
        total={content.levels.length}
        onBegin={() => {
          unlockAudio()
          playSfx(hasProgress ? 'travel' : 'begin')
          setStarted(true)
          if (!hasProgress && !briefingSeen()) setBriefing(true)
        }}
      />
    )
  }

  // First-time briefing: shown once, between the title and the map, to players with no progress.
  const loadedProgress = !!progress && (Object.keys(progress.levels).length > 0 || Object.keys(progress.bosses).length > 0)
  if (briefing && (initialBriefing || !loadedProgress)) {
    return (
      <Briefing
        onMarch={() => {
          markBriefingSeen()
          setBriefing(false)
        }}
      />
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
