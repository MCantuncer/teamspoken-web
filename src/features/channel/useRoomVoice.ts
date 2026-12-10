import { useMemo } from 'react'
import type { Member, Room } from '@/api/types'
import { useVoice } from '@/features/voice/useVoice'

/** One person in a room's voice call, as the sidebar and the stage show them. */
export type VoiceRow = {
  userId: string
  name: string
  color: string | undefined
  you: boolean
  /** Known only for the call I am in. */
  speaking: boolean
  muted: boolean
  /** Hears nothing, and so is muted too. Known only for me: a call does not tell it of others. */
  deafened: boolean
  live: boolean
}

/**
 * Who is in a room's call. The API's presence (LiveKit webhooks) for every room; for the room I
 * am in, LiveKit itself adds who is speaking, muted or sharing, and anyone the webhook has not
 * reported yet.
 */
export function useRoomVoice(room: Room | undefined, members: Map<string, Member>, meId: string | undefined) {
  const voice = useVoice()
  return useMemo<VoiceRow[]>(() => {
    if (!room) return []
    const mine = voice.roomId === room.id && voice.status !== 'idle'
    const live = new Map(mine ? voice.people.map((person) => [person.identity, person]) : [])
    const ids = [...room.voice]
    for (const identity of live.keys()) if (!ids.includes(identity)) ids.push(identity)
    // Joining: I am there before LiveKit or the webhook says so.
    if (mine && meId && !ids.includes(meId)) ids.push(meId)
    return ids.map((userId) => {
      const member = members.get(userId)
      const person = live.get(userId)
      const you = userId === meId
      return {
        userId,
        name: member?.nickname ?? person?.name ?? 'Someone',
        color: member?.color,
        you,
        speaking: voice.speaking.has(userId),
        muted: person ? person.muted : you && mine ? voice.muted || voice.deafened : false,
        deafened: you && mine && voice.deafened,
        live: person?.sharing ?? false,
      }
    })
  }, [room, members, meId, voice])
}
