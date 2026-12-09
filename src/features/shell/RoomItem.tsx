import { VolumeHighIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { NavLink, useMatch } from 'react-router'
import type { Room, User } from '@/api/types'
import { Avatar } from '@/components/Avatar'
import { RoomMenu } from './RoomMenu'

type Props = {
  room: Room
  users: Map<string, User>
  online: Set<string>
  isOwner: boolean
}

export function RoomItem({ room, users, online, isOwner }: Props) {
  const active = useMatch(`/rooms/${room.id}`) !== null
  const busy = room.voice.length > 0

  return (
    <li>
      <div className="flex items-center gap-2">
        <NavLink
          to={`/rooms/${room.id}`}
          className={`flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-xl px-3 text-[14px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-accent/70 ${
            active ? 'bg-white/[0.09] text-white' : 'text-white/65 hover:bg-white/[0.05] hover:text-white'
          }`}
        >
          <HugeiconsIcon
            icon={VolumeHighIcon}
            aria-hidden
            className={`size-4 shrink-0 ${busy ? 'text-accent' : 'text-white/35'}`}
          />
          <span className="truncate">{room.name}</span>
          {busy && (
            <span className="ml-auto text-xs text-white/40 tabular-nums">
              {room.voice.length}
              <span className="sr-only"> in voice</span>
            </span>
          )}
        </NavLink>
        {isOwner && active && <RoomMenu room={room} />}
      </div>
      {busy && (
        <ul
          aria-label={`In voice in ${room.name}`}
          className="mt-1 mb-2 ml-6 flex flex-col gap-0.5 border-l border-white/[0.08] pl-3"
        >
          {room.voice.map((userId) => {
            const user = users.get(userId)
            return (
              <li key={userId} className="flex h-8 items-center gap-2 text-[13px] text-white/75">
                <Avatar user={user} size="xs" online={online.has(userId)} />
                <span className="truncate">{user?.nickname ?? 'Someone'}</span>
              </li>
            )
          })}
        </ul>
      )}
    </li>
  )
}
