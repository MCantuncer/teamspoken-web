import type { CSSProperties } from 'react'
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
 * The letter is HTML text, not SVG: the glass kit copies the page into a picture for its effects
 * (the Join voice droplet while it joins), and an SVG copied that way loses the page's fonts.
 */
export function Face({ userId, name, size, speaking = false, ring = 'sm', className = '' }: Props) {
  const { src } = portrait(userId)
  const letter = initialOf(name)
  const glass = typeof size !== 'number' || size >= GLASS_FROM
  const style = { width: size, height: size, '--ts-level': `var(${levelVar(userId)}, 1)` } as CSSProperties
  return (
    <span className={`ts-tile relative block shrink-0 ${className}`} style={style}>
      <img src={src} alt="" draggable={false} className="ts-face size-full" />
      {letter && (
        <span aria-hidden className={`ts-letter ${glass ? 'ts-letter-glass' : ''}`}>
          {letter}
        </span>
      )}
      {speaking && <span className={ring === 'lg' ? 'ts-ring ts-ring-lg' : 'ts-ring'} aria-hidden />}
      {speaking && <span className="sr-only">, speaking</span>}
    </span>
  )
}
