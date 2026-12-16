import { PlusSignIcon, Search01Icon } from '@hugeicons/core-free-icons'
import { type DragEvent, type KeyboardEvent, useState } from 'react'
import { useMatch } from 'react-router'
import { useChannelMutations, useChannels, useMe } from '@/api/queries'
import { Icon } from '@/components/Icon'
import { ContextMenu } from '@/components/Menu'
import { useChannelActions } from '@/features/channel/ChannelMenu'
import { DayTile } from '@/features/day/DayTile'
import { InboxBell } from '@/features/inbox/InboxHost'
import { useShell } from '@/features/shell/shellContext'
import { isMac } from '@/features/switcher/useNavigationKeys'
import { useVoice } from '@/features/voice/useVoice'
import { ChannelMark, markFocus } from './ChannelMark'
import { ProfileButton } from './ProfileButton'
import { useUnreadChannels } from './useChannelStatus'

/** Moves `id` to `to`'s place in `ids`. */
function move(ids: string[], id: string, to: number) {
  const rest = ids.filter((other) => other !== id)
  rest.splice(Math.max(0, Math.min(to, rest.length)), 0, id)
  return rest
}

/**
 * The channel dock: the channels I have joined, in my order, as quiet monochrome marks on the
 * bare canvas. It is not a panel and carries no glass. Drag a mark (or Alt + Arrow keys) to
 * reorder; the order is saved to my account.
 */
export function ChannelDock({ currentId, onInbox }: { currentId?: string; onInbox?: () => void }) {
  const { data: channels = [] } = useChannels()
  const me = useMe().data
  const voice = useVoice()
  const { unreadChannels } = useUnreadChannels()
  const { reorder } = useChannelMutations()
  const shell = useShell()
  const { actionsFor, dialogs } = useChannelActions(me?.id)
  const dayCurrent = !!useMatch('/day')
  const [dragging, setDragging] = useState<string | null>(null)
  const [over, setOver] = useState<number | null>(null)

  const ids = channels.map((channel) => channel.id)
  const save = (next: string[]) => {
    if (next.join() !== ids.join()) reorder.mutate(next)
  }

  const onKeyDown = (id: string, index: number) => (event: KeyboardEvent<HTMLElement>) => {
    if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return
    event.preventDefault()
    save(move(ids, id, index + (event.key === 'ArrowUp' ? -1 : 1)))
  }

  const onDrop = (event: DragEvent) => {
    event.preventDefault()
    if (dragging && over !== null) {
      const from = ids.indexOf(dragging)
      save(move(ids, dragging, over > from ? over - 1 : over))
    }
    setDragging(null)
    setOver(null)
  }

  return (
    <nav
      aria-label="Channels"
      // 16 px in from the canvas edge; 17 at the bottom (16 and the panels' 1 px border) so the
      // profile button centres on the composer beside it, as the first mark does on the titles.
      className="flex h-full w-16 shrink-0 flex-col items-center pt-4 pb-[17px]"
    >
      <ul
        className="flex w-full flex-col items-center gap-3"
        aria-describedby="dock-hint"
        onDragOver={(event) => event.preventDefault()}
        onDrop={onDrop}
      >
        {channels.map((channel, index) => {
          const current = channel.id === currentId
          return (
            <li
              key={channel.id}
              draggable
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = 'move'
                event.dataTransfer.setData('text/plain', channel.id)
                setDragging(channel.id)
              }}
              onDragEnd={() => {
                setDragging(null)
                setOver(null)
              }}
              onDragOver={(event) => {
                event.preventDefault()
                const box = event.currentTarget.getBoundingClientRect()
                setOver(event.clientY < box.top + box.height / 2 ? index : index + 1)
              }}
              className={`relative flex w-full justify-center transition-opacity duration-150 ${
                dragging === channel.id ? 'opacity-40' : ''
              }`}
            >
              {/* Where the dragged mark will land. */}
              {dragging && over === index && (
                <span aria-hidden className="absolute -top-2 h-0.5 w-8 rounded-full bg-(--ts-text-2)" />
              )}
              {dragging && over === index + 1 && index === channels.length - 1 && (
                <span aria-hidden className="absolute -bottom-2 h-0.5 w-8 rounded-full bg-(--ts-text-2)" />
              )}
              {current && (
                <span
                  aria-hidden
                  className="absolute top-1/2 left-0 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-(--ts-text)"
                />
              )}
              {/* A right-click on the mark offers what the channel's "…" does. */}
              <ContextMenu actions={actionsFor(channel)}>
                <ChannelMark
                  channel={channel}
                  current={current}
                  unread={unreadChannels.has(channel.id) && !current}
                  inCall={voice.status !== 'idle' && voice.channelId === channel.id}
                  onKeyDown={onKeyDown(channel.id, index)}
                />
              </ContextMenu>
            </li>
          )
        })}
      </ul>
      <span id="dock-hint" className="sr-only">
        Press Alt with the up or down arrow to move a channel.
      </span>
      {channels.length > 0 && <span aria-hidden className="my-3 h-px w-6 bg-white/[0.07]" />}
      {channels.some((channel) => channel.calendarEnabled) && (
        <div className="relative mb-3 flex w-full justify-center">
          {dayCurrent && (
            <span
              aria-hidden
              className="absolute top-1/2 left-0 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-(--ts-text)"
            />
          )}
          <DayTile onOpen={onInbox} />
        </div>
      )}
      <button
        type="button"
        aria-label="Create or join a channel"
        title="Create or join a channel"
        onClick={shell.openAddChannel}
        className={`grid size-10 place-items-center rounded-[8.8px] border border-white/[0.07] text-(--ts-text-3) transition-colors duration-150 hover:bg-[#1C1C1F] hover:text-(--ts-text) ${markFocus}`}
      >
        <Icon icon={PlusSignIcon} />
      </button>
      {channels.length > 0 && (
        <button
          type="button"
          aria-label="Go to a room"
          aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}
          title={`Go to a room (${isMac ? '⌘K' : 'Ctrl+K'})`}
          onClick={shell.openSwitcher}
          className={`mt-3 grid size-10 place-items-center rounded-[8.8px] border border-white/[0.07] text-(--ts-text-3) transition-colors duration-150 hover:bg-[#1C1C1F] hover:text-(--ts-text) ${markFocus}`}
        >
          <Icon icon={Search01Icon} />
        </button>
      )}
      {channels.length > 0 && <InboxBell onOpen={onInbox} />}
      {me && <ProfileButton me={me} />}
      {dialogs}
    </nav>
  )
}
