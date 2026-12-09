import { forwardRef, useId } from 'react'

/**
 * Leo's screen: a frame from a made-up co-op exploration game ("Driftlands"), drawn as inline SVG.
 * Golden hour over a bright sea: a floating island with a waterfall, a lighthouse on the far
 * cliff, a player gliding between them, and the game's own light HUD. Original art.
 *
 * Inline rather than an <img>: the clouds, the glider and the water move a little, as a live
 * stream does (CSS, so reduced motion stops them). The wash samples this same element.
 * `crop` shows part of the frame (a screenshot in chat); `still` drops the motion and the HUD.
 */

type Props = { crop?: string; still?: boolean; className?: string; title?: string }

export const StreamScene = forwardRef<SVGSVGElement, Props>(function StreamScene(
  { crop = '0 0 1920 1080', still = false, className, title },
  ref,
) {
  const raw = useId()
  const id = (name: string) => `${raw.replace(/:/g, '')}-${name}`
  const url = (name: string) => `url(#${id(name)})`
  const move = (name: string) => (still ? undefined : `r3a-s-${name}`)

  return (
    <svg
      ref={ref}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={crop}
      preserveAspectRatio="xMidYMid slice"
      className={className}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <defs>
        <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2c63d6" />
          <stop offset="0.34" stopColor="#5d9df0" />
          <stop offset="0.52" stopColor="#a8cdf4" />
          <stop offset="0.6" stopColor="#ffd9b0" />
          <stop offset="0.64" stopColor="#ffb98c" />
        </linearGradient>
        <radialGradient id={id('sun')} cx="1430" cy="600" r="520" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff4d4" stopOpacity="1" />
          <stop offset="0.18" stopColor="#ffd598" stopOpacity="0.8" />
          <stop offset="1" stopColor="#ffb07a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id('sea')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4fb6e6" />
          <stop offset="0.25" stopColor="#2390d6" />
          <stop offset="0.7" stopColor="#1661b8" />
          <stop offset="1" stopColor="#0f3f86" />
        </linearGradient>
        <linearGradient id={id('fall')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="0.75" stopColor="#d8f3ff" stopOpacity="0.7" />
          <stop offset="1" stopColor="#d8f3ff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={id('cliff')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#f08a5a" />
          <stop offset="1" stopColor="#c85844" />
        </linearGradient>
        <linearGradient id={id('rock')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ec8358" />
          <stop offset="1" stopColor="#9d3f45" />
        </linearGradient>
        <linearGradient id={id('leaf')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1fa784" />
          <stop offset="1" stopColor="#0b5a5a" />
        </linearGradient>
        <radialGradient id={id('vignette')} cx="0.5" cy="0.5" r="0.75">
          <stop offset="0.62" stopColor="#0a1030" stopOpacity="0" />
          <stop offset="1" stopColor="#0a1030" stopOpacity="0.38" />
        </radialGradient>
      </defs>

      {/* Sky and sun */}
      <rect width="1920" height="1080" fill={url('sky')} />
      <rect width="1920" height="1080" fill={url('sun')} />
      <circle cx="1430" cy="600" r="54" fill="#fff8e6" />

      {/* Far clouds, cel-shaded: a lavender underside, a white crown */}
      <g className={move('drift-slow')}>
        <Cloud x={170} y={236} s={1.15} />
        <Cloud x={1180} y={120} s={0.9} />
      </g>
      <g className={move('drift')}>
        <Cloud x={760} y={250} s={0.7} />
        <Cloud x={1620} y={300} s={1.1} />
      </g>

      {/* Horizon islands in aerial blue */}
      <path
        fill="#8aa0e2"
        d="M0 640 L60 618 L140 622 L210 600 L300 616 L380 640 Z M520 640 L600 610 L660 604 L720 620 L800 640 Z M1040 640 L1100 624 L1180 628 L1240 640 Z"
      />

      {/* Sea */}
      <rect y="638" width="1920" height="442" fill={url('sea')} />
      <g fill="#fff1cf" className={move('glint')}>
        <rect x="1380" y="650" width="100" height="4" rx="2" opacity="0.9" />
        <rect x="1350" y="672" width="160" height="4" rx="2" opacity="0.75" />
        <rect x="1400" y="696" width="70" height="4" rx="2" opacity="0.7" />
        <rect x="1330" y="724" width="200" height="5" rx="2.5" opacity="0.55" />
        <rect x="1390" y="760" width="110" height="5" rx="2.5" opacity="0.5" />
        <rect x="1300" y="806" width="240" height="6" rx="3" opacity="0.35" />
      </g>
      <g fill="#ffffff" opacity="0.5" className={move('glint-b')}>
        <rect x="300" y="700" width="60" height="3" rx="1.5" />
        <rect x="860" y="720" width="90" height="3" rx="1.5" />
        <rect x="1040" y="790" width="70" height="3" rx="1.5" />
        <rect x="520" y="860" width="110" height="4" rx="2" />
        <rect x="980" y="930" width="130" height="4" rx="2" />
      </g>

      {/* The floating island, waterfall pouring off its edge */}
      <g className={move('float')}>
        <path
          fill={url('rock')}
          d="M300 420 C 360 410 700 404 780 424 L 742 470 L 700 520 L 650 600 L 600 640 L 560 700 L 520 640 L 470 600 L 420 540 L 360 480 Z"
        />
        <path
          fill="#b9474a"
          opacity="0.55"
          d="M560 700 L 600 640 L 650 600 L 700 520 L 742 470 L 780 424 L 700 470 L 620 560 Z"
        />
        <path fill="#ffb27a" opacity="0.45" d="M300 420 L 360 480 L 420 540 L 380 470 L 352 432 Z" />
        <path
          fill="#64cf63"
          d="M286 424 C 320 396 420 382 540 384 C 650 386 760 396 796 422 C 770 436 700 432 640 440 C 520 446 380 444 286 424 Z"
        />
        <path fill="#9be774" d="M330 408 C 420 392 560 390 700 400 C 600 404 460 408 330 418 Z" />
        {/* Ruined arch */}
        <path
          fill="#f4e9dc"
          d="M380 418 V 340 C 380 300 452 300 452 340 V 418 H 434 V 344 C 434 322 398 322 398 344 V 418 Z"
        />
        <path fill="#d9c7b5" d="M434 418 V 344 C 434 330 426 324 420 322 C 452 318 452 340 452 340 V 418 Z" />
        {/* Blossom tree */}
        <path fill="#7c4a3d" d="M612 420 C 616 380 610 352 596 330 L 606 326 C 622 350 628 380 626 420 Z" />
        <circle cx="586" cy="300" r="46" fill="#ff5f95" />
        <circle cx="630" cy="284" r="52" fill="#ff7aa8" />
        <circle cx="664" cy="318" r="38" fill="#ff5f95" />
        <circle cx="612" cy="262" r="34" fill="#ffa2c4" />
        <circle cx="646" cy="264" r="22" fill="#ffc3d8" />
        {/* Waterfall */}
        <path
          fill={url('fall')}
          d="M716 428 C 724 470 730 560 734 760 L 760 760 C 756 560 748 470 740 428 Z"
        />
        <g stroke="#ffffff" strokeWidth="3" strokeLinecap="round" opacity="0.8" className={move('fall')}>
          <path d="M724 440 V 720" strokeDasharray="18 34" />
          <path d="M734 450 V 740" strokeDasharray="12 40" />
        </g>
      </g>
      <g fill="#ffffff" opacity="0.6">
        <ellipse cx="748" cy="770" rx="60" ry="14" />
        <ellipse cx="720" cy="760" rx="30" ry="10" opacity="0.7" />
        <ellipse cx="786" cy="764" rx="26" ry="8" opacity="0.7" />
      </g>

      {/* The near cliff and the lighthouse */}
      <path
        fill={url('cliff')}
        d="M1400 1080 L 1420 820 L 1470 700 L 1540 600 L 1620 560 L 1920 540 L 1920 1080 Z"
      />
      <path
        fill="#a8413f"
        opacity="0.6"
        d="M1400 1080 L 1420 820 L 1470 700 L 1520 720 L 1500 860 L 1480 1080 Z"
      />
      <path fill="#7e2f3f" opacity="0.45" d="M1560 1080 L 1580 900 L 1640 760 L 1700 800 L 1660 1080 Z" />
      <path
        fill="#55c05a"
        d="M1520 612 C 1580 570 1700 548 1920 532 L 1920 566 C 1760 570 1640 588 1530 628 Z"
      />
      <path
        fill="#8ee070"
        d="M1560 590 C 1650 566 1760 552 1920 540 L 1920 548 C 1780 556 1660 572 1560 596 Z"
      />
      <g>
        <path fill="#f7f2ea" d="M1690 552 L 1700 372 L 1748 372 L 1758 552 Z" />
        <path fill="#e2d8cb" d="M1724 552 L 1724 372 L 1748 372 L 1758 552 Z" />
        <path
          fill="#e8465b"
          d="M1694 486 L 1754 486 L 1756 516 L 1692 516 Z M1698 418 L 1750 418 L 1752 446 L 1697 446 Z"
        />
        <rect x="1692" y="364" width="64" height="10" rx="2" fill="#2b3a66" />
        <rect x="1702" y="330" width="44" height="34" fill="#ffe7a3" />
        <path fill="#2b3a66" d="M1702 330 H 1746 V 364 H 1738 V 338 H 1710 V 364 H 1702 Z" />
        <path fill="#e8465b" d="M1696 332 L 1724 302 L 1752 332 Z" />
      </g>

      {/* The player, gliding */}
      <g className={move('glide')}>
        <path
          fill="#ff8a3d"
          d="M842 300 C 900 254 1020 254 1078 300 C 1050 292 1010 290 960 290 C 910 290 870 292 842 300 Z"
        />
        <path
          fill="#ffe0bf"
          d="M902 274 C 920 268 940 266 960 266 L 960 290 C 936 290 916 291 900 293 Z M1018 274 C 1000 268 980 266 960 266 L 960 290 C 984 290 1004 291 1020 293 Z"
          opacity="0.9"
        />
        <path
          fill="#e0612b"
          d="M842 300 C 870 292 910 290 960 290 C 1010 290 1050 292 1078 300 C 1040 300 1000 298 960 298 C 920 298 880 300 842 300 Z"
        />
        <g stroke="#2b3a66" strokeWidth="1.6" opacity="0.7">
          <path d="M850 300 L 952 382 M1070 300 L 968 382 M906 296 L 956 382 M1014 296 L 964 382" />
        </g>
        <circle cx="960" cy="384" r="9" fill="#ffd9b8" />
        <path fill="#2b3a66" d="M950 394 H 970 L 974 430 H 946 Z" />
        <path fill="#ffd34d" d="M948 392 H 972 V 400 H 948 Z M970 396 L 996 404 L 970 402 Z" />
        <path
          fill="#2b3a66"
          d="M948 430 L 944 452 L 952 452 L 958 430 Z M962 430 L 968 452 L 976 452 L 972 430 Z"
        />
      </g>

      {/* Birds */}
      <g
        fill="none"
        stroke="#ffffff"
        strokeWidth="3"
        strokeLinecap="round"
        opacity="0.85"
        className={move('drift')}
      >
        <path d="M1190 420 q 10 -10 20 0 q 10 -10 20 0" />
        <path d="M1244 446 q 7 -7 14 0 q 7 -7 14 0" />
        <path d="M1160 456 q 6 -6 12 0 q 6 -6 12 0" />
      </g>

      {/* Foreground foliage, bottom left */}
      <g>
        <circle cx="40" cy="1020" r="190" fill={url('leaf')} />
        <circle cx="230" cy="1080" r="150" fill="#138a72" />
        <circle cx="-30" cy="860" r="140" fill="#1b9c7c" />
        <circle cx="120" cy="910" r="70" fill="#2cc092" opacity="0.8" />
        <circle cx="300" cy="990" r="60" fill="#25b08a" />
        <path fill="#0c4f53" d="M0 1080 L 0 980 C 120 1000 260 1030 420 1080 Z" opacity="0.7" />
        <circle cx="80" cy="880" r="20" fill="#7ff0c0" opacity="0.5" />
        <circle cx="300" cy="958" r="14" fill="#7ff0c0" opacity="0.45" />
      </g>

      <rect width="1920" height="1080" fill={url('vignette')} />

      {/* The game's own HUD: light, thin, out of the way */}
      {!still && (
        <g fontFamily="ui-sans-serif, system-ui, sans-serif" fill="#ffffff">
          <g opacity="0.92">
            <path d="M780 70 H 1140" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="2" />
            <path
              d="M800 64 V 76 M860 66 V 74 M920 66 V 74 M1000 66 V 74 M1060 66 V 74 M1120 64 V 76"
              stroke="#ffffff"
              strokeOpacity="0.55"
              strokeWidth="2"
            />
            <text x="960" y="56" fontSize="20" fontWeight="600" textAnchor="middle">
              N
            </text>
            <path d="M1088 60 l 8 10 l -8 10 l -8 -10 Z" fill="#ffd34d" />
          </g>
          <g transform="translate(64 64)">
            <rect width="340" height="88" rx="16" fill="#0b1640" fillOpacity="0.34" />
            <text x="24" y="38" fontSize="23" fontWeight="600">
              Reach the lighthouse
            </text>
            <text x="24" y="66" fontSize="18" fillOpacity="0.75">
              240 m · Leo, Maya
            </text>
          </g>
          <g transform="translate(64 984)">
            <rect width="300" height="12" rx="6" fill="#0b1640" fillOpacity="0.4" />
            <rect width="228" height="12" rx="6" fill="#8ff0a4" />
            <rect y="22" width="200" height="6" rx="3" fill="#0b1640" fillOpacity="0.4" />
            <rect y="22" width="150" height="6" rx="3" fill="#ffd34d" />
          </g>
          <g transform="translate(1776 936)">
            <circle r="80" fill="#0b1640" fillOpacity="0.4" />
            <circle r="80" fill="none" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="2" />
            <path
              fill="#64cf63"
              fillOpacity="0.85"
              d="M-46 -22 C -30 -34 0 -30 6 -16 C 0 -6 -30 -4 -46 -22 Z"
            />
            <path fill="#f08a5a" fillOpacity="0.85" d="M28 8 C 40 -6 66 -2 70 18 C 60 40 36 40 28 8 Z" />
            <circle cx="52" cy="12" r="4" fill="#ffd34d" />
            <path d="M0 6 l 9 16 l -9 -5 l -9 5 Z" fill="#ffffff" />
          </g>
        </g>
      )}
    </svg>
  )
})

function Cloud({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="120" cy="66" rx="150" ry="36" fill="#c4cdf5" />
      <circle cx="60" cy="40" r="46" fill="#c4cdf5" />
      <circle cx="140" cy="20" r="66" fill="#c4cdf5" />
      <circle cx="210" cy="44" r="44" fill="#c4cdf5" />
      <ellipse cx="116" cy="50" rx="138" ry="26" fill="#ffffff" />
      <circle cx="62" cy="30" r="40" fill="#ffffff" />
      <circle cx="140" cy="8" r="58" fill="#ffffff" />
      <circle cx="206" cy="34" r="36" fill="#ffffff" />
      <circle cx="128" cy="-6" r="30" fill="#fff6ea" />
    </g>
  )
}
