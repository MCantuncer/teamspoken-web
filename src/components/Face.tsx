import type { CSSProperties } from 'react'
import { portrait } from '@/lib/portrait/portrait'

/** The CSS variable the voice session writes a person's live audio level (0–1) to. */
export const levelVar = (userId: string) => `--ts-lvl-${userId.replace(/[^A-Za-z0-9_-]/g, '_')}`

type Props = {
  userId: string
  /** The user's API colour: only the soft hue behind the portrait. */
  color?: string
  /** Pixels, or any CSS length (the stage's portraits grow with the stage). */
  size: number | string
  speaking?: boolean
  /** The stage's large portraits wear a wider ring. */
  ring?: 'sm' | 'lg'
  className?: string
}

/** A person's portrait on their own soft hue; the accent ring breathes around a speaker. */
export function Face({ userId, color, size, speaking = false, ring = 'sm', className = '' }: Props) {
  const { src, background } = portrait(userId, color)
  const style = { width: size, height: size, '--ts-level': `var(${levelVar(userId)}, 1)` } as CSSProperties
  return (
    <span className={`relative block shrink-0 rounded-full ${className}`} style={style}>
      <img
        src={src}
        alt=""
        draggable={false}
        className="ts-face size-full rounded-full"
        style={{ background }}
      />
      {speaking && <span className={ring === 'lg' ? 'ts-ring ts-ring-lg' : 'ts-ring'} aria-hidden />}
      {speaking && <span className="sr-only">, speaking</span>}
    </span>
  )
}
