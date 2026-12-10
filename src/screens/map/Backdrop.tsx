import { memo } from 'react'
import { CHINA_RINGS } from './chinaOutline'
import { MAP_H, MAP_W, project, ringPath, smoothPath } from './geo'

const YANGTZE: [number, number][] = [
  [91, 33.5], [95, 33.2], [97.5, 32], [99, 28.5], [100.2, 26.9], [102, 26.2], [103.5, 27], [104.6, 28.8],
  [106.5, 29.6], [108.5, 30.8], [111.3, 30.7], [112.9, 29.6], [114.3, 30.6], [116.1, 29.7], [117.6, 30.9],
  [118.8, 32], [120.5, 32], [121.8, 31.4],
]
const YELLOW: [number, number][] = [
  [96, 35], [99, 35.5], [101.7, 36], [103.8, 36.1], [105.2, 37.5], [106.3, 39.3], [107, 40.7], [109.8, 40.6],
  [111.2, 39.5], [110.6, 37], [110.3, 34.8], [112.5, 34.8], [114.6, 35], [116.9, 36.6], [118.9, 37.7],
]

// [lon, lat, size]
const MOUNTAINS: [number, number, number][] = [
  [82, 32, 1.2], [85.5, 30.5, 1.4], [88.5, 29.5, 1.5], [92, 30.5, 1.2], [86, 34.5, 1],
  [80, 42.5, 1], [84, 43.2, 1.1], [88, 43.4, 0.9], [99.5, 30, 1], [101.5, 32.5, 0.9],
  [110.5, 26, 0.7], [118, 28, 0.7], [108.5, 33.8, 0.8], [113, 40.5, 0.7], [97, 37.5, 0.9],
]

const CLOUDS: [number, number, number][] = [[78, 37, 1], [125, 47, 1.1], [104, 47.5, 0.9], [122, 22, 0.8], [96, 23.5, 0.8]]

function Mountain({ lon, lat, s }: { lon: number; lat: number; s: number }) {
  const { x, y } = project(lon, lat)
  const w = 26 * s
  const h = 20 * s
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`} className="map-mountain">
      <path d={`M${-w} 0 Q${-w * 0.45} ${-h * 0.6} 0 ${-h} Q${w * 0.2} ${-h * 0.5} ${w * 0.45} ${-h * 0.55} Q${w * 0.7} ${-h * 0.3} ${w} 0`} />
      <path className="map-mountain-shade" d={`M0 ${-h} Q${-w * 0.1} ${-h * 0.5} ${-w * 0.35} 0`} />
    </g>
  )
}

function Cloud({ lon, lat, s }: { lon: number; lat: number; s: number }) {
  const { x, y } = project(lon, lat)
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s})`} className="map-cloud">
      <path d="M-40 0 Q-36 -14 -22 -10 Q-18 -24 -2 -20 Q8 -30 20 -18 Q36 -20 36 -6 Q46 -2 40 4 Z" />
      <path className="map-cloud-curl" d="M-22 -10 Q-14 -4 -6 -10 M8 -18 Q12 -10 20 -14" />
    </g>
  )
}

// A long, wingless dragon swimming in the South China Sea. Static ink drawing.
function SeaDragon() {
  const { x, y } = project(118.5, 19.6)
  const body = 'M-120 18C-98 -14 -70 -12 -52 10S-10 36 8 8S46 -22 66 -2S92 22 108 6'
  return (
    <g className="map-dragon" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
      <path className="map-dragon-wave" d="M-150 34q12 -9 24 0t24 0M-30 44q12 -9 24 0t24 0M70 36q12 -9 24 0t24 0M-90 -22q10 -8 20 0t20 0" />
      <path className="map-dragon-fin" d="M-86 -6l-4 -13 11 8ZM-58 4l5 -14 7 13ZM-12 24l-2 14 11 -9ZM16 0l2 -15 9 11ZM48 -16l6 -12 6 13ZM78 6l8 -11 3 14Z" />
      <path className="map-dragon-tail" d="M-120 18l-16 -12 3 14 -13 6 15 3 -2 12Z" />
      <path className="map-dragon-body" d={body} />
      <path className="map-dragon-belly" d={body} />
      <path className="map-dragon-leg" d="M-40 22l-6 14m0 0l-6 3m6 -3l1 7m5 -7l5 5M34 -12l-2 -14m0 0l-6 -3m6 3l5 -5" />
      <g transform="translate(108 6) rotate(-18)">
        <path className="map-dragon-head" d="M-8 -10C4 -14 20 -10 30 -2L24 2 30 6C20 12 2 12 -8 8Z" />
        <path className="map-dragon-horn" d="M-2 -11l-10 -14M4 -12l-4 -15M-6 9l-12 8" />
        <path className="map-dragon-whisker" d="M28 -1c10 -8 14 -2 22 -10M28 5c10 6 12 14 22 12" />
        <circle className="map-dragon-eye" cx="14" cy="-4" r="2.4" />
      </g>
    </g>
  )
}

function Backdrop() {
  return (
    <g className="map-backdrop" aria-hidden="true">
      <rect className="map-sea" x={0} y={0} width={MAP_W} height={MAP_H} filter="url(#map-paper)" />
      {CLOUDS.map(([lon, lat, s]) => (
        <Cloud key={`${lon}-${lat}`} lon={lon} lat={lat} s={s} />
      ))}
      <g className="map-coast">
        {CHINA_RINGS.map((ring, i) => (
          <path key={`coast-a-${i}`} className="map-coast-far" d={ringPath(ring)} />
        ))}
        {CHINA_RINGS.map((ring, i) => (
          <path key={`coast-b-${i}`} className="map-coast-near" d={ringPath(ring)} />
        ))}
      </g>
      <SeaDragon />
      <g filter="url(#map-rough)">
        {CHINA_RINGS.map((ring, i) => (
          <path key={`wash-${i}`} className="map-land-wash" d={ringPath(ring)} />
        ))}
        {CHINA_RINGS.map((ring, i) => (
          <path key={`edge-${i}`} className="map-land-edge" d={ringPath(ring)} />
        ))}
      </g>
      <g filter="url(#map-rough)">
        <path className="map-river" d={smoothPath(YANGTZE)} />
        <path className="map-river" d={smoothPath(YELLOW)} />
      </g>
      {MOUNTAINS.map(([lon, lat, s]) => (
        <Mountain key={`${lon}-${lat}`} lon={lon} lat={lat} s={s} />
      ))}
    </g>
  )
}

export const BackdropOrnaments = memo(function BackdropOrnaments() {
  const compass = project(129, 25)
  const seal = project(131.5, 50.5)
  return (
    <g className="map-backdrop-ornaments" aria-hidden="true">
      <g className="map-compass" transform={`translate(${compass.x.toFixed(1)} ${compass.y.toFixed(1)})`}>
        <circle r={26} />
        <path d="M0 -30 L5 0 L0 30 L-5 0 Z" />
        <path className="map-compass-north" d="M0 -30 L5 0 L-5 0 Z" />
        <text y={-35} textAnchor="middle">北</text>
        <text y={47} textAnchor="middle">南</text>
        <text x={38} y={5} textAnchor="middle">东</text>
        <text x={-38} y={5} textAnchor="middle">西</text>
      </g>
      <g className="map-seal" transform={`translate(${seal.x.toFixed(1)} ${seal.y.toFixed(1)}) rotate(-4)`}>
        <rect x={-24} y={-24} width={48} height={48} rx={4} />
        <text x={-11} y={-3} textAnchor="middle">汉</text>
        <text x={11} y={-3} textAnchor="middle">字</text>
        <text x={-11} y={18} textAnchor="middle">之</text>
        <text x={11} y={18} textAnchor="middle">路</text>
      </g>
    </g>
  )
})

export default memo(Backdrop)
