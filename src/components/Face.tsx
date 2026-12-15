import { type CSSProperties, useEffect, useState } from 'react'
import { type Look, useLook } from '@/api/looks'
import { drawLetter, letterImage } from '@/lib/portrait/letter'
import { initialOf, portrait, seedOf } from '@/lib/portrait/portrait'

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
  /**
   * Their photo and tile seed, when the caller has them (Settings' preview, the Admin page, which
   * sees people it shares no channel with). Otherwise they come from what the app knows.
   */
  look?: Look
  className?: string
}

/** Below this many pixels the glass letter would blur into the tile: it is set solid instead. */
const GLASS_FROM = 40

/**
 * A person's portrait: their photo, or their own light (see `portrait.ts`) with the first letter of
 * their name set as a pane of glass, lit along its top edge. Either way a rounded square with 22%
 * corners; the accent ring breathes around a speaker and follows them. A photo that cannot be
 * loaded (taken down a moment ago) falls back to the light.
 *
 * The letter is a picture drawn in the page's font (see `letter.ts`): the glass kit copies the page
 * into a picture for its effects (the Join voice ring while a call joins), and a picture is copied
 * as it is, where text loses its glass and an inline SVG loses the page's fonts. Until the picture
 * is drawn, the letter is plain text in the same font.
 */
export function Face({ userId, name, size, speaking = false, ring = 'sm', look, className = '' }: Props) {
  const known = useLook(userId)
  const { photo, seed } = look ?? known
  const [broken, setBroken] = useState<string | null>(null)
  const showPhoto = photo !== null && photo !== broken
  const { src } = portrait(seedOf(userId, seed))
  const letter = showPhoto ? '' : initialOf(name)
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
    <span data-face={userId} className={`ts-tile relative block shrink-0 ${className}`} style={style}>
      {showPhoto ? (
        <img
          src={photo}
          alt=""
          draggable={false}
          decoding="async"
          className="ts-face ts-photo size-full object-cover"
          onError={() => setBroken(photo)}
        />
      ) : (
        <img src={src} alt="" draggable={false} className="ts-face size-full" />
      )}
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
