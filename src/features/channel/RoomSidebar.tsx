import {
  Calendar03Icon,
  HashtagIcon,
  PlusSignIcon,
  SquareLock01Icon,
  VolumeHighIcon,
} from '@hugeicons/core-free-icons'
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
import type { Member, MyChannel, Room } from '@/api/types'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { createDialogController } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import { ContextMenu, type MenuAction, MoreMenu } from '@/components/Menu'
import { Panel, rowClass, rowList } from '@/components/Panel'
import { meetingGate, meetingTag, useClock } from '@/features/calendar/meetingRoom'
import { useRoomActions } from '@/features/chat/RoomMenu'
import { JOIN_ON_ARRIVAL } from '@/features/stage/useJoinOnArrival'
import { useArrivals } from '@/lib/useArrivals'
import { useUnreadRooms } from '@/realtime/unread'
import { useChannelActions } from './ChannelMenu'
import { NewRoomDialog } from './NewRoomDialog'
import { ToolRows } from './ToolRows'
import { useRoomVoice, type VoiceRow } from './useRoomVoice'
import { VoiceMemberState } from './VoiceMemberState'

/** The open channel: its name and menu, then its rooms, each with the people in its call. */
export function RoomSidebar({ channelId }: { channelId: string }) {
  const channel = useChannel(channelId)
  const me = useMe().data
  if (!channel || !me)
    return (
      <Panel label="Rooms" name="rooms" className="w-full">
        {null}
      </Panel>
    )
  return <ChannelRooms channel={channel} meId={me.id} />
}

/**
 * Right-click a room's row for what the room's "…" offers (owner and admins), and the channel's
 * name for what the channel's "…" offers.
 */
function ChannelRooms({ channel, meId }: { channel: MyChannel; meId: string }) {
  const channelId = channel.id
  const { data: rooms = [] } = useRooms(channelId)
  const members = useMemberMap(channelId)
  const unread = useUnreadRooms()
  const openId = useMatch('/c/:channelId/r/:roomId')?.params.roomId
  const [addRoom] = useState(() => createDialogController())
  const { create } = useRoomMutations(channelId)
  const navigate = useNavigate()
  // A meeting's one-time room stands above the channel's own rooms, soonest first.
  const meetings = rooms
    .filter((room) => room.meeting)
    .sort((a, b) => (a.meeting?.startsAt ?? '').localeCompare(b.meeting?.startsAt ?? ''))
  const channelRooms = rooms.filter((room) => !room.meeting)
  const roomActions = useRoomActions(channel)
  const channelActions = useChannelActions(meId)

  return (
    <Panel as="nav" label={`${channel.name} rooms`} name="rooms" className="w-full">
      <ContextMenu actions={channelActions.actionsFor(channel)} className="shrink-0">
        <header className="flex h-10 shrink-0 items-center justify-between gap-2">
          <h1 className="truncate text-[15px] font-medium">{channel.name}</h1>
          <MoreMenu label="Channel options" actions={channelActions.actionsFor(channel)} className="-mr-3" />
        </header>
      </ContextMenu>
      <div className={`mt-2 ${rowList}`}>
        <ToolRows channel={channel} />
        {meetings.length > 0 && (
          <div className="mb-2 flex flex-col">
            <ul className="flex flex-col gap-2" aria-label="Meetings">
              {meetings.map((room) => (
                <RoomItem
                  key={room.id}
                  room={room}
                  current={room.id === openId}
                  unread={unread.has(room.id) && room.id !== openId}
                  members={members}
                  meId={meId}
                  actions={roomActions.actionsFor(room)}
                />
              ))}
            </ul>
            <div aria-hidden className="mx-3 mt-2 h-px bg-(--ts-line)" />
          </div>
        )}
        <ul className="flex flex-col gap-2">
          {channelRooms.map((room) => (
            <RoomItem
              key={room.id}
              room={room}
              current={room.id === openId}
              unread={unread.has(room.id) && room.id !== openId}
              members={members}
              meId={meId}
              actions={roomActions.actionsFor(room)}
            />
          ))}
        </ul>
        {canManage(channel.role) && (
          <button
            type="button"
            onClick={() => void addRoom.open()}
            data-row
            className={`${rowClass} ${channelRooms.length ? 'mt-2' : ''} text-[13px] text-(--ts-text-3) hover:bg-(--ts-raised)/60 hover:text-(--ts-text-2)`}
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
      {roomActions.dialogs}
      {channelActions.dialogs}
    </Panel>
  )
}

type ItemProps = {
  room: Room
  current: boolean
  unread: boolean
  members: Map<string, Member>
  meId: string
  actions: (MenuAction | null)[]
}

function RoomItem({ room, current, unread, members, meId, actions }: ItemProps) {
  const people = useRoomVoice(room, members, meId)
  const arrivals = useArrivals(people.map((row) => row.userId))
  return (
    <li>
      {room.meeting ? (
        <MeetingRow room={room} current={current} unread={unread} meId={meId} />
      ) : (
        // While its menu shows, the row stays lit as under the pointer.
        <ContextMenu actions={actions} className="[&[data-open]>a:not([aria-current])]:bg-(--ts-raised)/60">
          <RoomRow room={room} current={current} unread={unread} count={people.length} />
        </ContextMenu>
      )}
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

/**
 * A meeting's one-time room: its title, then when it starts ("in 12 min", mint from 5 minutes out)
 * or that it is live. Someone not invited sees a lock and no unread dot: its chat is not theirs.
 */
function MeetingRow({
  room,
  current,
  unread,
  meId,
}: {
  room: Room
  current: boolean
  unread: boolean
  meId: string
}) {
  const now = useClock(true, 15_000)
  const gate = meetingGate(room, meId, now)
  if (gate.kind === 'none') return null
  const tag = meetingTag(gate.meeting, now)
  const locked = gate.kind === 'locked'
  const lit = !locked && (tag.live || tag.soon)
  const label = `${room.name}, meeting ${tag.live ? 'live now' : `starts ${tag.text}`}${locked ? ', invite only' : ''}${unread && !locked ? ', unread messages' : ''}`
  return (
    <Link
      to={`/c/${room.channelId}/r/${room.id}`}
      // A guest's click joins the call too, once it is open.
      state={gate.kind === 'open' ? JOIN_ON_ARRIVAL : undefined}
      aria-current={current ? 'page' : undefined}
      aria-label={label}
      data-row
      data-meeting-row={gate.kind}
      className={`${rowClass} justify-between text-[15px] ${
        current
          ? 'bg-(--ts-raised) font-medium text-(--ts-text) shadow-[inset_0_1px_0_rgb(255_255_255/0.04)]'
          : lit
            ? 'text-(--ts-text) hover:bg-(--ts-raised)/60'
            : 'text-(--ts-text-2) hover:bg-(--ts-raised)/60'
      }`}
    >
      <span className="flex min-w-0 items-center gap-2">
        <span
          aria-hidden
          className={`flex shrink-0 ${lit ? 'text-(--ts-accent)' : current ? 'text-(--ts-text-2)' : 'text-(--ts-text-3)'}`}
        >
          <Icon icon={Calendar03Icon} size={16} />
        </span>
        <span className="truncate">{room.name}</span>
        {unread && !locked && (
          <span
            aria-hidden
            data-testid="room-unread"
            className="size-1.5 shrink-0 rounded-full bg-(--ts-accent)"
          />
        )}
      </span>
      {/* No head count: the people in its call are listed under it, and the title needs the room. */}
      <span className="flex shrink-0 items-center gap-2 text-(--ts-text-3)">
        <span
          className={`text-[13px] font-normal whitespace-nowrap tabular-nums ${lit ? 'text-(--ts-accent)' : ''}`}
        >
          {tag.text}
        </span>
        {locked && (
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
