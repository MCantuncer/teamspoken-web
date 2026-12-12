import type { CSSProperties } from 'react'
import type { Channel } from '@/api/types'
import { hueOf, portrait } from '@/lib/portrait/portrait'

type Props = {
  channel: Pick<Channel, 'id' | 'initials' | 'color'> & { iconUrl?: string | null }
  /** Pixels. */
  size: number
  /** A picked image not saved yet (Channel settings' preview): shown instead of the icon. */
  preview?: string | null
  className?: string
}

/**
 * A channel's tile: its own icon, or its own light. The light is an Aurora tile like a person's,
 * lit from the channel's colour, with its initials set as glass over it (two or three letters, so
 * a channel never reads as a person). The shape is a person's too: a rounded square, 30% corners.
 */
export function ChannelTile({ channel, size, preview, className = '' }: Props) {
  const image = preview ?? channel.iconUrl ?? null
  const letters = [...channel.initials].length
  const style = { width: size, height: size } as CSSProperties
  return (
    <span className={`ts-tile relative block shrink-0 ${className}`} style={style}>
      <img
        src={image ?? portrait(channel.id, hueOf(channel.color)).src}
        alt=""
        draggable={false}
        className="ts-face size-full object-cover"
      />
      {!image && (
        <span
          aria-hidden
          className={`ts-letter ${size >= 40 ? 'ts-letter-glass' : ''} ${letters > 2 ? 'ts-letters-3' : letters > 1 ? 'ts-letters-2' : ''}`}
        >
          {channel.initials}
        </span>
      )}
    </span>
  )
}
