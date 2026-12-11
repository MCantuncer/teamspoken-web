import { type CSSProperties, useId } from 'react'
import type { TouchId } from './themes'

/**
 * A theme's one signature piece, drawn on the stage's canvas behind everything: a single rose
 * laid on the ground for November 10, two brass lanterns hanging from above for the feasts, the flag
 * on its pole for the national days, a firework opening high up for New Year. Each keeps to its
 * corner of the stage, clear of the room's people and the call's controls.
 */
export function ThemeTouch({ touch, phone = false }: { touch: TouchId | null; phone?: boolean }) {
  const raw = useId()
  const id = `ts${raw.replace(/[^a-zA-Z0-9]/g, '')}`
  if (!touch) return null
  return (
    <div aria-hidden className={`ts-touch ts-touch-${touch} ${phone ? 'ts-touch-phone' : ''}`}>
      {touch === 'rose' && <Rose id={id} />}
      {touch === 'lantern' && (
        <>
          <Lantern id={`${id}a`} />
          {!phone && <Lantern id={`${id}b`} />}
        </>
      )}
      {touch === 'flag' && <Flag id={id} />}
      {touch === 'firework' && <Firework />}
    </div>
  )
}

/** A red rose lying on its side, its head to the left, a soft shadow under it. */
function Rose({ id }: { id: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 340 120" className="block w-full">
      <defs>
        <linearGradient id={`${id}-bud`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#4a0f19" />
          <stop offset="1" stopColor="#8e2635" />
        </linearGradient>
        <linearGradient id={`${id}-mid`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#5c1420" />
          <stop offset=".7" stopColor="#9c2d3d" />
          <stop offset="1" stopColor="#c0505f" />
        </linearGradient>
        <linearGradient id={`${id}-front`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#6a1825" />
          <stop offset=".75" stopColor="#a73445" />
          <stop offset="1" stopColor="#d06674" />
        </linearGradient>
        <linearGradient id={`${id}-leaf`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4c5c48" />
          <stop offset="1" stopColor="#2c362b" />
        </linearGradient>
        <filter id={`${id}-soft`} x="-20%" y="-300%" width="140%" height="700%">
          <feGaussianBlur stdDeviation="3.5" />
        </filter>
      </defs>
      <ellipse cx="175" cy="97" rx="150" ry="4.5" fill="#000" opacity=".6" filter={`url(#${id}-soft)`} />
      <path
        d="M100 78 C 150 84, 210 85, 322 88"
        fill="none"
        stroke="#56644f"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M100 77.2 C 150 83.2, 210 84.2, 322 87.2"
        fill="none"
        stroke="#a3b09c"
        strokeWidth=".5"
        opacity=".45"
      />
      <path
        d="M170 83.4 l6 -4.6 l-1 5.2Z M240 85.4 l5 4.4 l-5.4 .2Z M292 86.9 l5 -4 l-.6 4.3Z"
        fill="#56644f"
      />
      <path d="M150 82 C 160 64, 182 60, 198 63 C 188 73, 170 81, 150 82Z" fill={`url(#${id}-leaf)`} />
      <path d="M150 82 C 166 73, 182 67, 198 63" fill="none" stroke="#7e8d78" strokeWidth=".55" />
      <path d="M214 85.5 C 226 97, 246 100, 260 97 C 248 90, 232 86, 214 85.5Z" fill={`url(#${id}-leaf)`} />
      <path d="M214 85.5 C 230 90, 245 94, 260 97" fill="none" stroke="#7e8d78" strokeWidth=".55" />
      {/* the bloom, drawn upright then laid down, its face to the left */}
      <g transform="translate(104 76) rotate(-82) scale(.95)">
        {/* sepals, turned back along the stem */}
        <path
          d="M-4 2 C -12 8, -17 18, -16 30 C -12 20, -7 12, -1 5Z M4 2 C 12 8, 17 18, 16 30 C 12 20, 7 12, 1 5Z M-2 4 C -3 14, -1 22, 2 28 C 2 20, 3 12, 2 4Z"
          fill="#46553f"
        />
        <path d="M-7 4 C -6 -1, 6 -1, 7 4 C 6 9, -6 9, -7 4Z" fill="#4c5c48" />
        {/* the bud at the heart, its petals still wrapped */}
        <path
          d="M-16 -12 C -20 -36, -10 -58, 2 -63 C 14 -57, 20 -36, 16 -12 C 8 -6, -8 -6, -16 -12Z"
          fill={`url(#${id}-bud)`}
        />
        <path
          d="M-9 -52 C 0 -59, 10 -53, 12 -43"
          fill="none"
          stroke="#c45867"
          strokeWidth=".8"
          strokeLinecap="round"
        />
        <path
          d="M-15 -38 C -5 -47, 8 -45, 15 -32"
          fill="none"
          stroke="#b44a59"
          strokeWidth=".7"
          strokeLinecap="round"
          opacity=".85"
        />
        {/* petals behind the front one, their tips turned out */}
        <path
          d="M0 0 C -26 -4, -39 -26, -35 -48 C -34 -55, -29 -59, -23 -57 C -28 -42, -20 -20, -2 -10Z"
          fill={`url(#${id}-mid)`}
        />
        <path
          d="M0 0 C 26 -4, 39 -26, 35 -48 C 34 -55, 29 -59, 23 -57 C 28 -42, 20 -20, 2 -10Z"
          fill={`url(#${id}-mid)`}
        />
        <path
          d="M-35 -48 C -34 -55, -29 -59, -23 -57"
          fill="none"
          stroke="#e8949f"
          strokeWidth=".9"
          strokeLinecap="round"
        />
        <path
          d="M35 -48 C 34 -55, 29 -59, 23 -57"
          fill="none"
          stroke="#e8949f"
          strokeWidth=".9"
          strokeLinecap="round"
        />
        {/* the front petal: a cup with a notched lip, rolled back */}
        <path
          d="M-32 -42 C -33 -8, -14 3, 0 3 C 14 3, 33 -8, 32 -42 C 26 -35, 14 -33, 2 -38 C -10 -33, -24 -35, -32 -42Z"
          fill={`url(#${id}-front)`}
        />
        <path
          d="M-32 -42 C -24 -35, -10 -33, 2 -38 C 14 -33, 26 -35, 32 -42 C 26 -31, 14 -29, 2 -33 C -10 -29, -24 -31, -32 -42Z"
          fill="#d7707e"
        />
        <path
          d="M-32 -42 C -24 -35, -10 -33, 2 -38 C 14 -33, 26 -35, 32 -42"
          fill="none"
          stroke="#f4b3bb"
          strokeWidth=".8"
          strokeLinecap="round"
        />
        <path
          d="M-20 -18 C -10 -10, 10 -10, 20 -18"
          fill="none"
          stroke="#4a0f19"
          strokeWidth=".6"
          opacity=".5"
        />
      </g>
    </svg>
  )
}

/** A brass lantern on a fine chain, lit from inside: it sways and its light breathes. */
function Lantern({ id }: { id: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 120 260" className="ts-lantern block w-full">
      <defs>
        <radialGradient id={`${id}-halo`}>
          <stop offset="0" stopColor="#ffcf7a" stopOpacity=".32" />
          <stop offset=".45" stopColor="#f0a948" stopOpacity=".10" />
          <stop offset="1" stopColor="#f0a948" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-glass`} cx="50%" cy="55%" r="60%">
          <stop offset="0" stopColor="#ffe7b0" />
          <stop offset=".5" stopColor="#f6bb5c" />
          <stop offset="1" stopColor="#a7621d" />
        </radialGradient>
        <linearGradient id={`${id}-brass`} x1="0" x2="1">
          <stop offset="0" stopColor="#6e4b1c" />
          <stop offset=".45" stopColor="#e2bd72" />
          <stop offset="1" stopColor="#7a5322" />
        </linearGradient>
      </defs>
      <circle className="ts-lantern-halo" cx="60" cy="168" r="58" fill={`url(#${id}-halo)`} />
      {/* chain */}
      <path d="M60 0 V112" stroke="#b8945a" strokeWidth=".6" opacity=".7" />
      <circle cx="60" cy="116" r="3.2" fill="none" stroke={`url(#${id}-brass)`} strokeWidth="1.2" />
      {/* finial and dome */}
      <path d="M60 119 V124" stroke="#c9a35d" strokeWidth="1.4" />
      <circle cx="60" cy="126" r="2" fill={`url(#${id}-brass)`} />
      <path d="M42 142 C 42 132, 52 127, 60 127 C 68 127, 78 132, 78 142 Z" fill={`url(#${id}-brass)`} />
      <path d="M38 142 H82 L80 146 H40 Z" fill={`url(#${id}-brass)`} />
      {/* body: three glass panels in a brass frame, arched windows */}
      <path d="M41 146 H79 L76 192 H44 Z" fill={`url(#${id}-glass)`} />
      <g fill="none" stroke={`url(#${id}-brass)`} strokeWidth="1.4">
        <path d="M41 146 H79 L76 192 H44 Z" />
        <path d="M53.5 146 L52.5 192 M66.5 146 L67.5 192" />
      </g>
      {/* the windows' pointed arches, cut in the brass */}
      <g fill="none" stroke="#6b4517" strokeWidth=".8" opacity=".9">
        <path d="M45 186 V160 C 45 154, 49 151, 48.8 151 C 49 151, 52 154, 51.5 160 V186" />
        <path d="M56.5 186 V160 C 56.5 154, 60 150.5, 60 150.5 C 60 150.5, 63.5 154, 63.5 160 V186" />
        <path d="M68.5 186 V160 C 68.5 154, 71.2 151, 71.2 151 C 71.4 151, 75 154, 74.8 160 V186" />
      </g>
      {/* base and the drop */}
      <path d="M40 192 H80 L78 197 H42 Z" fill={`url(#${id}-brass)`} />
      <path d="M44 197 H76 C 72 206, 66 212, 60 216 C 54 212, 48 206, 44 197 Z" fill={`url(#${id}-brass)`} />
      <path d="M60 216 V224" stroke="#c9a35d" strokeWidth="1.2" />
      <circle cx="60" cy="226" r="2.2" fill={`url(#${id}-brass)`} />
    </svg>
  )
}

/** The flag's slices: each moves with the wave a moment after the one nearer the pole. */
const SLICES = 24

/**
 * The flag on its pole. The cloth is cut into thin upright slices that rise and fall a moment
 * apart, more towards the fly, with a shade that follows the wave: cloth in a light wind, moved
 * only by transforms and opacity.
 */
function Flag({ id }: { id: string }) {
  const star = Array.from({ length: 10 }, (_, i) => {
    const angle = Math.PI + (i * Math.PI) / 5
    const r = i % 2 === 0 ? 9 : 9 * 0.382
    return `${(54 + r * Math.cos(angle)).toFixed(2)},${(36 + r * Math.sin(angle)).toFixed(2)}`
  }).join(' ')
  // The flag's own construction (G = 72): crescent r 18 at G/2 from the hoist, the inner circle
  // r 14.4 set 4.5 towards the fly, the star (r 9) a third of G from the crescent's centre.
  const cloth = (
    <svg aria-hidden="true" viewBox="0 0 108 72" className="block h-full w-full">
      <defs>
        <mask id={`${id}-moon`}>
          <rect width="108" height="72" fill="#fff" />
          <circle cx="40.5" cy="36" r="14.4" fill="#000" />
        </mask>
      </defs>
      <rect width="108" height="72" fill="#d4202f" />
      <circle cx="36" cy="36" r="18" fill="#f6f1ee" mask={`url(#${id}-moon)`} />
      <polygon points={star} fill="#f6f1ee" />
    </svg>
  )
  return (
    <div className="ts-flag">
      <span className="ts-flag-pole" />
      <div className="ts-flag-cloth">
        {Array.from({ length: SLICES }, (_, i) => {
          const at = i / (SLICES - 1)
          return (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed slices that never move or change.
              key={i}
              className="ts-flag-slice"
              style={
                {
                  left: `${(i * 100) / SLICES}%`,
                  '--i': i,
                  '--lift': `${(0.6 + at * 2.6).toFixed(2)}px`,
                } as CSSProperties
              }
            >
              <div className="ts-flag-inner">{cloth}</div>
              <span className="ts-flag-shade" />
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Rays of a burst: [angle, length], a little uneven, as a real one is. */
const RAYS = Array.from({ length: 22 }, (_, i) => {
  const angle = (i / 22) * Math.PI * 2 + (i % 3) * 0.04
  const length = 50 + ((i * 7) % 5) * 4
  return [angle, length] as const
})

/**
 * A firework high on the canvas: hairline rays open from a point and their sparks drift and go
 * out, then a smaller one, then a long rest. Pale silver and champagne, like the theme.
 */
function Firework() {
  const burst = (cx: number, cy: number, scale: number, color: string, className: string) => (
    <g className={className} style={{ transformOrigin: `${cx}px ${cy}px` }}>
      {RAYS.map(([angle, length]) => {
        const x = Math.cos(angle) * length * scale
        const y = Math.sin(angle) * length * scale
        return (
          <g key={angle}>
            <line
              x1={cx + x * 0.35}
              y1={cy + y * 0.35}
              x2={cx + x}
              y2={cy + y}
              stroke={color}
              strokeWidth="0.9"
              strokeLinecap="round"
            />
            <circle cx={cx + x * 1.08} cy={cy + y * 1.08} r="1.4" fill={color} />
          </g>
        )
      })}
    </g>
  )
  return (
    <svg aria-hidden="true" viewBox="0 0 260 200" className="block w-full overflow-visible">
      {burst(150, 84, 1, '#f1e3bb', 'ts-burst ts-burst-1')}
      {burst(66, 128, 0.6, '#cfd8ff', 'ts-burst ts-burst-2')}
    </svg>
  )
}
