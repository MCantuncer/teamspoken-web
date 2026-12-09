import { Navigate } from 'react-router'
import { useMe, useRooms } from '@/api/queries'
import { lastRoomId } from './lastRoom'
import { RoomTopBar } from './RoomTopBar'

/** `/`: open the room you were last in, or the first one. */
export function RoomIndex() {
  const rooms = useRooms()
  const isOwner = useMe().data?.user.role === 'owner'
  if (rooms.isPending) return null
  const list = rooms.data ?? []
  const last = lastRoomId()
  const target = list.find((room) => room.id === last) ?? list[0]
  if (target) return <Navigate to={`/rooms/${target.id}`} replace />
  return (
    <section className="grid h-full grid-rows-[auto_minmax(0,1fr)] gap-3">
      <RoomTopBar title="Welcome" />
      <div className="grid place-items-center rounded-3xl border border-white/10 bg-neutral-950/40 p-8 text-center">
        <div className="max-w-sm">
          <h2 className="text-lg font-semibold">No rooms yet</h2>
          <p className="mt-2 text-sm text-white/55">
            {isOwner
              ? 'Add a room with the + next to the group name. Each room has a voice call and a chat.'
              : 'The group owner hasn’t added a room yet.'}
          </p>
        </div>
      </div>
    </section>
  )
}
