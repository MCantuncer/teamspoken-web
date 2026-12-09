import { PlusSignIcon, VolumeHighIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { CSSProperties, ReactNode } from 'react'

/**
 * The channel dock both Round 4 concepts share: the channels you have joined, as quiet
 * monochrome marks on the bare canvas. It is not a panel and it carries no glass.
 *
 * - Current channel: a lighter mark and a 3 px bar in primary text on the dock's leading edge.
 *   No accent, because the accent is kept for speaking, live, the action button, focus and unread.
 * - Unread: the accent dot, the one accent use here.
 * - In a call there: a small speaker badge on the mark's corner, in neutral text.
 * - `tinted` (opt-in): each mark takes its channel's own muted hue, low in saturation, so the
 *   channels tell apart at a glance and still read as one quiet column. Never the accent's hue.
 */

/** `hue`: the channel's own hue in degrees, used only when the dock is `tinted`. */
export type Channel = { id: string; name: string; initials: string; unread?: boolean; hue?: number }

export const channels: Channel[] = [
  { id: 'friday', name: 'Friday crew', initials: 'FC', hue: 24 },
  { id: 'work', name: 'Work friends', initials: 'WF', unread: true, hue: 222 },
  { id: 'uni', name: 'Uni', initials: 'U', hue: 282 },
  { id: 'climbing', name: 'Climbing', initials: 'C', hue: 96 },
]

/** A tinted mark's colours, from its hue: a dark well, a hairline and a light ink of the same hue. */
function tintOf(hue: number, current: boolean): CSSProperties {
  return {
    background: current
      ? `linear-gradient(180deg, hsl(${hue} 22% 24%), hsl(${hue} 18% 18%))`
      : `linear-gradient(180deg, hsl(${hue} 16% 17%), hsl(${hue} 14% 13%))`,
    borderColor: current ? `hsl(${hue} 30% 46% / 0.55)` : `hsl(${hue} 24% 40% / 0.3)`,
    color: current ? `hsl(${hue} 40% 90%)` : `hsl(${hue} 22% 72%)`,
    boxShadow: current
      ? 'inset 0 1px 0 rgb(255 255 255 / 0.08), 0 6px 16px -8px rgb(0 0 0 / 0.8)'
      : 'inset 0 1px 0 rgb(255 255 255 / 0.04)',
  }
}

const focus =
  'outline-none focus-visible:ring-2 focus-visible:ring-[#4FE3C1] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0B0C]'

/** One channel's mark: a 40 px rounded square with its initials. */
export function ChannelMark({
  channel,
  current = false,
  inCall = false,
  unread = channel.unread ?? false,
  label,
  tinted = false,
}: {
  channel: Channel
  current?: boolean
  inCall?: boolean
  unread?: boolean
  label?: string
  tinted?: boolean
}) {
  const tint = tinted && channel.hue !== undefined ? tintOf(channel.hue, current) : undefined
  const name =
    label ?? `${channel.name}${unread ? ', unread messages' : ''}${inCall ? ', you are in voice' : ''}`
  return (
    <a
      href={`#${channel.id}`}
      aria-label={name}
      title={channel.name}
      aria-current={current ? 'page' : undefined}
      style={tint}
      className={`relative grid size-10 shrink-0 place-items-center rounded-[10px] border text-[13px] leading-none font-medium transition-[color,background-color,filter] duration-150 ${focus} ${
        tint
          ? 'hover:brightness-125'
          : current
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
 * with the channel name beside it. `tinted` gives each mark its channel's hue; `avatar` replaces
 * the profile button's initial with a face (an image URL).
 */
export function ChannelDock({
  currentId = 'friday',
  inCallId,
  top = 12,
  bottom = 12,
  tinted = false,
  avatar,
}: {
  currentId?: string
  inCallId?: string
  top?: number
  bottom?: number
  tinted?: boolean
  avatar?: string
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
              <ChannelMark
                channel={channel}
                current={current}
                inCall={channel.id === inCallId}
                tinted={tinted}
              />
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
        className={`mt-auto grid size-8 place-items-center overflow-hidden rounded-full border border-white/[0.07] bg-white/[0.06] text-[13px] leading-none font-medium text-[#A1A1A8] hover:text-[#EDEDEF] ${focus}`}
      >
        {avatar ? <ProfileFace src={avatar} /> : 'A'}
      </button>
    </nav>
  )
}

function ProfileFace({ src }: { src: string }): ReactNode {
  return <img src={src} alt="" draggable={false} className="size-full object-cover" />
}
