import { useEffect, useState } from 'react'
import { content } from './game/content'
import type { Player, Progress, Screen } from './game/types'
import { api } from './lib/api'
import BossScreen from './screens/BossScreen'
import LevelScreen from './screens/LevelScreen'
import MapScreen from './screens/MapScreen'

export default function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'map' })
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

  if (!player || !progress) return <div className="loading">路</div>

  const props = { content, progress, player, navigate: setScreen, onProgress: setProgress }

  if (screen.name === 'level') return <LevelScreen key={screen.levelId} {...props} levelId={screen.levelId} />
  if (screen.name === 'boss') return <BossScreen key={screen.routeId} {...props} routeId={screen.routeId} />
  return <MapScreen {...props} />
}
