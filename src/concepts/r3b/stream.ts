/**
 * Leo's screen: "Tidebound", a made-up co-op sailing game, drawn as one SVG (original artwork).
 * A dusk archipelago: a violet-to-amber sky, a sea that holds the sunset, a lighthouse island
 * on the right, a wooded cliff on the left and the party's boat between them, with the game's
 * own light HUD (compass, party, quest, hotbar) so it reads as a game, not a wallpaper.
 *
 * Served as a data URL in an <img>: the glass engine paints images into its backdrop and a
 * canvas can sample it for the ambient wash. The `live` version carries its own CSS motion
 * (rising lanterns, the lighthouse beam, the boat riding the swell, shimmer on the water); an
 * <img> keeps that motion inside its own pixels, so nothing is drawn over the stream.
 */

const W = 1920
const H = 1080
const HORIZON = 600

/** A deterministic scatter: the same frame on every load. */
function rng(seed: number) {
  let s = seed
  return () => {
    s = (s * 9301 + 49297) % 233280
    return s / 233280
  }
}

/** A ridge line from summed sines, closed down to `floor`. */
function ridge(base: number, amp: number, seed: number, x0 = 0, x1 = W, floor = HORIZON + 2, step = 16) {
  const pts: string[] = [`M${x0} ${floor}`]
  for (let x = x0; x <= x1; x += step) {
    const t = (x - x0) / (x1 - x0)
    // Taper to the water at both ends.
    const taper = Math.sin(Math.PI * t) ** 0.6
    const y =
      base -
      amp *
        taper *
        (0.6 +
          0.25 * Math.sin(t * 7.1 + seed) +
          0.1 * Math.sin(t * 17.3 + seed * 2.3) +
          0.05 * Math.sin(t * 41 + seed))
    pts.push(`L${x} ${y.toFixed(1)}`)
  }
  pts.push(`L${x1} ${floor}Z`)
  return pts.join(' ')
}

/** A cumulus from overlapping circles on a flat base, lit from below by the sunset. */
function cloud(id: string, cx: number, cy: number, s: number, top: string, bottom: string, seed: number) {
  const r = rng(seed)
  const puffs: string[] = []
  const n = 7
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1)
    const x = cx + (t - 0.5) * 340 * s
    const rad = (46 + 52 * Math.sin(Math.PI * t) + r() * 20) * s
    puffs.push(`<circle cx="${x.toFixed(0)}" cy="${(cy - rad * 0.55).toFixed(0)}" r="${rad.toFixed(0)}"/>`)
  }
  return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${cy - 120 * s}" x2="0" y2="${cy + 6}">
<stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>
<g fill="url(#${id})"><rect x="${cx - 175 * s}" y="${cy - 34 * s}" width="${350 * s}" height="${34 * s}" rx="${17 * s}"/>${puffs.join('')}</g>`
}

function stars() {
  const r = rng(11)
  const out: string[] = []
  for (let i = 0; i < 46; i++) {
    const x = r() * W
    const y = r() * 220
    out.push(
      `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(0.8 + r() * 1.4).toFixed(1)}" fill="#fff" fill-opacity="${(0.2 + r() * 0.5).toFixed(2)}"/>`,
    )
  }
  return out.join('')
}

/** The sun's path on the water: short bright dashes, wider and sparser towards the viewer. */
function glitter(cx: number) {
  const r = rng(5)
  const out: string[] = []
  for (let i = 0; i < 46; i++) {
    const t = i / 45
    const y = HORIZON + 6 + (H - HORIZON - 40) * t ** 1.5
    const spread = 40 + 260 * t
    const x = cx + (r() - 0.5) * spread * 2
    const w = 18 + r() * (40 + 90 * t)
    const h = 2 + 4 * t
    const delay = (r() * 2.4).toFixed(2)
    out.push(
      `<rect class="g" style="animation-delay:-${delay}s" x="${(x - w / 2).toFixed(0)}" y="${y.toFixed(0)}" width="${w.toFixed(0)}" height="${h.toFixed(1)}" rx="${(h / 2).toFixed(1)}" fill="#ffe7b0" fill-opacity="${(0.85 - 0.55 * t).toFixed(2)}"/>`,
    )
  }
  return out.join('')
}

/** Ripple highlights across the sea, in perspective. */
function ripples() {
  const r = rng(23)
  const out: string[] = []
  for (let i = 0; i < 120; i++) {
    const t = r()
    const y = HORIZON + 10 + (H - HORIZON) * t ** 1.8
    const x = r() * W
    const w = 10 + 70 * t
    out.push(
      `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${w.toFixed(0)}" height="${(1 + 2 * t).toFixed(1)}" rx="1" fill="#ffc4c8" fill-opacity="${(0.12 + 0.18 * (1 - t)).toFixed(2)}"/>`,
    )
  }
  return out.join('')
}

/** Paper lanterns the town lets go at dusk. Each one rises and fades on its own clock. */
function lanterns() {
  const r = rng(41)
  const out: string[] = []
  for (let i = 0; i < 16; i++) {
    const x = 980 + r() * 820
    const y = 180 + r() * 360
    const s = 0.6 + r() * 0.8
    const d = (r() * 9).toFixed(2)
    out.push(
      `<g class="l" style="animation-delay:-${d}s"><circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(22 * s).toFixed(1)}" fill="url(#lanternGlow)"/><rect x="${(x - 5 * s).toFixed(1)}" y="${(y - 7 * s).toFixed(1)}" width="${(10 * s).toFixed(1)}" height="${(14 * s).toFixed(1)}" rx="${(3 * s).toFixed(1)}" fill="#ffd37e"/></g>`,
    )
  }
  return out.join('')
}

function trees(x0: number, x1: number, base: number, seed: number, slope = 0) {
  const r = rng(seed)
  const out: string[] = []
  for (let x = x0; x < x1; x += 26 + r() * 22) {
    const h = 60 + r() * 70
    const w = 34 + r() * 26
    const y = base + slope * (x - x0) + Math.sin(x / 90) * 10
    out.push(
      `<ellipse cx="${x.toFixed(0)}" cy="${(y - h / 2).toFixed(0)}" rx="${(w / 2).toFixed(0)}" ry="${(h / 2).toFixed(0)}" fill="url(#leaf)"/>`,
      `<ellipse cx="${(x + w * 0.18).toFixed(0)}" cy="${(y - h * 0.68).toFixed(0)}" rx="${(w * 0.22).toFixed(0)}" ry="${(h * 0.26).toFixed(0)}" fill="#ff9e7a" fill-opacity="0.35"/>`,
    )
  }
  return out.join('')
}

function house(x: number, y: number, w: number, roof: string) {
  const h = w * 0.7
  return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#f1dcc8"/><rect x="${x}" y="${y}" width="${w * 0.35}" height="${h}" fill="#c9a6a4"/>
<path d="M${x - 5} ${y + 2} L${x + w / 2} ${y - w * 0.45} L${x + w + 5} ${y + 2}Z" fill="${roof}"/>
<rect x="${x + w * 0.55}" y="${y + h * 0.3}" width="${w * 0.2}" height="${h * 0.3}" rx="2" fill="#ffd27a"/></g>`
}

function hud() {
  const plate = 'fill="#100c2a" fill-opacity="0.5" stroke="#ffffff" stroke-opacity="0.14"'
  const text = 'font-family="Inter, Segoe UI, Helvetica, Arial, sans-serif"'
  // Compass: a ribbon of bearings with the heading marked.
  const ticks: string[] = []
  const labels = ['W', 'NW', 'N', 'NE', 'E']
  for (let i = 0; i <= 24; i++) {
    const x = 720 + i * 20
    const major = i % 6 === 0
    ticks.push(
      `<rect x="${x}" y="${major ? 56 : 60}" width="2" height="${major ? 12 : 6}" rx="1" fill="#fff" fill-opacity="${major ? 0.8 : 0.35}"/>`,
    )
    if (major) {
      ticks.push(
        `<text x="${x + 1}" y="88" ${text} font-size="17" font-weight="600" fill="#fff" fill-opacity="0.85" text-anchor="middle">${labels[i / 6]}</text>`,
      )
    }
  }
  // Party: four players, each a portrait chip, a name and a health bar.
  const party = [
    ['Leo', 0.92, '#8fd6ff'],
    ['Maya', 0.74, '#ffb3c7'],
    ['Sam', 0.55, '#b7e39a'],
    ['Alex', 0.86, '#ffd08a'],
  ] as const
  const members = party
    .map(([name, hp, c], i) => {
      const y = 48 + i * 58
      return `<circle cx="70" cy="${y + 20}" r="18" fill="${c}"/><text x="70" y="${y + 27}" ${text} font-size="18" font-weight="700" fill="#1a1238" text-anchor="middle">${name[0]}</text>
<text x="100" y="${y + 15}" ${text} font-size="18" font-weight="600" fill="#fff" fill-opacity="0.92">${name}</text>
<rect x="100" y="${y + 24}" width="150" height="8" rx="4" fill="#fff" fill-opacity="0.16"/><rect x="100" y="${y + 24}" width="${150 * hp}" height="8" rx="4" fill="${hp > 0.6 ? '#7ee08a' : '#ffc25a'}"/>`
    })
    .join('')
  // Hotbar: five slots, the second picked.
  const slotColors = ['#ffb35c', '#7fd0ff', '#ff7d8f', '#b49cff', '#8be0a4']
  const slots = slotColors
    .map((c, i) => {
      const x = 800 + i * 66
      const picked = i === 1
      return `<rect x="${x}" y="976" width="56" height="56" rx="12" fill="#100c2a" fill-opacity="${picked ? 0.7 : 0.45}" stroke="#fff" stroke-opacity="${picked ? 0.75 : 0.14}" stroke-width="${picked ? 2.5 : 1.5}"/>
<path d="M${x + 28} ${990} l13 14 -13 14 -13 -14Z" fill="${c}"/><path d="M${x + 28} ${990} l13 14 -13 0Z" fill="#fff" fill-opacity="0.35"/>
<text x="${x + 49}" y="1026" ${text} font-size="13" font-weight="600" fill="#fff" fill-opacity="0.7" text-anchor="end">${i + 1}</text>`
    })
    .join('')
  return `<g>
<rect x="690" y="40" width="540" height="62" rx="14" ${plate}/>
${ticks.join('')}
<path d="M960 46 l-8 -10 h16Z" fill="#ffd37e"/>
<rect x="36" y="36" width="238" height="244" rx="16" ${plate}/>
${members}
<rect x="1470" y="888" width="414" height="112" rx="16" ${plate}/>
<rect x="1494" y="914" width="4" height="60" rx="2" fill="#ffd37e"/>
<text x="1514" y="936" ${text} font-size="22" font-weight="700" fill="#fff">Reach the lighthouse</text>
<text x="1514" y="968" ${text} font-size="18" fill="#fff" fill-opacity="0.72">Before the tide turns · 240 m</text>
<circle cx="1792" cy="148" r="94" ${plate}/>
<circle cx="1792" cy="148" r="80" fill="#2a2a6e" fill-opacity="0.55"/>
<path d="M1748 120 q20 -24 46 -6 q18 14 4 34 q-24 18 -44 4 q-18 -14 -6 -32Z" fill="#4fb08a" fill-opacity="0.9"/>
<path d="M1820 168 q16 -14 30 0 q8 16 -10 22 q-18 4 -20 -22Z" fill="#4fb08a" fill-opacity="0.9"/>
<path d="M1792 152 l-9 14 9 -4 9 4Z" fill="#fff"/>
<circle cx="1830" cy="170" r="5" fill="#ffd37e"/>
${slots}
</g>`
}

function scene(live: boolean) {
  const motion = live
    ? `<style>
.l{animation:rise 9s linear infinite}
@keyframes rise{0%{transform:translateY(40px);opacity:0}12%{opacity:1}85%{opacity:1}100%{transform:translateY(-110px);opacity:0}}
.g{animation:shim 2.4s ease-in-out infinite}
@keyframes shim{0%,100%{opacity:1}50%{opacity:.35}}
.beam{transform-origin:1628px 336px;animation:sweep 6s ease-in-out infinite alternate}
@keyframes sweep{from{transform:rotate(-14deg)}to{transform:rotate(16deg)}}
.boat{animation:bob 3.2s ease-in-out infinite}
@keyframes bob{0%,100%{transform:translateY(0) rotate(0)}50%{transform:translateY(5px) rotate(-1deg)}}
.birds{animation:fly 14s linear infinite}
@keyframes fly{from{transform:translateX(-60px)}to{transform:translateX(120px)}}
</style>`
    : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
${motion}
<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="${HORIZON}" gradientUnits="userSpaceOnUse">
<stop offset="0" stop-color="#1b1d5c"/><stop offset="0.3" stop-color="#3f2a85"/><stop offset="0.58" stop-color="#a23d8c"/>
<stop offset="0.8" stop-color="#ff6f5e"/><stop offset="1" stop-color="#ffb867"/>
</linearGradient>
<linearGradient id="sea" x1="0" y1="${HORIZON}" x2="0" y2="${H}" gradientUnits="userSpaceOnUse">
<stop offset="0" stop-color="#ffa36a"/><stop offset="0.1" stop-color="#e8607a"/><stop offset="0.35" stop-color="#7a3a92"/>
<stop offset="0.7" stop-color="#2c2870"/><stop offset="1" stop-color="#151545"/>
</linearGradient>
<radialGradient id="sunGlow" cx="0.5" cy="0.5" r="0.5">
<stop offset="0" stop-color="#fff2c4" stop-opacity="0.95"/><stop offset="0.18" stop-color="#ffd38a" stop-opacity="0.6"/>
<stop offset="0.5" stop-color="#ff8a62" stop-opacity="0.22"/><stop offset="1" stop-color="#ff8a62" stop-opacity="0"/>
</radialGradient>
<radialGradient id="lanternGlow" cx="0.5" cy="0.5" r="0.5">
<stop offset="0" stop-color="#ffcf7a" stop-opacity="0.7"/><stop offset="1" stop-color="#ffcf7a" stop-opacity="0"/>
</radialGradient>
<linearGradient id="leaf" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#3fae7f"/><stop offset="1" stop-color="#1c5a52"/>
</linearGradient>
<linearGradient id="cliffL" x1="0" y1="0" x2="1" y2="0">
<stop offset="0" stop-color="#2a1a48"/><stop offset="1" stop-color="#4a2a62"/>
</linearGradient>
<linearGradient id="cliffR" x1="0" y1="0" x2="1" y2="0">
<stop offset="0" stop-color="#8a3f70"/><stop offset="0.35" stop-color="#5a2c62"/><stop offset="1" stop-color="#2e1d4c"/>
</linearGradient>
<linearGradient id="beamFill" x1="0" y1="0" x2="1" y2="0">
<stop offset="0" stop-color="#fff3c4" stop-opacity="0.55"/><stop offset="1" stop-color="#fff3c4" stop-opacity="0"/>
</linearGradient>
<linearGradient id="sail" x1="0" y1="0" x2="1" y2="0">
<stop offset="0" stop-color="#f6c0b0"/><stop offset="1" stop-color="#fff4e6"/>
</linearGradient>
<linearGradient id="haze" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#ff9a6e" stop-opacity="0"/><stop offset="1" stop-color="#ff9a6e" stop-opacity="0.45"/>
</linearGradient>
</defs>
<rect width="${W}" height="${HORIZON + 2}" fill="url(#sky)"/>
${stars()}
<circle cx="1180" cy="560" r="520" fill="url(#sunGlow)"/>
<circle cx="1180" cy="574" r="66" fill="#fff1c9"/>
${cloud('c1', 420, 250, 1.25, '#5b3a96', '#ff9a8c', 3)}
${cloud('c2', 1540, 190, 0.9, '#4a3390', '#ff8f93', 7)}
${cloud('c3', 900, 360, 0.7, '#8a4596', '#ffb08a', 12)}
${cloud('c4', 1760, 420, 0.6, '#a24a8e', '#ffb685', 19)}
<g class="birds" fill="none" stroke="#2a1840" stroke-width="3" stroke-linecap="round">
<path d="M640 300 q10 -8 20 0 q10 -8 20 0"/><path d="M700 330 q8 -6 16 0 q8 -6 16 0"/><path d="M600 340 q7 -5 14 0 q7 -5 14 0"/>
</g>
<path d="${ridge(HORIZON - 40, 50, 1.2, 0, 760)}" fill="#a2508a" fill-opacity="0.75"/>
<path d="${ridge(HORIZON - 26, 34, 4.1, 1300, 1920)}" fill="#b0568a" fill-opacity="0.7"/>
<rect y="${HORIZON - 70}" width="${W}" height="72" fill="url(#haze)"/>
<rect y="${HORIZON}" width="${W}" height="${H - HORIZON}" fill="url(#sea)"/>
${ripples()}
${glitter(1180)}
<g class="beam"><path d="M1628 336 L2100 250 L2100 430Z" fill="url(#beamFill)"/></g>
<path d="M1380 ${HORIZON + 4} C1420 470 1500 420 1560 400 C1620 380 1700 380 1760 410 C1840 450 1900 470 1920 480 L1920 ${HORIZON + 60} C1800 ${HORIZON + 40} 1500 ${HORIZON + 30} 1380 ${HORIZON + 4}Z" fill="url(#cliffR)"/>
<path d="M1540 404 C1600 382 1700 382 1760 410 C1700 400 1600 398 1540 404Z" fill="#ffb08a" fill-opacity="0.6"/>
${trees(1560, 1900, 430, 8)}
${house(1500, 440, 44, '#e2604a')}
${house(1690, 430, 38, '#d24e5a')}
${house(1800, 452, 46, '#e2734a')}
<g>
<rect x="1612" y="336" width="32" height="96" fill="#f1e4ec"/>
<rect x="1612" y="356" width="32" height="14" fill="#e0475a"/><rect x="1612" y="392" width="32" height="14" fill="#e0475a"/>
<rect x="1612" y="336" width="11" height="96" fill="#000" fill-opacity="0.18"/>
<rect x="1606" y="316" width="44" height="22" rx="3" fill="#3a2440"/>
<rect x="1614" y="320" width="28" height="14" rx="2" fill="#fff3c4"/>
<circle cx="1628" cy="327" r="36" fill="url(#lanternGlow)"/>
<path d="M1604 316 L1628 298 L1652 316Z" fill="#e0475a"/>
</g>
<path d="M0 ${H} L0 520 C60 500 120 520 180 560 C240 600 300 640 380 700 C440 750 470 820 500 900 C530 980 560 1040 600 ${H}Z" fill="url(#cliffL)"/>
<path d="M180 560 C240 600 300 640 380 700 C440 750 470 820 500 900 C470 830 430 770 370 722 C300 668 240 624 180 576Z" fill="#ff8a7a" fill-opacity="0.45"/>
${trees(-10, 250, 548, 3, 0.22)}
<g fill="#3a2234"><rect x="380" y="822" width="260" height="12" rx="3"/><rect x="420" y="832" width="8" height="64"/><rect x="520" y="832" width="8" height="70"/><rect x="616" y="832" width="8" height="58"/></g>
<rect x="610" y="788" width="6" height="36" fill="#3a2234"/><circle cx="613" cy="784" r="22" fill="url(#lanternGlow)"/><rect x="606" y="776" width="14" height="16" rx="3" fill="#ffd27a"/>
<rect x="430" y="${H - 160}" width="520" height="8" rx="4" fill="#ffc4c8" fill-opacity="0.08"/>
${lanterns()}
<g class="boat">
<path d="M780 878 L1080 878 L1050 918 C980 934 860 934 806 918Z" fill="#3b1f36"/>
<path d="M780 878 L1080 878 L1074 888 L786 888Z" fill="#c77356"/>
<rect x="928" y="626" width="7" height="254" fill="#3b1f36"/>
<path d="M938 640 C1010 700 1050 790 1056 868 L938 868Z" fill="url(#sail)"/>
<path d="M924 664 C880 720 850 800 842 866 L924 866Z" fill="#f3b6a4"/>
<path d="M935 620 l38 10 -38 10Z" fill="#ff6a5a"/>
<circle cx="1000" cy="864" r="6" fill="#ffd27a"/>
<path d="M806 920 C740 940 640 960 520 990" stroke="#ffe1d4" stroke-opacity="0.55" stroke-width="3" fill="none"/>
<path d="M1040 922 C1100 946 1220 970 1340 994" stroke="#ffe1d4" stroke-opacity="0.4" stroke-width="3" fill="none"/>
</g>
<path d="M790 930 C900 946 980 946 1060 930" stroke="#ffd7c8" stroke-opacity="0.35" stroke-width="4" fill="none"/>
${hud()}
</svg>`
}

const uri = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`

/** The frame with its own motion. */
export const streamLiveSrc = uri(scene(true))
/** The same frame, still: reduced motion and colour sampling. */
export const streamSrc = uri(scene(false))
/** Before the frame is sampled (and if it never can be): the sunset's own coral. */
export const streamFallback = '255 150 120'
