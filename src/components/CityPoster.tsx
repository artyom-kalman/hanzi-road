import '../styles/poster.css'
import './CityPoster.css'
import type { City, Level } from '../game/types'
import { CliffScene, SkyScene } from './PosterScenes'
import { formatCoords } from '../screens/title/coords'
import { Chrysanthemum, GoldCloud } from './Ornaments'

export type PosterSceneStyle = 'sky' | 'cliff'

export interface CityPosterProps {
  level: Level
  city: City
  /** Zero-based position of the level in the campaign. */
  index: number
  total: number
  /** Force a scene style. Default: mountain and western cities get the blue cliffs, the rest the blue sky. */
  scene?: PosterSceneStyle
  className?: string
}

const CLIFF_CITIES = new Set(['datong', 'chongqing', 'chengdu', 'kunming', 'dali', 'lhasa', 'xining', 'dunhuang', 'turpan', 'kashgar', 'jilin', 'heihe'])

const pad = (n: number) => String(n).padStart(3, '0')

export function CityPoster({ level, city, index, total, scene, className }: CityPosterProps) {
  const style: PosterSceneStyle = scene ?? (CLIFF_CITIES.has(city.id) ? 'cliff' : 'sky')
  return (
    <section
      className={`poster-root pc pc--${style}${className ? ` ${className}` : ''}`}
      aria-label={`${city.name}: ${level.hanzi}, ${level.pinyin}, ${level.meaning}`}
    >
      <div className="poster-pic pc-pic">
        {style === 'cliff' ? <CliffScene variant={index} /> : <SkyScene variant={index} />}
        <GoldCloud size={160} className="orn-pc-cloud" />
      </div>
      <div className="poster-glyph pc-glyph" aria-hidden="true">
        {level.hanzi}
      </div>

      <div className="pc-col">
        <span className="poster-vertical">{city.name.replace(/[^A-Za-z]/g, '')}</span>
      </div>
      <div className="poster-label pc-arch">
        <Chrysanthemum size={18} className="orn-pc-mark" />
        Archive {pad(index + 1)} / {pad(total)}
      </div>
      <div className="poster-label poster-label--light pc-piclab">{formatCoords(city)}</div>

      <div className="pc-info">
        <div className="pc-zh" lang="zh">
          {city.nameZh}
        </div>
        <span className="poster-rule" />
        <dl className="pc-meta">
          <dt className="poster-label">Sound</dt>
          <dd className="poster-label pc-pinyin">{level.pinyin}</dd>
          <dt className="poster-label">Means</dt>
          <dd className="poster-label">{level.meaning}</dd>
          <dt className="poster-label">Position</dt>
          <dd className="poster-label">{formatCoords(city)}</dd>
          <dt className="poster-label">City</dt>
          <dd className="poster-label">{city.pinyin}</dd>
        </dl>
      </div>

      <i className="poster-cross pc-x1" />
      <i className="poster-cross pc-x2" />
      <i className="poster-cross pc-x3" />
      <i className="poster-cross pc-x4" />
    </section>
  )
}

export default CityPoster
