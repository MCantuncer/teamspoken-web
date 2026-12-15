import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { useMe, useMemberMap } from '@/api/queries'
import type { Room, RoomMeeting } from '@/api/types'
import { toast } from '@/components/liquid-glass/glass-toast'
import { JOIN_ON_ARRIVAL } from '@/features/stage/useJoinOnArrival'
import { type MeetingGate, meetingGate } from './gate'
import { timeValue } from './week'

export { type MeetingGate, meetingGate, meetingTag } from './gate'

/** The clock, read every few seconds while a meeting room is on screen; idle otherwise. */
export function useClock(active: boolean, everyMs = 10_000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    if (!active) return
    setNow(new Date())
    const timer = window.setInterval(() => setNow(new Date()), everyMs)
    return () => window.clearInterval(timer)
  }, [active, everyMs])
  return now
}

/** My standing with this room's meeting, kept up to date by the clock. */
export function useMeetingGate(room: Room) {
  const meId = useMe().data?.id
  const now = useClock(!!room.meeting)
  return meetingGate(room, meId, now)
}

/** The stage's words before a meeting's call opens, where Join voice will be. */
export function MeetingSoon({ meeting, opensAt }: { meeting: RoomMeeting; opensAt: Date }) {
  return (
    <div className="flex flex-col items-center gap-1 text-center" data-meeting-gate="soon">
      <p className="text-[15px] leading-5 font-medium">Opens at {timeValue(opensAt)}</p>
      <p className="text-[13px] leading-5 text-(--ts-text-2)">
        {meeting.title} starts at {timeValue(new Date(meeting.startsAt))}
      </p>
    </div>
  )
}

/** The stage's words for someone not invited: they see who is in, never the call or its chat. */
export function MeetingLocked({ ownerName }: { ownerName: string | undefined }) {
  return (
    <div className="flex flex-col items-center gap-1 text-center" data-meeting-gate="locked">
      <p className="text-[15px] leading-5 font-medium">Only invited people can join this meeting</p>
      {ownerName && <p className="text-[13px] leading-5 text-(--ts-text-2)">{ownerName} set it up</p>}
    </div>
  )
}

/**
 * What stands where Join voice would in a meeting's room, while it cannot be pressed: the words
 * for someone not invited, or when the call opens. Null when Join voice belongs there.
 */
export function MeetingGateWords({ gate, channelId }: { gate: MeetingGate; channelId: string }) {
  const members = useMemberMap(channelId)
  if (gate.kind === 'locked') {
    return <MeetingLocked ownerName={members.get(gate.meeting.ownerId)?.nickname} />
  }
  if (gate.kind === 'soon') return <MeetingSoon meeting={gate.meeting} opensAt={gate.opensAt} />
  return null
}

/** Five minutes before a meeting I am in, once: a toast with Join (its call is open by then). */
const REMIND_BEFORE_MS = 5 * 60_000

/**
 * Watches the meeting rooms of every channel (all loaded up front for the dock) and, five minutes
 * before one of mine starts, says so with a Join that opens the room and its call.
 */
export function useMeetingReminders() {
  const client = useQueryClient()
  const meId = useMe().data?.id
  const navigate = useNavigate()
  useEffect(() => {
    if (!meId) return
    const told = new Set<string>()
    const check = () => {
      const now = Date.now()
      for (const [, rooms] of client.getQueriesData<Room[]>({ queryKey: ['rooms'] })) {
        for (const room of rooms ?? []) {
          const meeting = room.meeting
          if (!meeting || told.has(meeting.id) || !meeting.guests.includes(meId)) continue
          const start = new Date(meeting.startsAt).getTime()
          if (start - now > REMIND_BEFORE_MS || start <= now) continue
          told.add(meeting.id)
          if (room.voice.includes(meId)) continue
          const minutes = Math.max(1, Math.round((start - now) / 60_000))
          toast.info(minutes === 1 ? 'Meeting in 1 min' : `Meeting in ${minutes} min`, {
            description: meeting.title,
            duration: 30_000,
            action: {
              label: 'Join',
              onAction: () => navigate(`/c/${room.channelId}/r/${room.id}`, { state: JOIN_ON_ARRIVAL }),
            },
          })
        }
      }
    }
    check()
    const timer = window.setInterval(check, 10_000)
    return () => window.clearInterval(timer)
  }, [client, meId, navigate])
}
