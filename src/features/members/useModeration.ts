import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect } from 'react'
import { useNavigate } from 'react-router'
import { keys, useMe, useMembers } from '@/api/queries'
import type { Member, MyChannel, Room } from '@/api/types'
import { toast } from '@/components/liquid-glass/glass-toast'
import { voice } from '@/features/voice/session'
import { useVoice } from '@/features/voice/useVoice'
import { formatTime } from '@/lib/format'
import type { RealtimeHandlers } from '@/realtime/useRealtime'

type Handlers = Required<Pick<RealtimeHandlers, 'onModerated' | 'onMoved' | 'onShareStopped'>>

/**
 * What a manager's action does on my side, and what I am told: a mute or time-out holds my mic
 * (and a time-out my share) in that channel's call until it is lifted or runs out; a move takes
 * me to the other room's call; a stopped share ends mine. The server enforces each of these too.
 */
export function useModeration(): Handlers {
  const client = useQueryClient()
  const navigate = useNavigate()
  const call = useVoice()
  const meId = useMe().data?.id
  const { data: members } = useMembers(call.channelId ?? undefined)
  const mine = members?.find((member) => member.id === meId)
  const hold = !mine ? null : mine.timedOutUntil ? 'timed-out' : mine.voiceMuted ? 'muted' : null

  // The hold follows my member record in the call's channel.
  useEffect(() => {
    if (call.status !== 'idle') voice.setHeld(hold)
  }, [hold, call.status])

  // A time-out runs out by itself. The server says so, but should that word be missed (a restart),
  // read the members again just after the end.
  const until = mine?.timedOutUntil
  const channelId = call.channelId
  useEffect(() => {
    if (!until || !channelId) return
    const id = setTimeout(
      () => void client.invalidateQueries({ queryKey: keys.members(channelId) }),
      Math.max(0, Date.parse(until) - Date.now()) + 1500,
    )
    return () => clearTimeout(id)
  }, [until, channelId, client])

  const nameOf = useCallback(
    (channelId: string, userId: string) =>
      client.getQueryData<Member[]>(keys.members(channelId))?.find((member) => member.id === userId)
        ?.nickname ?? 'A manager',
    [client],
  )
  const channelName = useCallback(
    (channelId: string) =>
      client.getQueryData<MyChannel[]>(keys.channels)?.find((channel) => channel.id === channelId)?.name ??
      'this channel',
    [client],
  )

  const onModerated = useCallback<Handlers['onModerated']>(
    (channelId, before, after) => {
      const where = channelName(channelId)
      if (after.timedOutUntil && after.timedOutUntil !== before?.timedOutUntil) {
        toast.info(`You’re timed out in ${where}`, {
          description: `You can read and listen until ${formatTime(after.timedOutUntil)}.`,
          duration: 10000,
        })
      } else if (!after.timedOutUntil && before?.timedOutUntil) {
        toast.info('Your time-out ended', { description: `You can write and speak in ${where} again.` })
      }
      if (after.voiceMuted && !before?.voiceMuted) {
        toast.info(`You’re muted in ${where}`, { description: 'A manager closed your mic in its calls.' })
      } else if (!after.voiceMuted && before?.voiceMuted) {
        toast.info('You can speak again', { description: `A manager opened your mic in ${where}.` })
      }
    },
    [channelName],
  )

  const onMoved = useCallback<Handlers['onMoved']>(
    (channelId, roomId, by) => {
      const room = client.getQueryData<Room[]>(keys.rooms(channelId))?.find((each) => each.id === roomId)
      void voice
        .join(channelId, roomId)
        .then(() => toast.info(`${nameOf(channelId, by)} moved you to ${room?.name ?? 'another room'}`))
        .catch(() => toast.error('Couldn’t move you', { description: 'Join the room’s call yourself.' }))
      navigate(`/c/${channelId}/r/${roomId}`)
    },
    [client, navigate, nameOf],
  )

  const onShareStopped = useCallback<Handlers['onShareStopped']>(
    (channelId, by) => {
      void voice.setScreen(false).catch(() => {})
      toast.info(`${nameOf(channelId, by)} stopped your screen share`)
    },
    [nameOf],
  )

  return { onModerated, onMoved, onShareStopped }
}
