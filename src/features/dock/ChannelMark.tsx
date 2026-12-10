import { VolumeHighIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { KeyboardEvent, MouseEvent } from 'react'
import { Link } from 'react-router'
import type { Channel } from '@/api/types'

export const markFocus =
  'outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-offset-2 focus-visible:ring-offset-(--ts-bg)'

type Props = {
  channel: Pick<Channel, 'id' | 'name' | 'initials'>
  current?: boolean
  inCall?: boolean
  unread?: boolean
  /** Replaces the spoken name (the phone's mark opens the channel list instead). */
  label?: string
  onClick?: (event: MouseEvent<HTMLElement>) => void
  onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void
}

/** The mark's square: 40 px, the channel's initials, monochrome; current is lighter. */
export function markClass(current: boolean) {
  return `relative grid size-10 shrink-0 place-items-center rounded-[10px] border text-[13px] leading-none font-medium transition-colors duration-150 ${
    current
      ? 'border-white/[0.14] bg-[#232327] text-(--ts-text)'
      : 'border-white/[0.07] bg-[#141416] text-(--ts-text-2) hover:bg-[#1C1C1F] hover:text-(--ts-text)'
  }`
}

/**
 * One channel's mark: a 40 px rounded square with its initials, monochrome. Current: lighter.
 * Unread: the accent dot, the one accent here. In a call there: a small speaker badge.
 */
export function ChannelMark({
  channel,
  current = false,
  inCall = false,
  unread = false,
  label,
  onClick,
  onKeyDown,
}: Props) {
  const name =
    label ?? `${channel.name}${unread ? ', unread messages' : ''}${inCall ? ', you are in voice' : ''}`
  const className = `${markClass(current)} ${markFocus}`
  const content = (
    <>
      {channel.initials}
      {unread && (
        <span
          aria-hidden
          data-testid="unread-dot"
          className="absolute -top-[3px] -right-[3px] size-2.5 rounded-full border-2 border-(--ts-bg) bg-(--ts-accent)"
        />
      )}
      {inCall && (
        <span
          aria-hidden
          className="absolute -right-1.5 -bottom-1.5 grid size-[18px] place-items-center rounded-full border-2 border-(--ts-bg) bg-[#2A2A2F] text-(--ts-text)"
        >
          <HugeiconsIcon icon={VolumeHighIcon} size={10} strokeWidth={1.6} absoluteStrokeWidth />
        </span>
      )}
    </>
  )
  if (label !== undefined)
    return (
      <button type="button" aria-label={name} className={className} onClick={onClick}>
        {content}
      </button>
    )
  return (
    <Link
      to={`/c/${channel.id}`}
      aria-label={name}
      title={channel.name}
      aria-current={current ? 'page' : undefined}
      className={className}
      onClick={onClick}
      onKeyDown={onKeyDown}
      draggable={false}
    >
      {content}
    </Link>
  )
}
