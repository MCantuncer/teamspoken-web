import { canManage, useMemberMap } from '@/api/queries'
import type { MyChannel, Room } from '@/api/types'
import { Panel } from '@/components/Panel'
import { Composer, LockedNotice } from './Composer'
import { MessageList } from './MessageList'
import { RoomMenu } from './RoomMenu'

/** The right column: the room's name, its history and the composer. Always open. */
export function ChatPanel({ channel, room }: { channel: MyChannel; room: Room }) {
  return (
    <Panel label={`Chat in ${room.name}`} name="chat">
      <header className="flex h-10 shrink-0 items-center justify-between gap-2">
        <h2 className="truncate text-[15px] font-medium">{room.name}</h2>
        <RoomMenu channel={channel} room={room} />
      </header>
      <ChatBody channel={channel} room={room} />
    </Panel>
  )
}

/** History and composer, shared with the phone layout. */
export function ChatBody({ channel, room }: { channel: MyChannel; room: Room }) {
  const members = useMemberMap(channel.id)
  const admin = canManage(channel.role)
  return (
    <>
      <MessageList room={room} members={members} />
      {room.chatEnabled || admin ? (
        <Composer roomId={room.id} roomName={room.name} adminOnly={!room.chatEnabled} />
      ) : (
        <LockedNotice />
      )}
    </>
  )
}
