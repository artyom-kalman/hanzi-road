import { memo } from 'react'

// Layered misty peaks with one small pagoda. Depth comes from flat layers with
// decreasing contrast and flat gradient mist bands; there are no blur filters.

const TIERS = [0, 1, 2, 3]

function Pagoda() {
  return (
    <g transform="translate(774 374) scale(1.45)">
      <rect x="-17" y="-4" width="34" height="5" fill="#8d8a78" />
      {TIERS.map((i) => {
        const w = 32 - i * 6
        const y = -18 - i * 15
        const h = w / 2
        return (
          <g key={i}>
            <rect x={-h + 3} y={y + 2} width={w - 6} height={12} fill="#c8482a" />
            <path d={`M${-h + 6} ${y + 5}v9M${h - 6} ${y + 5}v9M0 ${y + 5}v9`} stroke="#7d2512" strokeWidth="1" />
            <path
              fill="#1d5a5c"
              d={`M${-h - 8} ${y - 2}Q${-h - 1} ${y + 1} ${-h + 3} ${y - 5}L${h - 3} ${y - 5}Q${h + 1} ${y + 1} ${h + 8} ${y - 2}L${h + 2} ${y + 3}L${-h - 2} ${y + 3}Z`}
            />
          </g>
        )
      })}
      <path d="M0 -68v-16" stroke="#1d5a5c" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="0" cy="-76" r="1.8" fill="#d9a93c" />
    </g>
  )
}

function TitleScenery() {
  return (
    <div className="title-scenery" aria-hidden="true">
      <svg viewBox="0 0 1200 520" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="scenery-mist" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#f6f1e2" stopOpacity="0" />
            <stop offset="0.5" stopColor="#f6f1e2" stopOpacity="0.7" />
            <stop offset="1" stopColor="#f6f1e2" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="scenery-fade" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#f6f1e2" stopOpacity="0" />
            <stop offset="1" stopColor="#f6f1e2" stopOpacity="0.75" />
          </linearGradient>
        </defs>
        <path
          fill="#bfd3d1"
          d="M0 520V300C60 290 90 220 130 215C165 212 180 270 230 290C300 300 330 180 380 170C420 165 440 250 500 280C580 300 640 240 700 235C760 232 790 290 850 295C920 298 960 200 1010 190C1050 185 1080 270 1130 285L1200 290V520Z"
        />
        <rect x="0" y="250" width="1200" height="110" fill="url(#scenery-mist)" />
        <path
          fill="#94bab6"
          d="M0 520V360C40 350 70 280 110 270C150 262 170 330 220 350C300 372 520 372 600 360C660 350 700 250 745 240C785 235 800 320 860 345C930 368 1100 340 1200 330V520Z"
        />
        <rect x="0" y="310" width="1200" height="100" fill="url(#scenery-mist)" />
        <path
          fill="#6a9f99"
          d="M0 520V330C30 320 60 215 120 190C170 172 215 185 240 240C262 290 268 380 330 405C420 430 560 430 640 425C700 420 720 380 760 372C800 366 830 410 900 420C1000 430 1120 400 1200 395V520Z"
        />
        <path fill="#588f89" d="M120 190C150 230 150 300 190 340C230 380 290 400 330 405C268 380 262 290 240 240C215 185 170 172 120 190Z" />
        <Pagoda />
        <rect x="0" y="385" width="1200" height="90" fill="url(#scenery-mist)" />
        <path
          fill="#2f7a76"
          d="M0 520V455C120 440 300 468 420 462C520 456 560 440 640 446C760 454 900 470 1000 462C1080 456 1150 448 1200 452V520Z"
        />
        <rect x="0" y="440" width="1200" height="60" fill="url(#scenery-fade)" />
        <path fill="#1c4f55" d="M0 520V488C100 474 200 492 320 498C500 506 800 510 1200 486V520Z" />
      </svg>
      <div className="mist-band mist-band--a" />
      <div className="mist-band mist-band--b" />
    </div>
  )
}

export default memo(TitleScenery)
