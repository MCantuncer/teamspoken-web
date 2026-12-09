/**
 * The mock "screen share": a dusk desert racer drawn as one SVG, served as a data URL so it can
 * sit in an <img> (the glass engine paints images into its backdrop, and a canvas can sample it
 * for ambient light). Original artwork for the concepts; the game "Neon Kervan" is made up.
 */

/** The scene's own colours, from the top of the frame to the bottom. Concepts may use them as a fallback. */
export const streamPalette = {
  sky: '#2a0f55',
  glow: '#ff3d7f',
  horizon: '#ff9a3d',
  ground: '#140726',
  grid: '#2ee6c3',
  sun: '#ffd36b',
}

const W = 1600
const H = 900
const HORIZON = 500
const VX = 800

function gridLines() {
  const lines: string[] = []
  // Horizontal lines: closer together near the horizon, as on a floor seen in perspective.
  for (let i = 1; i <= 14; i++) {
    const t = i / 14
    const y = HORIZON + (H - HORIZON) * t ** 2.2
    lines.push(
      `<line x1="0" y1="${y.toFixed(1)}" x2="${W}" y2="${y.toFixed(1)}" stroke-opacity="${(0.15 + t * 0.55).toFixed(2)}"/>`,
    )
  }
  // Rays from the vanishing point.
  for (let i = -12; i <= 12; i++) {
    const x = VX + i * 150
    lines.push(`<line x1="${VX}" y1="${HORIZON}" x2="${x}" y2="${H}" stroke-opacity="0.5"/>`)
  }
  return lines.join('')
}

function stars() {
  // A fixed scatter (no Math.random: the picture is the same on every load).
  const out: string[] = []
  let seed = 7
  const next = () => {
    seed = (seed * 9301 + 49297) % 233280
    return seed / 233280
  }
  for (let i = 0; i < 70; i++) {
    const x = next() * W
    const y = next() * 300
    const r = 0.8 + next() * 1.8
    out.push(
      `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${r.toFixed(1)}" fill="#fff" fill-opacity="${(0.25 + next() * 0.6).toFixed(2)}"/>`,
    )
  }
  return out.join('')
}

function sunStripes() {
  const out: string[] = []
  for (let i = 0; i < 7; i++) {
    const y = 400 + i * 16
    out.push(`<rect x="0" y="${y}" width="${W}" height="${3 + i * 1.6}" fill="#000"/>`)
  }
  return out.join('')
}

function camel(x: number, y: number, s: number) {
  // A tiny caravan camel in silhouette, walking left to right along the ridge.
  return `<g transform="translate(${x} ${y}) scale(${s})" fill="#1a0833">
    <path d="M0 0 q6 -22 22 -22 q8 0 12 -10 q6 -10 14 0 q6 8 14 6 l8 -14 q4 -6 10 -4 l6 4 l-4 4 l-6 -2 l-8 18 q-4 10 -12 14 l0 24 l-5 0 l-1 -20 l-22 0 l-2 20 l-5 0 l0 -22 q-10 -2 -14 6 z"/>
  </g>`
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#12063a"/>
    <stop offset="0.38" stop-color="#3d1278"/>
    <stop offset="0.72" stop-color="#c02a86"/>
    <stop offset="0.93" stop-color="#ff6a5c"/>
    <stop offset="1" stop-color="#ffb347"/>
  </linearGradient>
  <linearGradient id="sun" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#fff2a8"/>
    <stop offset="0.45" stop-color="#ffc35a"/>
    <stop offset="1" stop-color="#ff3d7f"/>
  </linearGradient>
  <radialGradient id="sunglow" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0" stop-color="#ff7a59" stop-opacity="0.75"/>
    <stop offset="1" stop-color="#ff3d7f" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#2b0a3f"/>
    <stop offset="1" stop-color="#07020f"/>
  </linearGradient>
  <linearGradient id="road" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#3a1352"/>
    <stop offset="1" stop-color="#0b0414"/>
  </linearGradient>
  <linearGradient id="ridgeFar" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#7b2a8f"/>
    <stop offset="1" stop-color="#3a1160"/>
  </linearGradient>
  <linearGradient id="ridgeNear" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#3b0f5e"/>
    <stop offset="1" stop-color="#1b0634"/>
  </linearGradient>
  <linearGradient id="body" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#2b2f6b"/>
    <stop offset="1" stop-color="#0d0f2a"/>
  </linearGradient>
  <radialGradient id="tail" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0" stop-color="#ff4d8d" stop-opacity="0.9"/>
    <stop offset="1" stop-color="#ff4d8d" stop-opacity="0"/>
  </radialGradient>
  <mask id="sunmask">
    <rect width="${W}" height="${H}" fill="#fff"/>
    ${sunStripes()}
  </mask>
  <clipPath id="below"><rect x="0" y="${HORIZON}" width="${W}" height="${H - HORIZON}"/></clipPath>
</defs>

<rect width="${W}" height="${H}" fill="url(#sky)"/>
${stars()}
<circle cx="${VX}" cy="400" r="330" fill="url(#sunglow)"/>
<circle cx="${VX}" cy="400" r="190" fill="url(#sun)" mask="url(#sunmask)"/>

<path d="M0 470 L120 400 L230 440 L360 360 L470 430 L560 395 L660 480 L660 500 L0 500 Z" fill="url(#ridgeFar)"/>
<path d="M960 470 L1040 410 L1130 445 L1250 352 L1370 420 L1470 380 L1600 450 L1600 500 L960 500 Z" fill="url(#ridgeFar)"/>
<path d="M0 500 L0 455 Q180 420 330 470 T640 480 L700 500 Z" fill="url(#ridgeNear)"/>
<path d="M900 500 Q1100 440 1280 468 T1600 452 L1600 500 Z" fill="url(#ridgeNear)"/>
${camel(1120, 452, 0.62)}${camel(1180, 455, 0.58)}${camel(1236, 459, 0.54)}

<rect x="0" y="${HORIZON}" width="${W}" height="${H - HORIZON}" fill="url(#ground)"/>
<g clip-path="url(#below)" stroke="#ff3d9a" stroke-width="2">${gridLines()}</g>
<line x1="0" y1="${HORIZON}" x2="${W}" y2="${HORIZON}" stroke="#ffd36b" stroke-width="3" stroke-opacity="0.9"/>

<path d="M${VX - 26} ${HORIZON} L${VX + 26} ${HORIZON} L1290 ${H} L310 ${H} Z" fill="url(#road)"/>
<path d="M${VX - 26} ${HORIZON} L310 ${H}" stroke="#2ee6c3" stroke-width="5"/>
<path d="M${VX + 26} ${HORIZON} L1290 ${H}" stroke="#2ee6c3" stroke-width="5"/>
<g fill="#ffd36b">
  <path d="M797 520 L803 520 L805 548 L795 548 Z"/>
  <path d="M794 585 L806 585 L810 632 L790 632 Z"/>
  <path d="M790 690 L810 690 L818 770 L782 770 Z"/>
  <path d="M783 840 L817 840 L824 900 L776 900 Z"/>
</g>

<ellipse cx="800" cy="812" rx="210" ry="26" fill="#000" fill-opacity="0.55"/>
<g>
  <path d="M612 800 L628 726 Q640 690 690 684 L910 684 Q960 690 972 726 L988 800 Q990 812 976 812 L624 812 Q610 812 612 800 Z" fill="url(#body)"/>
  <path d="M670 690 L700 640 Q712 626 735 626 L865 626 Q888 626 900 640 L930 690 Z" fill="#191c48"/>
  <path d="M690 686 L712 648 Q720 638 736 638 L864 638 Q880 638 888 648 L910 686 Z" fill="#5ee7ff" fill-opacity="0.28"/>
  <rect x="628" y="738" width="344" height="18" rx="9" fill="#ff2d6f"/>
  <rect x="628" y="738" width="344" height="18" rx="9" fill="#fff" fill-opacity="0.25"/>
  <ellipse cx="660" cy="747" rx="90" ry="40" fill="url(#tail)"/>
  <ellipse cx="940" cy="747" rx="90" ry="40" fill="url(#tail)"/>
  <rect x="742" y="770" width="116" height="26" rx="5" fill="#0b0c22" stroke="#2ee6c3" stroke-width="2"/>
  <text x="800" y="789" fill="#2ee6c3" font-family="monospace" font-size="16" font-weight="700" text-anchor="middle">34 EMR 06</text>
  <rect x="616" y="804" width="62" height="20" rx="6" fill="#050510"/>
  <rect x="922" y="804" width="62" height="20" rx="6" fill="#050510"/>
</g>

<g font-family="ui-monospace, Menlo, monospace" fill="#fff">
  <rect x="44" y="40" width="250" height="96" rx="18" fill="#0a0418" fill-opacity="0.55" stroke="#ffffff" stroke-opacity="0.18"/>
  <text x="70" y="78" font-size="20" fill-opacity="0.65" letter-spacing="4">LAP</text>
  <text x="70" y="118" font-size="38" font-weight="700">2<tspan fill-opacity="0.5" font-size="26">/3</tspan></text>
  <text x="180" y="78" font-size="20" fill-opacity="0.65" letter-spacing="4">POS</text>
  <text x="180" y="118" font-size="38" font-weight="700" fill="#ffd36b">1<tspan fill-opacity="0.6" font-size="26" fill="#fff">/6</tspan></text>

  <circle cx="1488" cy="112" r="72" fill="#0a0418" fill-opacity="0.55" stroke="#ffffff" stroke-opacity="0.18"/>
  <path d="M1448 140 Q1430 90 1470 74 Q1510 60 1526 92 Q1540 126 1508 140 Q1488 148 1470 132 Q1458 122 1448 140 Z" fill="none" stroke="#2ee6c3" stroke-width="5" stroke-linejoin="round"/>
  <circle cx="1506" cy="80" r="7" fill="#ff3d7f"/>
  <circle cx="1470" cy="133" r="5" fill="#ffd36b"/>

  <rect x="1288" y="752" width="268" height="108" rx="20" fill="#0a0418" fill-opacity="0.55" stroke="#ffffff" stroke-opacity="0.18"/>
  <text x="1316" y="834" font-size="64" font-weight="700">214</text>
  <text x="1456" y="834" font-size="20" fill-opacity="0.6">km/h</text>
  <rect x="1316" y="778" width="212" height="6" rx="3" fill="#fff" fill-opacity="0.15"/>
  <rect x="1316" y="778" width="168" height="6" rx="3" fill="#ffd36b"/>

  <text x="48" y="836" font-size="18" fill-opacity="0.65" letter-spacing="4">NITRO</text>
  <rect x="48" y="850" width="240" height="10" rx="5" fill="#fff" fill-opacity="0.15"/>
  <rect x="48" y="850" width="152" height="10" rx="5" fill="#2ee6c3"/>
</g>
</svg>`

export const streamSrc = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
export const streamSize = { width: W, height: H }
