import { type CSSProperties, useId } from 'react'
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
 */
export function Face({ userId, name, size, speaking = false, ring = 'sm', className = '' }: Props) {
  const { src } = portrait(userId)
  const id = useId().replace(/:/g, '')
  const letter = initialOf(name)
  const glass = typeof size !== 'number' || size >= GLASS_FROM
  const style = { width: size, height: size, '--ts-level': `var(${levelVar(userId)}, 1)` } as CSSProperties
  return (
    <span className={`ts-tile relative block shrink-0 ${className}`} style={style}>
      <img src={src} alt="" draggable={false} className="ts-face size-full" />
      {letter && (
        <svg
          aria-hidden
          viewBox="0 0 100 100"
          className="pointer-events-none absolute inset-0 size-full select-none"
        >
          {glass && (
            <defs>
              <linearGradient id={`${id}f`} x1="0" y1="0" x2="0" y2="1">
                <stop offset=".3" stopColor="#fff" stopOpacity=".78" />
                <stop offset=".8" stopColor="#fff" stopOpacity=".42" />
              </linearGradient>
              <linearGradient id={`${id}e`} x1="0" y1="0" x2="0" y2="1">
                <stop offset=".25" stopColor="#fff" stopOpacity="1" />
                <stop offset=".8" stopColor="#fff" stopOpacity=".35" />
              </linearGradient>
              <filter id={`${id}s`} x="-30%" y="-30%" width="160%" height="160%">
                <feDropShadow dx="0" dy="2.2" stdDeviation="2.2" floodColor="#000" floodOpacity=".28" />
              </filter>
            </defs>
          )}
          <text
            x="50"
            y="50"
            dy=".36em"
            textAnchor="middle"
            style={{ fontFamily: 'var(--font-sans)' }}
            fontWeight={glass ? 560 : 640}
            fontSize={glass ? 42 : 54}
            letterSpacing={-1.4}
            fill={glass ? `url(#${id}f)` : '#fff'}
            stroke={glass ? `url(#${id}e)` : undefined}
            strokeWidth={glass ? 0.9 : undefined}
            filter={glass ? `url(#${id}s)` : undefined}
          >
            {letter}
          </text>
        </svg>
      )}
      {speaking && <span className={ring === 'lg' ? 'ts-ring ts-ring-lg' : 'ts-ring'} aria-hidden />}
      {speaking && <span className="sr-only">, speaking</span>}
    </span>
  )
}
