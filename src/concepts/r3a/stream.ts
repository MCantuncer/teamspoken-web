/**
 * Leo's screen, drawn as a calm, muted game frame: a lake at dusk under layered ridges, with
 * the game's own minimal compass and crosshair. Inline SVG as a data URL, so the stage can show
 * it as an <img> and the wash can sample it exactly as it would sample a video frame.
 */
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="1920" height="1080">
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#18212b"/>
    <stop offset="0.42" stop-color="#2c3b49"/>
    <stop offset="0.6" stop-color="#55646e"/>
    <stop offset="0.66" stop-color="#7a8285"/>
  </linearGradient>
  <linearGradient id="lake" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#3a4752"/>
    <stop offset="0.5" stop-color="#1f2830"/>
    <stop offset="1" stop-color="#121820"/>
  </linearGradient>
  <radialGradient id="haze" cx="0.64" cy="0.6" r="0.34">
    <stop offset="0" stop-color="#b9a68c" stop-opacity="0.28"/>
    <stop offset="1" stop-color="#b9a68c" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="vignette" cx="0.5" cy="0.5" r="0.75">
    <stop offset="0.6" stop-color="#000" stop-opacity="0"/>
    <stop offset="1" stop-color="#000" stop-opacity="0.45"/>
  </radialGradient>
</defs>
<rect width="1920" height="1080" fill="url(#sky)"/>
<rect width="1920" height="1080" fill="url(#haze)"/>
<path fill="#4b5965" d="M0 560 L120 522 L230 546 L360 472 L470 520 L600 456 L720 506 L820 482 L960 540 L1080 470 L1200 432 L1320 500 L1440 462 L1560 520 L1680 480 L1800 528 L1920 500 L1920 704 L0 704 Z"/>
<path fill="#36434f" d="M0 612 L150 562 L300 602 L420 572 L560 622 L700 586 L860 640 L1000 602 L1150 562 L1300 612 L1450 578 L1600 626 L1760 592 L1920 622 L1920 704 L0 704 Z"/>
<rect y="700" width="1920" height="380" fill="url(#lake)"/>
<g opacity="0.22" transform="translate(0 1404) scale(1 -1)">
  <path fill="#36434f" d="M0 612 L150 562 L300 602 L420 572 L560 622 L700 586 L860 640 L1000 602 L1150 562 L1300 612 L1450 578 L1600 626 L1760 592 L1920 622 L1920 704 L0 704 Z"/>
</g>
<path fill="#8f969a" opacity="0.18" d="M980 716 H1560 V719 H980 Z M1120 742 H1420 V744 H1120 Z M1210 770 H1330 V772 H1210 Z"/>
<path fill="#1a222a" d="M0 470 L70 488 L150 540 L250 610 L360 668 L470 704 L0 704 Z"/>
<g fill="#121920">
  <path d="M28 500 L46 430 L64 500 Z"/><path d="M70 520 L92 440 L114 520 Z"/>
  <path d="M120 548 L138 486 L156 548 Z"/><path d="M162 580 L186 498 L210 580 Z"/>
  <path d="M220 618 L238 560 L256 618 Z"/><path d="M262 646 L284 572 L306 646 Z"/>
  <path d="M318 672 L334 618 L350 672 Z"/>
</g>
<path fill="#0e1318" d="M0 884 L200 862 L420 900 L700 930 L1000 914 L1300 940 L1600 904 L1920 926 L1920 1080 L0 1080 Z"/>
<rect width="1920" height="1080" fill="url(#vignette)"/>
<g stroke="#ffffff" stroke-opacity="0.4" stroke-width="2">
  <path d="M780 64 H1140"/>
  <path d="M780 56 V72 M840 60 V68 M900 60 V68 M1020 60 V68 M1080 60 V68 M1140 56 V72"/>
</g>
<path fill="#ffffff" fill-opacity="0.75" d="M952 46 L968 46 L960 58 Z"/>
<circle cx="960" cy="540" r="3.5" fill="#ffffff" fill-opacity="0.7"/>
</svg>`

export const streamSrc = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`

/** What the stage shows when the wash has nothing to read: the neutral near-black. */
export const neutralWash = 'rgb(11 11 12 / 0)'
