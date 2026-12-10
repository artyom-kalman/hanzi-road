import '../styles/poster.css'
import './title/title.css'
import { content } from '../game/content'
import { CliffScene, SkyScene } from '../components/PosterScenes'
import { Warrior } from '../components/Warrior'
import { formatCoords } from './title/coords'

export interface TitleScreenProps {
  hasProgress: boolean
  learned: number
  total: number
  onBegin(): void
}

export function TitleScreen({ hasProgress, learned, total, onBegin }: TitleScreenProps) {
  const guardians = content.routes.length
  const firstLevel = content.levels.find((l) => l.id === content.routes.find((r) => r.id === content.startRouteId)?.levelIds[0])
  const firstCity = content.cities.find((c) => c.id === firstLevel?.cityId) ?? content.cities[0]

  return (
    <main className="poster-root pt">
      <div className="poster-pic pt-sky">
        <SkyScene variant={1} />
      </div>
      <div className="poster-pic pt-blue">
        <CliffScene />
      </div>

      <div className="poster-glyph pt-g pt-g1" aria-hidden="true">
        汉字
      </div>
      <div className="poster-glyph pt-g pt-g2" aria-hidden="true">
        之路
      </div>

      <div className="pt-warrior">
        <Warrior size="100%" pose="stand" title="The warrior" />
      </div>

      <div className="poster-vertical pt-col" aria-hidden="true">
        Hanzi Road
      </div>
      <span className="poster-rule poster-rule--v pt-rv" />

      <div className="pt-lab pt-l1">
        <span className="poster-label">Archive 001</span>
        <span className="poster-label pt-hide">Vol.01 · A warrior&rsquo;s campaign</span>
      </div>
      <div className="pt-lab pt-l2">
        <span className="poster-label">
          {total} characters · {guardians} guardians
        </span>
        <span className="poster-label">
          {formatCoords(firstCity)} · {firstCity.name}
        </span>
        <span className="poster-rule poster-rule--short" />
      </div>
      <div className="pt-lab pt-l3">
        <span className="poster-label poster-label--zh">一字一城，一战一关。</span>
      </div>

      <div className="pt-copy">
        <h1>Hanzi Road</h1>
        <p>
          You are a warrior of the old empire. {total} characters and {guardians} guardians hold the road. Take them, city by
          city.
        </p>
        <button type="button" className="poster-btn pt-btn" onClick={onBegin}>
          <span>
            {hasProgress ? 'Return to the campaign' : 'Begin the campaign'}
            {hasProgress && (
              <span className="pt-count">
                {' '}
                · {learned}/{total}
              </span>
            )}
          </span>
          <span className="poster-btn__arrow" aria-hidden="true">
            →
          </span>
        </button>
      </div>

      <i className="poster-cross pt-x1" />
      <i className="poster-cross pt-x2" />
      <i className="poster-cross pt-x3" />
      <i className="poster-cross pt-x4" />
      <i className="poster-cross pt-x5" />
      <i className="poster-cross pt-x6" />
    </main>
  )
}

export default TitleScreen
