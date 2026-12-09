/**
 * Leo's screen, drawn rather than photographed: a quiet dusk over layered ridges, the kind of
 * frame a slow exploration game sits on between moves. Muted on purpose, so the ambient wash it
 * casts stays a tint, never a colour.
 */

const W = 1920
const H = 1080

/** A ridge line from a few summed sines: deterministic, so every render is the same frame. */
function ridge(base: number, amp: number, seed: number, step = 24): string {
  const points: string[] = [`M0 ${H}`]
  for (let x = 0; x <= W; x += step) {
    const t = x / W
    const y =
      base -
      amp *
        (0.55 * Math.sin(t * 5.1 + seed) +
          0.3 * Math.sin(t * 11.3 + seed * 2.1) +
          0.15 * Math.sin(t * 23.7 + seed * 3.7))
    points.push(`L${x} ${y.toFixed(1)}`)
  }
  points.push(`L${W} ${H}Z`)
  return points.join(' ')
}

const layers = [
  { d: ridge(640, 70, 0.4), fill: '#5b5a5f' },
  { d: ridge(700, 85, 1.9), fill: '#46474e' },
  { d: ridge(770, 95, 3.2), fill: '#34363d' },
  { d: ridge(860, 90, 4.6), fill: '#25272d' },
  { d: ridge(960, 70, 6.1), fill: '#18191d' },
]

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#1c2029"/>
<stop offset="0.55" stop-color="#4a4650"/>
<stop offset="0.82" stop-color="#8f7563"/>
</linearGradient>
<radialGradient id="sun" cx="0.5" cy="0.5" r="0.5">
<stop offset="0" stop-color="#e9cfae" stop-opacity="0.9"/>
<stop offset="0.35" stop-color="#d9b28c" stop-opacity="0.35"/>
<stop offset="1" stop-color="#d9b28c" stop-opacity="0"/>
</radialGradient>
</defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
<circle cx="1260" cy="600" r="260" fill="url(#sun)"/>
<circle cx="1260" cy="600" r="46" fill="#ecd6b8" fill-opacity="0.85"/>
${layers
  .slice(0, 2)
  .map((l) => `<path d="${l.d}" fill="${l.fill}"/>`)
  .join('')}
<rect y="660" width="${W}" height="120" fill="#8f7563" fill-opacity="0.08"/>
${layers
  .slice(2)
  .map((l) => `<path d="${l.d}" fill="${l.fill}"/>`)
  .join('')}
<g fill="#18191d">
<rect x="418" y="742" width="6" height="96"/>
<rect x="446" y="742" width="6" height="96"/>
<rect x="408" y="726" width="54" height="20"/>
<path d="M404 726 L435 700 L466 726Z"/>
</g>
<circle cx="435" cy="736" r="3" fill="#ecd6b8" fill-opacity="0.9"/>
</svg>`

export const streamSrc = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
/** Before the frame is sampled (and if it never can be): a neutral warm grey. */
export const streamFallback = '230 208 200'
