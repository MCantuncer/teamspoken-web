import { lazy, Suspense, useEffect } from 'react'
import { Navigate, useParams } from 'react-router'
import { useRooms } from '@/api/queries'
import { ChatPanel } from '@/features/chat/ChatPanel'
import { CallControls } from '@/features/voice/CallControls'
import { JoinVoiceButton } from '@/features/voice/JoinVoiceButton'
import { useVoice } from '@/features/voice/useVoice'
import { rememberRoom } from './lastRoom'

// The call's UI pulls in livekit-client: load it only once someone joins.
const Stage = lazy(() => import('@/features/voice/Stage').then((m) => ({ default: m.Stage })))

import { RoomTopBar } from './RoomTopBar'

export function RoomPage() {
  const { roomId = '' } = useParams()
  const rooms = useRooms()
  const voice = useVoice()
  const room = rooms.data?.find((r) => r.id === roomId)

  useEffect(() => {
    if (room) rememberRoom(room.id)
  }, [room])

  if (rooms.isPending) return null
  if (!room) return <Navigate to="/" replace />

  // The call UI takes over once connected; while connecting, Join voice shows its pending state.
  const here = voice.roomId === room.id && (voice.status === 'connected' || voice.status === 'reconnecting')
  const count = room.voice.length
  const subtitle =
    count === 0 ? 'Voice and chat' : count === 1 ? '1 person in voice' : `${count} people in voice`

  return (
    <section aria-label={room.name} className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-3">
      <RoomTopBar
        title={room.name}
        subtitle={subtitle}
        actions={here ? <CallControls /> : <JoinVoiceButton roomId={room.id} />}
      />
      <div
        className={`grid min-h-0 gap-3 ${
          here
            ? 'grid-rows-[minmax(0,1.2fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(20rem,24rem)] lg:grid-rows-1'
            : ''
        }`}
      >
        {here && (
          <Suspense fallback={<div className="rounded-3xl border border-white/10 bg-neutral-950/40" />}>
            <Stage />
          </Suspense>
        )}
        <ChatPanel key={room.id} room={room} />
      </div>
    </section>
  )
}
