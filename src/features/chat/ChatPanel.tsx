import type { Room } from '@/api/types'
import { Composer } from './Composer'
import { MessageList } from './MessageList'

export function ChatPanel({ room }: { room: Room }) {
  return (
    <section
      aria-label={`Chat in ${room.name}`}
      className="grid min-h-0 grid-rows-[minmax(0,1fr)_auto] overflow-hidden rounded-3xl border border-white/10 bg-neutral-950/45 backdrop-blur-xl"
    >
      <MessageList roomId={room.id} roomName={room.name} />
      <Composer roomId={room.id} roomName={room.name} />
    </section>
  )
}
