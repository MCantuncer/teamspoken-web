import type { Occasion } from './calendar'

/**
 * A special day's mark, high on the stage: one exact piece over the day's words. Every piece is
 * built from geometry, never drawn by hand: the crescent and star to the flag law's own
 * measures, the paper pinwheel children carry on 23 April, the new moon that starts a feast, the clock stopped at 09:05, the year itself.
 * The words are set in a serif, the way a plaque or a printed programme names a day.
 */
export function DayMark({ occasion }: { occasion: Occasion }) {
  const mark = markOf(occasion)
  return (
    <div aria-hidden className={`ts-day ts-day-${mark.kind}`}>
      {mark.kind === 'emblem' && <Emblem />}
      {mark.kind === 'pinwheel' && <Pinwheel />}
      {mark.kind === 'moon' && <Moon />}
      {mark.kind === 'clock' && <Clock />}
      {mark.kind === 'year' && <div className="ts-day-year">{mark.title}</div>}
      <div className="ts-day-eyebrow">{mark.eyebrow}</div>
      {mark.kind !== 'year' && <div className="ts-day-title">{mark.title}</div>}
    </div>
  )
}

type Mark = { kind: 'emblem' | 'pinwheel' | 'moon' | 'clock' | 'year'; eyebrow: string; title: string }

const id = (occasion: Occasion) => occasion.key.replace(/-\d{4}$/, '')
const yearOf = (occasion: Occasion) => Number(occasion.from.slice(0, 4))

export function markOf(occasion: Occasion): Mark {
  const year = yearOf(occasion)
  switch (id(occasion)) {
    case 'new-year':
      return { kind: 'year', eyebrow: 'Happy New Year', title: occasion.to.slice(0, 4) }
    case 'sovereignty':
      return { kind: 'pinwheel', eyebrow: '23 April 1920', title: 'National Sovereignty and Children’s Day' }
    case 'youth':
      return {
        kind: 'emblem',
        eyebrow: '19 May 1919',
        title: 'Commemoration of Atatürk, Youth and Sports Day',
      }
    case 'victory':
      return { kind: 'emblem', eyebrow: '30 August 1922', title: `Victory Day, ${year - 1922} years on` }
    case 'republic':
      return { kind: 'emblem', eyebrow: '29 October 1923', title: `${year - 1923} years of the Republic` }
    case 'remembrance':
      return {
        kind: 'clock',
        eyebrow: '10 November 1938 · 09:05',
        title: 'In memory of Mustafa Kemal Atatürk',
      }
    default:
      return { kind: 'moon', eyebrow: occasion.name, title: 'Eid Mubarak' }
  }
}

/**
 * The crescent and star to the measures of the flag law (G = 120): the outer circle r 30, the
 * inner r 24 set 7.5 towards the fly, the star's circle r 15 a third of G from the outer centre.
 */
function Emblem() {
  const star = Array.from({ length: 10 }, (_, i) => {
    const angle = Math.PI + (i * Math.PI) / 5
    const r = i % 2 === 0 ? 15 : 15 * 0.382
    return `${(70 + r * Math.cos(angle)).toFixed(2)},${(32 + r * Math.sin(angle)).toFixed(2)}`
  }).join(' ')
  return (
    <svg aria-hidden="true" viewBox="-1 1 88 62" className="ts-mark-emblem">
      <defs>
        <linearGradient id="ts-emblem-fill" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#FFE3E6" />
          <stop offset="0.55" stopColor="#F25563" />
          <stop offset="1" stopColor="#B81E2C" />
        </linearGradient>
        <mask id="ts-emblem-cut">
          <rect x="-1" y="1" width="88" height="62" fill="white" />
          <circle cx="37.5" cy="32" r="24" fill="black" />
        </mask>
      </defs>
      <g fill="url(#ts-emblem-fill)">
        <circle cx="30" cy="32" r="30" mask="url(#ts-emblem-cut)" />
        <polygon points={star} />
      </g>
    </svg>
  )
}

/**
 * The paper pinwheel children carry on 23 April: four blades, each a flat red half and the
 * folded half curling to the pin, turning slowly.
 */
function Pinwheel() {
  return (
    <svg aria-hidden="true" viewBox="0 0 100 100" className="ts-mark-pinwheel">
      <defs>
        <linearGradient id="ts-pinwheel-face" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FF7380" />
          <stop offset="1" stopColor="#C4232F" />
        </linearGradient>
        <linearGradient id="ts-pinwheel-fold" x1="0" y1="0" x2="1" y2="0.6">
          <stop offset="0" stopColor="#FFF4F5" />
          <stop offset="1" stopColor="#E9C9CD" />
        </linearGradient>
      </defs>
      <g className="ts-pinwheel-turn">
        {[0, 90, 180, 270].map((deg) => (
          <g key={deg} transform={`rotate(${deg} 50 50)`}>
            <path d="M50 50L8 8H50Z" fill="url(#ts-pinwheel-face)" />
            <path d="M50 8C72 8 80 28 50 50Z" fill="url(#ts-pinwheel-fold)" />
          </g>
        ))}
        <circle cx="50" cy="50" r="2.6" fill="#fff" />
      </g>
    </svg>
  )
}

/** The new moon that opens a feast: a thin lit edge, the rest of the disc in earthshine. */
function Moon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 120 120" className="ts-mark-moon">
      <defs>
        <radialGradient id="ts-moon-lit" cx="0.3" cy="0.62" r="0.75">
          <stop offset="0" stopColor="#FFF6E4" />
          <stop offset="0.7" stopColor="#F6D69A" />
          <stop offset="1" stopColor="#D9A54E" />
        </radialGradient>
        <mask id="ts-moon-cut">
          <rect width="120" height="120" fill="white" />
          <circle cx="68.5" cy="53" r="38" fill="black" />
        </mask>
      </defs>
      <g transform="rotate(-18 60 60)">
        <circle cx="60" cy="60" r="40" fill="rgb(255 232 196 / 0.025)" />
        <circle cx="60" cy="60" r="40" fill="url(#ts-moon-lit)" mask="url(#ts-moon-cut)" />
      </g>
    </svg>
  )
}

/** The palace clocks, stopped at 09:05: a hairline dial, hour marks and two hands. */
function Clock() {
  const at = (deg: number, r: number) => {
    const a = ((deg - 90) * Math.PI) / 180
    return [50 + r * Math.cos(a), 50 + r * Math.sin(a)] as const
  }
  const ticks = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
    const major = deg % 90 === 0
    const [x1, y1] = at(deg, major ? 36 : 38.5)
    const [x2, y2] = at(deg, 42)
    return <line key={deg} x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={major ? 1.4 : 0.8} />
  })
  const [hx, hy] = at(9 * 30 + 2.5, 22)
  const [mx, my] = at(5 * 6, 33)
  return (
    <svg aria-hidden="true" viewBox="0 0 100 100" className="ts-mark-clock">
      <g stroke="currentColor" strokeLinecap="round" fill="none">
        <circle cx="50" cy="50" r="46" strokeWidth="0.6" opacity="0.5" />
        {ticks}
        <line x1="50" y1="50" x2={hx} y2={hy} strokeWidth="2.2" />
        <line x1="50" y1="50" x2={mx} y2={my} strokeWidth="1.2" />
      </g>
      <circle cx="50" cy="50" r="2" fill="currentColor" />
    </svg>
  )
}
