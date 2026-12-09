import { PlusSignIcon, VolumeHighIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { portrait } from './avatars'

/**
 * A copy of shared/ChannelDock for Direction A: the profile button at the foot shows Alex's
 * portrait instead of an initial.
 *
 * The channel dock both Round 4 concepts share: the channels you have joined, as quiet
 * monochrome marks on the bare canvas. It is not a panel and it carries no glass.
 *
 * - Current channel: a lighter mark and a 3 px bar in primary text on the dock's leading edge.
 *   No accent, because the accent is kept for speaking, live, the action button, focus and unread.
 * - Unread: the accent dot, the one accent use here.
 * - In a call there: a small speaker badge on the mark's corner, in neutral text.
 */

export type Channel = { id: string; name: string; initials: string; unread?: boolean }

export const channels: Channel[] = [
  { id: 'friday', name: 'Friday crew', initials: 'FC' },
  { id: 'work', name: 'Work friends', initials: 'WF', unread: true },
  { id: 'uni', name: 'Uni', initials: 'U' },
  { id: 'climbing', name: 'Climbing', initials: 'C' },
]

const focus =
  'outline-none focus-visible:ring-2 focus-visible:ring-[#4FE3C1] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0B0C]'

/** One channel's mark: a 40 px rounded square with its initials. */
export function ChannelMark({
  channel,
  current = false,
  inCall = false,
  unread = channel.unread ?? false,
  label,
}: {
  channel: Channel
  current?: boolean
  inCall?: boolean
  unread?: boolean
  label?: string
}) {
  const name =
    label ?? `${channel.name}${unread ? ', unread messages' : ''}${inCall ? ', you are in voice' : ''}`
  return (
    <a
      href={`#${channel.id}`}
      aria-label={name}
      title={channel.name}
      aria-current={current ? 'page' : undefined}
      className={`relative grid size-10 shrink-0 place-items-center rounded-[10px] border text-[13px] leading-none font-medium transition-colors duration-150 ${focus} ${
        current
          ? 'border-white/[0.14] bg-[#232327] text-[#EDEDEF]'
          : 'border-white/[0.07] bg-[#141416] text-[#A1A1A8] hover:bg-[#1C1C1F] hover:text-[#EDEDEF]'
      }`}
    >
      {channel.initials}
      {unread && (
        <span
          aria-hidden
          className="absolute -top-[3px] -right-[3px] size-2.5 rounded-full border-2 border-[#0B0B0C] bg-[#4FE3C1]"
        />
      )}
      {inCall && (
        <span
          aria-hidden
          className="absolute -right-1.5 -bottom-1.5 grid size-[18px] place-items-center rounded-full border-2 border-[#0B0B0C] bg-[#2A2A2F] text-[#EDEDEF]"
        >
          <HugeiconsIcon icon={VolumeHighIcon} size={10} strokeWidth={1.6} absoluteStrokeWidth />
        </span>
      )}
    </a>
  )
}

/**
 * The dock: a 64 px column, full height. `top` sets where the first mark starts so it lines up
 * with the channel name beside it.
 */
export function ChannelDock({
  currentId = 'friday',
  inCallId,
  top = 12,
  bottom = 12,
}: {
  currentId?: string
  inCallId?: string
  top?: number
  bottom?: number
}) {
  return (
    <nav
      aria-label="Channels"
      className="flex h-full w-16 shrink-0 flex-col items-center"
      style={{ paddingTop: top, paddingBottom: bottom }}
    >
      <ul className="flex w-full flex-col items-center gap-3">
        {channels.map((channel) => {
          const current = channel.id === currentId
          return (
            <li key={channel.id} className="relative flex w-full justify-center">
              {current && (
                <span
                  aria-hidden
                  className="absolute top-1/2 left-0 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-[#EDEDEF]"
                />
              )}
              <ChannelMark channel={channel} current={current} inCall={channel.id === inCallId} />
            </li>
          )
        })}
      </ul>
      <span aria-hidden className="my-3 h-px w-6 bg-white/[0.07]" />
      <button
        type="button"
        aria-label="Create or join a channel"
        title="Create or join a channel"
        className={`grid size-10 place-items-center rounded-[10px] border border-white/[0.07] text-[#85858D] transition-colors duration-150 hover:bg-[#1C1C1F] hover:text-[#EDEDEF] ${focus}`}
      >
        <HugeiconsIcon icon={PlusSignIcon} size={16} strokeWidth={1.2} absoluteStrokeWidth />
      </button>
      <button
        type="button"
        aria-label="Alex, profile and settings"
        title="Profile and settings"
        className={`r3a-face mt-auto size-8 overflow-hidden rounded-full ${focus}`}
        style={{ background: portrait('alex').background }}
      >
        <img src={portrait('alex').src} alt="" className="size-full" draggable={false} />
      </button>
    </nav>
  )
}
