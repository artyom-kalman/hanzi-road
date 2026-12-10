// Development-only preview of the poster style. Loaded by /poster-preview.html.
// ?view=title[&progress=1] | city&i=0[&scene=sky|cliff] | warrior
import { createRoot } from 'react-dom/client'
import { content } from './game/content'
import { CityPoster, type PosterSceneStyle } from './components/CityPoster'
import { Warrior } from './components/Warrior'
import { TitleScreen } from './screens/TitleScreen'
import './styles/poster.css'

const q = new URLSearchParams(location.search)
const view = q.get('view') ?? 'title'
const total = content.levels.length

function View() {
  if (view === 'city') {
    const i = Number(q.get('i') ?? 0) % total
    const level = content.levels[i]
    const city = content.cities.find((c) => c.id === level.cityId)!
    const scene = (q.get('scene') as PosterSceneStyle | null) ?? undefined
    return (
      <div style={{ height: '100vh' }}>
        <CityPoster level={level} city={city} index={i} total={total} scene={scene} />
      </div>
    )
  }
  if (view === 'warrior') {
    return (
      <div className="poster-root" style={{ minHeight: '100vh', boxSizing: 'border-box', padding: 32, display: 'flex', gap: 28, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <Warrior size={40} />
        <Warrior size={40} pose="walk" />
        <Warrior size={40} pose="strike" />
        <span style={{ background: 'var(--p-blue-900)', padding: 8, display: 'flex', gap: 16 }}>
          <Warrior size={40} />
          <Warrior size={64} pose="strike" />
        </span>
        <Warrior size={120} pose="walk" />
        <Warrior size={300} />
        <Warrior size={300} pose="walk" />
        <Warrior size={300} pose="strike" />
      </div>
    )
  }
  return (
    <TitleScreen hasProgress={q.has('progress')} learned={5} total={total} onBegin={() => alert('begin')} />
  )
}

document.body.style.margin = '0'
createRoot(document.getElementById('root')!).render(<View />)
