import { type CSSProperties, useEffect, useState } from 'react'
import { drawLetter, letterImage } from '@/lib/portrait/letter'
import { initialOf, portrait } from '@/lib/portrait/portrait'

/** The CSS variable the voice session writes a person's live audio level (0–1) to. */
export const levelVar = (userId: string) => `--ts-lvl-${userId.replace(/[^A-Za-z0-9_-]/g, '_')}`

type Props = {
  userId: string
  /** Their name: the tile carries its first letter. */
  name?: string
  /** Pixels, or any CSS length (the stage's portraits grow with the stage). */
  size: number | string
  speaking?: boolean
  /** The stage's large portraits wear a wider ring. */
  ring?: 'sm' | 'lg'
  className?: string
}

/** Below this many pixels the glass letter would blur into the tile: it is set solid instead. */
const GLASS_FROM = 40

/**
 * A person's portrait: their own light (see `portrait.ts`) on a rounded square, with the first
 * letter of their name set as a pane of glass, lit along its top edge. The accent ring breathes
 * around a speaker and follows the tile's corners.
 *
 * The letter is a picture drawn in the page's font (see `letter.ts`): the glass kit copies the page
 * into a picture for its effects (the Join voice ring while a call joins), and a picture is copied
 * as it is, where text loses its glass and an inline SVG loses the page's fonts. Until the picture
 * is drawn, the letter is plain text in the same font.
 */
export function Face({ userId, name, size, speaking = false, ring = 'sm', className = '' }: Props) {
  const { src } = portrait(userId)
  const letter = initialOf(name)
  const glass = typeof size !== 'number' || size >= GLASS_FROM
  const kind = glass ? 'glass' : 'solid'
  const image = useLetterImage(letter, kind)
  const side = typeof size === 'number' ? `${size}px` : size
  const style = {
    width: size,
    height: size,
    '--ts-tile': side,
    '--ts-level': `var(${levelVar(userId)}, 1)`,
  } as CSSProperties
  return (
    <span className={`ts-tile relative block shrink-0 ${className}`} style={style}>
      <img src={src} alt="" draggable={false} className="ts-face size-full" />
      {letter &&
        (image ? (
          <img src={image} alt="" draggable={false} className="ts-letter-image" />
        ) : (
          <span aria-hidden className={`ts-letter ${glass ? 'ts-letter-glass' : ''}`}>
            {letter}
          </span>
        ))}
      {speaking && <span className={ring === 'lg' ? 'ts-ring ts-ring-lg' : 'ts-ring'} aria-hidden />}
      {speaking && <span className="sr-only">, speaking</span>}
    </span>
  )
}

/** The letter's picture: at once when it is drawn already, else once the font has loaded. */
function useLetterImage(letter: string, kind: 'glass' | 'solid') {
  const [image, setImage] = useState(() => (letter ? letterImage(letter, kind) : null))
  useEffect(() => {
    if (!letter) return setImage(null)
    const ready = letterImage(letter, kind)
    if (ready) return setImage(ready)
    setImage(null)
    let live = true
    void drawLetter(letter, kind).then((url) => {
      if (live) setImage(url)
    })
    return () => {
      live = false
    }
  }, [letter, kind])
  return image
}
