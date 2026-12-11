import { HashtagIcon, VolumeHighIcon } from '@hugeicons/core-free-icons'
import { useQueryClient } from '@tanstack/react-query'
import { type KeyboardEvent, useId, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { hasVoice, keys, useChannels } from '@/api/queries'
import type { Room } from '@/api/types'
import { DialogContent, DialogDescription, DialogTitle, fieldClass } from '@/components/Dialog'
import { Icon } from '@/components/Icon'
import { GlassDialog } from '@/components/liquid-glass/glass-dialog'
import type { DialogController } from '@/lib/dialog'
import { useUnreadRooms } from '@/realtime/unread'
import { type Destination, rankDestinations } from './rank'

/**
 * Ctrl+K (⌘K on a Mac), or the dock's search mark: type part of a room's or channel's name and
 * press Enter to go there. Arrows move, Escape closes. With nothing typed, unread rooms come first.
 */
export function QuickSwitcher({ controller }: { controller: DialogController }) {
  // A fresh field each time it opens.
  const [key, setKey] = useState(0)
  return (
    <GlassDialog controller={controller} onOpenChange={(open) => open && setKey((k) => k + 1)}>
      <DialogContent>
        <DialogTitle>Go to a room</DialogTitle>
        <DialogDescription>Type part of a room’s or a channel’s name.</DialogDescription>
        <Finder key={key} onGo={() => controller.close()} />
      </DialogContent>
    </GlassDialog>
  )
}

function Finder({ onGo }: { onGo: () => void }) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const listId = useId()
  const navigate = useNavigate()
  const destinations = useDestinations()
  const matches = useMemo(() => rankDestinations(destinations, query), [destinations, query])
  const current = Math.min(active, Math.max(0, matches.length - 1))

  const go = (destination: Destination | undefined) => {
    if (!destination) return
    onGo()
    navigate(`/c/${destination.channelId}/r/${destination.roomId}`)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || !matches.length) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const by = event.key === 'ArrowDown' ? 1 : -1
      setActive((current + by + matches.length) % matches.length)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      go(matches[current])
    }
  }
  const optionId = (index: number) => `${listId}-${index}`

  return (
    <div className="flex flex-col gap-2">
      <input
        role="combobox"
        aria-label="Room or channel name"
        aria-expanded
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={matches.length ? optionId(current) : undefined}
        placeholder="Room or channel name"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value)
          setActive(0)
        }}
        onKeyDown={onKeyDown}
        autoComplete="off"
        spellCheck={false}
        className={fieldClass}
      />
      <div id={listId} role="listbox" aria-label="Rooms" className="flex max-h-80 flex-col overflow-y-auto">
        {matches.map((destination, index) => (
          // biome-ignore lint/a11y/useKeyWithClickEvents: the field keeps focus; its keys move and pick.
          <div
            key={destination.roomId}
            id={optionId(index)}
            role="option"
            tabIndex={-1}
            aria-selected={index === current}
            onPointerDown={(event) => event.preventDefault()}
            onPointerMove={(event) => event.pointerType === 'mouse' && index !== current && setActive(index)}
            onClick={() => go(destination)}
            className="ts-row flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full px-4 select-none aria-selected:bg-white/[0.07]"
          >
            <span aria-hidden className="flex shrink-0 text-(--ts-text-3)">
              <Icon icon={destination.voice ? VolumeHighIcon : HashtagIcon} size={16} />
            </span>
            <span
              className={`truncate text-[15px] ${destination.unread ? 'text-(--ts-text)' : 'text-(--ts-text-2)'}`}
            >
              {destination.roomName}
            </span>
            {destination.unread && (
              <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-(--ts-accent)" />
            )}
            <span className="ml-auto shrink-0 truncate pl-3 text-[13px] text-(--ts-text-3)">
              <span className="sr-only">in </span>
              {destination.channelName}
              {destination.unread && <span className="sr-only">, unread messages</span>}
            </span>
          </div>
        ))}
        {!matches.length && (
          <p className="flex h-10 items-center px-4 text-[13px] text-(--ts-text-3)">No room by that name</p>
        )}
      </div>
    </div>
  )
}

/** Every room of every channel, in the dock's order and then each channel's own. */
function useDestinations(): Destination[] {
  const { data: channels = [] } = useChannels()
  const client = useQueryClient()
  const unread = useUnreadRooms()
  return channels.flatMap((channel) =>
    (client.getQueryData<Room[]>(keys.rooms(channel.id)) ?? []).map((room) => ({
      roomId: room.id,
      channelId: channel.id,
      roomName: room.name,
      channelName: channel.name,
      voice: hasVoice(room),
      unread: unread.has(room.id),
    })),
  )
}
