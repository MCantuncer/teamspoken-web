import { HashtagIcon, PlusSignIcon, SquareLock01Icon, VolumeHighIcon } from '@hugeicons/core-free-icons'
import { useState } from 'react'
import { Link, useMatch, useNavigate } from 'react-router'
import {
  canManage,
  hasVoice,
  useChannel,
  useMe,
  useMemberMap,
  useRoomMutations,
  useRooms,
} from '@/api/queries'
import type { Member, Room } from '@/api/types'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { createDialogController } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import { Panel, rowClass, rowList } from '@/components/Panel'
import { JOIN_ON_ARRIVAL } from '@/features/stage/useJoinOnArrival'
import { useArrivals } from '@/lib/useArrivals'
import { useUnreadRooms } from '@/realtime/unread'
import { ChannelMenu } from './ChannelMenu'
import { NewRoomDialog } from './NewRoomDialog'
import { ToolRows } from './ToolRows'
import { useRoomVoice, type VoiceRow } from './useRoomVoice'
import { VoiceMemberState } from './VoiceMemberState'

/** The open channel: its name and menu, then its rooms, each with the people in its call. */
export function RoomSidebar({ channelId }: { channelId: string }) {
  const channel = useChannel(channelId)
  const me = useMe().data
  const { data: rooms = [] } = useRooms(channelId)
  const members = useMemberMap(channelId)
  const unread = useUnreadRooms()
  const openId = useMatch('/c/:channelId/r/:roomId')?.params.roomId
  const [addRoom] = useState(() => createDialogController())
  const { create } = useRoomMutations(channelId)
  const navigate = useNavigate()

  if (!channel || !me)
    return (
      <Panel label="Rooms" name="rooms" className="w-full">
        {null}
      </Panel>
    )

  return (
    <Panel as="nav" label={`${channel.name} rooms`} name="rooms" className="w-full">
      <header className="flex h-10 shrink-0 items-center justify-between gap-2">
        <h1 className="truncate text-[15px] font-medium">{channel.name}</h1>
        <ChannelMenu channel={channel} meId={me.id} />
      </header>
      <div className={`mt-2 ${rowList}`}>
        <ToolRows channel={channel} />
        <ul className="flex flex-col gap-2">
          {rooms.map((room) => (
            <RoomItem
              key={room.id}
              room={room}
              current={room.id === openId}
              unread={unread.has(room.id) && room.id !== openId}
              members={members}
              meId={me.id}
            />
          ))}
        </ul>
        {canManage(channel.role) && (
          <button
            type="button"
            onClick={() => void addRoom.open()}
            data-row
            className={`${rowClass} ${rooms.length ? 'mt-2' : ''} text-[13px] text-(--ts-text-3) hover:bg-(--ts-raised)/60 hover:text-(--ts-text-2)`}
          >
            <Icon icon={PlusSignIcon} size={14} />
            Add room
          </button>
        )}
      </div>
      <NewRoomDialog
        controller={addRoom}
        onSubmit={(room) =>
          create.mutate(room, {
            onSuccess: (room) => navigate(`/c/${channelId}/r/${room.id}`),
            onError: (error) => toast.error('Room not created', { description: error.message }),
          })
        }
      />
    </Panel>
  )
}

type ItemProps = { room: Room; current: boolean; unread: boolean; members: Map<string, Member>; meId: string }

function RoomItem({ room, current, unread, members, meId }: ItemProps) {
  const people = useRoomVoice(room, members, meId)
  const arrivals = useArrivals(people.map((row) => row.userId))
  return (
    <li>
      <RoomRow room={room} current={current} unread={unread} count={people.length} />
      {people.length > 0 && (
        <ul aria-label={`In voice in ${room.name}`}>
          {people.map((row) => (
            <VoiceMemberRow key={row.userId} row={row} entering={arrivals.has(row.userId)} />
          ))}
        </ul>
      )}
    </li>
  )
}

function RoomRow({
  room,
  current,
  unread,
  count,
}: {
  room: Room
  current: boolean
  unread: boolean
  count: number
}) {
  const voice = hasVoice(room)
  const label = `${room.name}${voice ? '' : ', chat only'}${unread ? ', unread messages' : ''}${room.chatEnabled ? '' : ', chat turned off by an admin'}`
  return (
    <Link
      to={`/c/${room.channelId}/r/${room.id}`}
      // A voice room's row joins its call too (see useJoinOnArrival).
      state={voice ? JOIN_ON_ARRIVAL : undefined}
      aria-current={current ? 'page' : undefined}
      aria-label={label}
      data-row
      className={`${rowClass} justify-between text-[15px] ${
        current
          ? 'bg-(--ts-raised) font-medium text-(--ts-text) shadow-[inset_0_1px_0_rgb(255_255_255/0.04)]'
          : unread
            ? 'text-(--ts-text) hover:bg-(--ts-raised)/60'
            : 'text-(--ts-text-2) hover:bg-(--ts-raised)/60'
      }`}
    >
      <span className="flex min-w-0 items-center gap-2">
        {/* What the room is: a call (a speaker) or chat only (Discord's #). */}
        <span
          aria-hidden
          className={`flex shrink-0 ${current ? 'text-(--ts-text-2)' : 'text-(--ts-text-3)'}`}
        >
          <Icon icon={voice ? VolumeHighIcon : HashtagIcon} size={16} />
        </span>
        <span className="truncate">{room.name}</span>
        {unread && (
          <span
            aria-hidden
            data-testid="room-unread"
            className="size-1.5 shrink-0 rounded-full bg-(--ts-accent)"
          />
        )}
      </span>
      <span className="flex items-center gap-2 text-(--ts-text-3)">
        {count > 0 && <span className="text-[13px] font-normal tabular-nums">{count}</span>}
        {!room.chatEnabled && (
          <span className="flex" aria-hidden>
            <Icon icon={SquareLock01Icon} size={14} />
          </span>
        )}
      </span>
    </Link>
  )
}

function VoiceMemberRow({ row, entering }: { row: VoiceRow; entering: boolean }) {
  return (
    <li className={entering ? 'ts-enter-row' : ''}>
      {/* The wrapper is what the row's opening animates; the row inside keeps its 32 px: closer
          together than the 40 px rooms, so the people read as belonging to the room above. */}
      <div>
        <div className="flex h-8 items-center gap-3 pr-3 pl-6">
          <Face userId={row.userId} name={row.name} size={24} speaking={row.speaking} />
          <span
            className={`truncate text-[13px] ${row.speaking ? 'text-(--ts-text)' : 'text-(--ts-text-2)'}`}
          >
            {row.name}
          </span>
          <VoiceMemberState row={row} />
        </div>
      </div>
    </li>
  )
}
