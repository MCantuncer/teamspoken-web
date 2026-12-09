import { useMe, usePresence, useRooms, useUserMap } from '@/api/queries'
import { RoomItem } from './RoomItem'

export function RoomList() {
  const rooms = useRooms()
  const users = useUserMap()
  const online = usePresence()
  const isOwner = useMe().data?.user.role === 'owner'

  if (rooms.isPending) {
    return <p className="px-3 py-2 text-sm text-white/40">Loading rooms…</p>
  }
  if (rooms.isError) {
    return <p className="px-3 py-2 text-sm text-rose-300">Couldn’t load rooms.</p>
  }
  if (rooms.data.length === 0) {
    return (
      <p className="px-3 py-2 text-sm text-white/45">
        {isOwner ? 'No rooms yet. Add the first one with +.' : 'No rooms yet.'}
      </p>
    )
  }
  return (
    <ul className="flex flex-col gap-1">
      {rooms.data.map((room) => (
        <RoomItem key={room.id} room={room} users={users} online={online} isOwner={isOwner} />
      ))}
    </ul>
  )
}
