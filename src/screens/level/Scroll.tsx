import type { CSSProperties, ReactNode } from 'react'

// The handscroll the player writes on. The writing square is passed as children and is
// never resized; rolls, brocade and the procession all live outside it.

const ROBES = ['#c8492b', '#3d8c82', '#24507a', '#e3c98f', '#8c1a14', '#2c5c4d', '#c8492b', '#24507a']

function Walker({ robe }: { robe: string }) {
  return (
    <svg viewBox="0 0 16 30" width="16" height="30" aria-hidden="true">
      <path d="M3 29l2.5-18h5L13 29z" fill={robe} />
      <path d="M5 13l-2.5 8 2 .8zM11 13l2.5 8-2 .8z" fill={robe} opacity="0.8" />
      <path d="M7 29l1-12 1.6 12z" fill="#f3ead8" opacity="0.75" />
      <circle cx="8" cy="7.6" r="3" fill="#f0d9bd" />
      <path d="M5 7.4q0-4 3-4t3 4q-3-1.6-6 0z" fill="#1c1814" />
      <rect x="7" y="0.6" width="2" height="3.2" rx="0.8" fill="#1c1814" />
    </svg>
  )
}

function Spiral({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 24 24" className="level-scroll-spiral" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="#f3ead8" stroke={color} strokeWidth="2" />
      <path d="M12 12a2 2 0 1 1 2 2.6a5 5 0 1 1 3.6-6.4a8 8 0 0 1-1 9" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function Roll({ side }: { side: 'left' | 'right' }) {
  const color = side === 'left' ? '#c8492b' : '#24507a'
  return (
    <span className={`level-scroll-roll is-${side}`}>
      <Spiral color={color} />
      <Spiral color={color} />
    </span>
  )
}

interface Props {
  done: number
  total: number
  complete: boolean
  children: ReactNode
  hanzi?: string
}

export default function Scroll({ done, total, complete, children, hanzi }: Props) {
  const steps = Math.max(1, total)
  const p = complete ? 1 : Math.min(1, done / steps)
  const followers = Math.min(7, steps - 1)
  return (
    <div className={`level-scroll${complete ? ' is-complete' : ''}`} style={{ '--lv-p': p } as CSSProperties}>
      <div className="level-scroll-window">
        <div className="level-scroll-sheet">
          <div className="level-scroll-brocade" />
          <div className="level-scroll-road" aria-hidden="true">
            <svg className="level-scroll-hills" viewBox="0 0 400 52" preserveAspectRatio="none">
              <path d="M0 46q30-34 56-12 22-30 50-6 30-22 54 4 34-30 64-2 26-22 54 2 30-26 60 0 24-16 62 10v10H0z" fill="#3d8c82" opacity="0.2" />
              <path d="M0 48q60-14 110-4 60-12 120-2 70-10 170 2v8H0z" fill="#24507a" opacity="0.16" />
              <path d="M0 50.500h400" stroke="#5b3a24" strokeWidth="1" opacity="0.45" />
            </svg>
            <svg className="level-scroll-gate" viewBox="0 0 40 44" aria-hidden="true">
              <path d="M8 44V20M32 44V20" stroke="#c8492b" strokeWidth="3.4" />
              <path d="M2 21q8-2 10-9h16q2 7 10 9z" fill="#24507a" />
              <path d="M6 12q6-1 8-6h12q2 5 8 6z" fill="#3d8c82" />
              <rect x="11" y="24" width="18" height="4" fill="#e3c98f" />
              <circle className="level-scroll-lamp" cx="20" cy="33" r="3.4" fill="#c8492b" />
            </svg>
            <div className="ink-tally">
              {Array.from({ length: steps }, (_, i) => (
                <i key={i} className={i < done || complete ? 'is-on' : undefined} />
              ))}
            </div>
            <div className="level-scroll-walkers">
              <span className="level-scroll-walker is-lead">
                <Walker robe={ROBES[0]} />
              </span>
              {Array.from({ length: followers }, (_, i) => (
                <span
                  key={i}
                  className={`level-scroll-walker${done > i || complete ? ' is-here' : ''}`}
                  style={{ left: -(i + 1) * 19 }}
                >
                  <Walker robe={ROBES[(i + 1) % ROBES.length]} />
                </span>
              ))}
            </div>
          </div>

          <div className="level-scroll-field">
            <svg className="level-scroll-side is-left" viewBox="0 0 120 320" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
              <path d="M0 320V190q14-60 40-64 24 2 34 60 12-40 30-36 12 6 16 40v130z" fill="#3d8c82" opacity="0.2" />
              <path d="M0 320v-70q30-22 60-8 30-18 60 4v74z" fill="#24507a" opacity="0.2" />
              <path d="M28 214q6-16 0-30" stroke="#2c5c4d" strokeWidth="2" fill="none" opacity="0.5" />
              <ellipse cx="26" cy="182" rx="16" ry="4" fill="#2c5c4d" opacity="0.45" />
              <ellipse cx="34" cy="190" rx="10" ry="3" fill="#2c5c4d" opacity="0.45" />
              <path d="M70 70q8-8 14 0 6-8 14 0M40 96q5-5 9 0 5-5 9 0" stroke="#5b3a24" strokeWidth="1.4" fill="none" opacity="0.4" />
            </svg>
            <div className="ink-frame">
              <span className="ink-frame-label" aria-hidden="true">
                Writing sheet{hanzi ? ` \u00b7 ${hanzi}` : ''}
              </span>
              <span className="ink-frame-col" lang="zh" aria-hidden="true">
                {'\u4e00\u57ce\u4e00\u5b57'}
                <b>{hanzi}</b>
                {'\u6f22\u5b57\u4e4b\u8def'}
              </span>
              <span className="ink-cross is-tl" aria-hidden="true" />
              <span className="ink-cross is-tr" aria-hidden="true" />
              <span className="ink-cross is-bl" aria-hidden="true" />
              <span className="ink-cross is-br" aria-hidden="true" />
              {children}
            </div>
            <svg className="level-scroll-side is-right" viewBox="0 0 120 320" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
              <circle cx="78" cy="60" r="16" fill="#c8492b" opacity="0.28" />
              <path d="M0 320V230q20-50 44-46 20 4 28 44 16-70 48-60v152z" fill="#24507a" opacity="0.18" />
              <path d="M0 320v-50q40-20 70-6 26-14 50-2v58z" fill="#3d8c82" opacity="0.24" />
              <g opacity="0.55">
                <rect x="64" y="212" width="20" height="8" fill="#c8492b" />
                <path d="M56 212q8-1 10-7h16q2 6 10 7z" fill="#24507a" />
                <rect x="67" y="196" width="14" height="8" fill="#c8492b" />
                <path d="M60 197q7-1 9-6h10q2 5 9 6z" fill="#24507a" />
              </g>
            </svg>
          </div>

          <div className="level-scroll-foot" aria-hidden="true" />
          <div className="level-scroll-brocade" />
        </div>
      </div>
      <Roll side="left" />
      <div className="level-scroll-rail">
        <Roll side="right" />
      </div>
    </div>
  )
}
