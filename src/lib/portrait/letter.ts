/**
 * A portrait's letter as a picture. The glass kit copies the page into a picture for its effects
 * (the Join voice ring, while the call joins), and that copy paints text flat and loses a glass
 * letter's fill, edge and shadow. A picture is copied as it is, so the letter is drawn once per
 * letter and kind, in the page's font, onto a transparent canvas, and shown as an image.
 */

const SIDE = 256
const FONT = '"Geist Variable", Geist, ui-sans-serif, system-ui, sans-serif'
/** Weights in hundreds: every browser's canvas reads them. */
const WEIGHT = { glass: 500, solid: 600 } as const
/** The letter's size as a share of the tile. */
const SIZE = { glass: 0.42, solid: 0.54 } as const

export type LetterKind = keyof typeof WEIGHT

const cache = new Map<string, string>()
const waiting = new Map<string, Promise<string | null>>()

export const letterKey = (letter: string, kind: LetterKind) => `${kind}:${letter}`

/** The picture, if it is drawn already. */
export const letterImage = (letter: string, kind: LetterKind) => cache.get(letterKey(letter, kind)) ?? null

/** Draws the picture once the font is ready; null where a canvas or the font is not available. */
export function drawLetter(letter: string, kind: LetterKind): Promise<string | null> {
  const key = letterKey(letter, kind)
  const hit = cache.get(key)
  if (hit) return Promise.resolve(hit)
  const pending = waiting.get(key)
  if (pending) return pending
  const promise = (async () => {
    const px = Math.round(SIDE * SIZE[kind])
    const font = `${WEIGHT[kind]} ${px}px ${FONT}`
    try {
      await document.fonts.load(font, letter)
    } catch {
      return null
    }
    if (!document.fonts.check(font, letter)) return null
    const canvas = document.createElement('canvas')
    canvas.width = SIDE
    canvas.height = SIDE
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.font = font
    // A canvas that did not take the font would draw in its default: leave the letter as text.
    if (!ctx.font.includes('Geist')) return null
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${Math.round(px * -0.014 * 10) / 10}px`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    const metrics = ctx.measureText(letter)
    const ascent = metrics.actualBoundingBoxAscent
    const descent = metrics.actualBoundingBoxDescent
    // Centred on the ink, so a capital sits in the middle of the tile.
    const baseline = SIDE / 2 + (ascent - descent) / 2
    const top = baseline - ascent
    const bottom = baseline + descent
    if (kind === 'glass') {
      const unit = SIDE / 100
      const along = (from: number, to: number) => {
        const g = ctx.createLinearGradient(0, top, 0, bottom)
        g.addColorStop(from, 'rgb(255 255 255 / 1)')
        g.addColorStop(to, 'rgb(255 255 255 / 0.35)')
        return g
      }
      const fill = ctx.createLinearGradient(0, top, 0, bottom)
      fill.addColorStop(0.3, 'rgb(255 255 255 / 0.78)')
      fill.addColorStop(0.8, 'rgb(255 255 255 / 0.42)')
      ctx.save()
      ctx.shadowColor = 'rgb(0 0 0 / 0.28)'
      ctx.shadowOffsetY = 2.2 * unit
      ctx.shadowBlur = 4.4 * unit
      ctx.fillStyle = fill
      ctx.fillText(letter, SIDE / 2, baseline)
      ctx.restore()
      ctx.lineWidth = 0.9 * unit
      ctx.lineJoin = 'round'
      ctx.strokeStyle = along(0.25, 0.8)
      ctx.strokeText(letter, SIDE / 2, baseline)
    } else {
      ctx.fillStyle = '#fff'
      ctx.fillText(letter, SIDE / 2, baseline)
    }
    const url = canvas.toDataURL('image/png')
    cache.set(key, url)
    return url
  })()
  waiting.set(key, promise)
  void promise.finally(() => waiting.delete(key))
  return promise
}
