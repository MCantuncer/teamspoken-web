import type { MotifId } from './themes'

/**
 * A theme's motif: fine lines at the top of the canvas, behind everything and fading out before
 * the room's people, so it is felt more than seen. Midnight's stars twinkle slowly (still under
 * reduced motion).
 */
export function ThemeMotif({ motif }: { motif: MotifId | null }) {
  if (!motif) return null
  return (
    <div aria-hidden className={`ts-motif ts-motif-${motif}`}>
      {motif === 'stars' && <Stars />}
      {motif === 'crescent' && <Crescent />}
      {motif === 'lattice' && <Lattice />}
    </div>
  )
}

/** A four-pointed star: two thin diamonds crossed. */
const sparkle = (x: number, y: number, r: number) =>
  `M${x} ${y - r}L${x + r * 0.16} ${y - r * 0.16}L${x + r} ${y}L${x + r * 0.16} ${y + r * 0.16}L${x} ${y + r}L${x - r * 0.16} ${y + r * 0.16}L${x - r} ${y}L${x - r * 0.16} ${y - r * 0.16}Z`

/** Spots in a 1200 × 280 field, more of them and larger near the top. [x, y, radius, delay s] */
const STARS: [number, number, number, number][] = [
  [86, 46, 3, 0],
  [214, 112, 2, 2.4],
  [302, 30, 5, 4.1],
  [388, 164, 2, 1.3],
  [470, 70, 3, 5.2],
  [548, 22, 2, 3.3],
  [612, 128, 6, 0.8],
  [690, 54, 2, 4.6],
  [772, 96, 3, 2],
  [846, 26, 4, 5.8],
  [918, 150, 2, 3.7],
  [990, 62, 5, 1.6],
  [1068, 118, 2, 4.9],
  [1132, 38, 3, 0.4],
  [146, 196, 2, 3],
  [1010, 214, 2, 2.2],
  [520, 214, 2, 5.5],
]

function Stars() {
  return (
    <svg aria-hidden="true" viewBox="0 0 1200 280" preserveAspectRatio="xMidYMin slice" className="size-full">
      {STARS.map(([x, y, r, delay]) =>
        r >= 4 ? (
          <path
            key={`${x}-${y}`}
            d={sparkle(x, y, r * 1.6)}
            className="ts-star"
            style={{ animationDelay: `${delay}s` }}
          />
        ) : (
          <circle
            key={`${x}-${y}`}
            cx={x}
            cy={y}
            r={r * 0.5}
            className="ts-star"
            style={{ animationDelay: `${delay}s` }}
          />
        ),
      )}
    </svg>
  )
}

/** The crescent and star in one hairline, small, high in the middle of the canvas. */
function Crescent() {
  // The flag's own construction (G = 120): the outer circle r 30, the inner r 24 set 7.5 towards
  // the fly, the star's circle r 15 a third of G from the outer circle's centre, one point to the crescent.
  const star = Array.from({ length: 10 }, (_, i) => {
    const angle = Math.PI + (i * Math.PI) / 5
    const r = i % 2 === 0 ? 15 : 15 * 0.382
    return `${(70 + r * Math.cos(angle)).toFixed(2)},${(32 + r * Math.sin(angle)).toFixed(2)}`
  }).join(' ')
  return (
    <svg aria-hidden="true" viewBox="-1 1 88 62" className="ts-emblem">
      <defs>
        <mask id="ts-outside-inner">
          <rect x="-1" y="1" width="88" height="62" fill="white" />
          <circle cx="37.5" cy="32" r="24" fill="black" />
        </mask>
        <clipPath id="ts-inside-outer">
          <circle cx="30" cy="32" r="30" />
        </clipPath>
      </defs>
      <g fill="none" stroke="currentColor" strokeWidth="0.75" strokeLinejoin="round">
        <circle cx="30" cy="32" r="30" mask="url(#ts-outside-inner)" />
        <circle cx="37.5" cy="32" r="24" clipPath="url(#ts-inside-outer)" />
        <polygon points={star} />
      </g>
    </svg>
  )
}

/** An eight-pointed star lattice, the old tile pattern of Anatolian domes, in hairlines. */
function Lattice() {
  return (
    <svg aria-hidden="true" className="size-full">
      <defs>
        <pattern id="ts-lattice" x="50%" width="56" height="56" patternUnits="userSpaceOnUse">
          <g fill="none" stroke="currentColor" strokeWidth="0.6" strokeLinejoin="round">
            <polygon points="44.97,28.00 40.00,32.97 40.00,40.00 32.97,40.00 28.00,44.97 23.03,40.00 16.00,40.00 16.00,32.97 11.03,28.00 16.00,23.03 16.00,16.00 23.03,16.00 28.00,11.03 32.97,16.00 40.00,16.00 40.00,23.03" />
            <path d="M0 28H11M45 28H56M28 0V11M28 45V56" />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#ts-lattice)" />
    </svg>
  )
}
