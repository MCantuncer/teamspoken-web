/**
 * An original repeat after the eight-fold star geometry of İznik tile borders: an eight-point star
 * from two squares, a ring inside it, and the half stars of the next tiles meeting at the edges
 * through a lattice of lines. Drawn from first principles here, not traced from any artwork.
 */

const S = 120
const C = S / 2

function star(cx: number, cy: number, r: number) {
  const points: string[] = []
  for (let i = 0; i < 16; i++) {
    const angle = (Math.PI / 8) * i - Math.PI / 2
    const radius = i % 2 === 0 ? r : r * 0.62
    points.push(`${(cx + Math.cos(angle) * radius).toFixed(2)},${(cy + Math.sin(angle) * radius).toFixed(2)}`)
  }
  return `<polygon points="${points.join(' ')}"/>`
}

function octagon(cx: number, cy: number, r: number) {
  const points: string[] = []
  for (let i = 0; i < 8; i++) {
    const angle = (Math.PI / 4) * i + Math.PI / 8
    points.push(`${(cx + Math.cos(angle) * r).toFixed(2)},${(cy + Math.sin(angle) * r).toFixed(2)}`)
  }
  return `<polygon points="${points.join(' ')}"/>`
}

const corners = [
  [0, 0],
  [S, 0],
  [0, S],
  [S, S],
]

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">
<g fill="none" stroke="#ff5a36" stroke-width="1" stroke-linejoin="round">
  ${star(C, C, 34)}
  ${octagon(C, C, 16)}
  <circle cx="${C}" cy="${C}" r="5"/>
  ${corners.map(([x, y]) => star(x as number, y as number, 34)).join('')}
  ${corners.map(([x, y]) => octagon(x as number, y as number, 16)).join('')}
  <path d="M${C} 0 L${C} ${C - 34} M${C} ${S} L${C} ${C + 34} M0 ${C} L${C - 34} ${C} M${S} ${C} L${C + 34} ${C}"/>
  <path d="M${C} ${C - 34} L${C - 13} 0 M${C} ${C - 34} L${C + 13} 0 M${C} ${C + 34} L${C - 13} ${S} M${C} ${C + 34} L${C + 13} ${S}"/>
  <path d="M${C - 34} ${C} L0 ${C - 13} M${C - 34} ${C} L0 ${C + 13} M${C + 34} ${C} L${S} ${C - 13} M${C + 34} ${C} L${S} ${C + 13}"/>
</g>
</svg>`

export const iznikTile = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
