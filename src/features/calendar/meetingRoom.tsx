import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { useMe, useMemberMap } from '@/api/queries'
import type { Room, RoomMeeting } from '@/api/types'
import { Face } from '@/components/Face'
import { toast } from '@/components/liquid-glass/glass-toast'
import { getSettings } from '@/features/settings/settingsStore'
import { JOIN_ON_ARRIVAL } from '@/features/stage/useJoinOnArrival'
import { calendarApi, useDeclineReasons } from './api'
import { type MeetingGate, meetingGate } from './gate'
import { knocks, useKnocks } from './knocks'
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

/** The tinted mint of the Calendar's main buttons (New meeting): soft, never a flat fill. */
export const mintButton =
  'flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full border border-(--ts-accent)/25 bg-linear-to-b from-(--ts-accent)/[0.24] to-(--ts-accent)/[0.15] px-4 text-[13px] font-medium text-[#b6f5e4] outline-none transition-[filter,scale] duration-150 hover:brightness-115 focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:scale-[0.97] disabled:cursor-default disabled:opacity-60'

/**
 * The stage's words for someone not invited: they see who is in, never the call or its chat, and
 * may ask to join. The owner (or an admin in the call) answers Let in or Not now.
 */
export function MeetingLocked({
  meeting,
  ownerName,
}: {
  meeting: RoomMeeting
  ownerName: string | undefined
}) {
  const status = useKnocks().mine[meeting.id]
  const [asking, setAsking] = useState(false)
  const owner = ownerName ?? 'The owner'
  const ask = async () => {
    setAsking(true)
    try {
      await calendarApi.knock(meeting.id)
      knocks.mine(meeting.id, 'waiting')
    } catch (error) {
      toast.error('Couldn’t ask to join', {
        description: error instanceof Error ? error.message : 'Try again in a moment.',
      })
    } finally {
      setAsking(false)
    }
  }
  return (
    <div className="flex flex-col items-center gap-4 pb-2 text-center" data-meeting-gate="locked">
      <div className="flex flex-col items-center gap-1">
        <p className="text-[15px] leading-5 font-medium">Only invited people can join this meeting</p>
        <p className="text-[13px] leading-5 text-(--ts-text-2)" role="status">
          {status === 'waiting'
            ? `Asked ${ownerName ?? 'the owner'} to let you in`
            : status === 'notNow'
              ? `${owner} can’t let you in right now`
              : `${owner} set it up`}
        </p>
      </div>
      {status !== 'waiting' && (
        <button type="button" className={mintButton} disabled={asking} onClick={() => void ask()}>
          {status === 'notNow' ? 'Ask again' : 'Ask to join'}
        </button>
      )}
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
    return <MeetingLocked meeting={gate.meeting} ownerName={members.get(gate.meeting.ownerId)?.nickname} />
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
          // "Meeting starts in 5 minutes" can be kept out of Speik in Notifications.
          if (getSettings().inboxReach['meeting.soon']?.speik === false) continue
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

/**
 * Invited but not in the call: faded, in a dashed outline, under the people who came. "Declined"
 * in warm; the meeting's owner picks a decline to read its reason, which no one else sees.
 */
export function MeetingAbsent({ room, meId }: { room: Room; meId: string | undefined }) {
  const members = useMemberMap(room.channelId)
  const meeting = room.meeting
  const isOwner = !!meeting && meeting.ownerId === meId
  const reasons = useDeclineReasons(meeting?.id ?? '', isOwner)
  const [picked, setPicked] = useState<string | null>(null)
  if (!meeting) return null
  const here = new Set(room.voice)
  // I know I am not in the call: only the others are listed.
  const absent = meeting.guests.filter((id) => id !== meId && !here.has(id) && members.has(id))
  if (!absent.length) return null
  const reason = picked && reasons.data?.find((each) => each.userId === picked)?.reason
  return (
    <section
      aria-label="Invited, not here"
      data-meeting-absent
      className="flex max-w-full flex-col items-center gap-2 px-6"
    >
      <ul className="flex max-w-full flex-wrap justify-center gap-2">
        {absent.map((userId) => {
          const name = members.get(userId)?.nickname ?? 'Someone'
          const declined = meeting.answers?.[userId] === 'declined'
          const body = (
            <>
              <span className="rounded-[22%] p-0.5 outline-1 outline-white/25 outline-dashed">
                <Face userId={userId} name={name} size={24} className="opacity-50" />
              </span>
              <span className="flex min-w-0 flex-col items-start leading-4">
                <span className="max-w-32 truncate text-[13px] text-(--ts-text-2)">{name}</span>
                <span className={`text-[12px] ${declined ? 'text-[#f5c26b]' : 'text-(--ts-text-3)'}`}>
                  {declined ? 'Declined' : 'Not joined'}
                </span>
              </span>
            </>
          )
          const chip = 'flex h-10 items-center gap-2 rounded-full pr-3 pl-1.5'
          return (
            <li key={userId}>
              {declined && isOwner ? (
                <button
                  type="button"
                  aria-expanded={picked === userId}
                  onClick={() => setPicked(picked === userId ? null : userId)}
                  className={`${chip} cursor-pointer outline-none hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-(--ts-accent) ${picked === userId ? 'bg-white/5' : ''}`}
                >
                  {body}
                </button>
              ) : (
                <div className={chip}>{body}</div>
              )}
            </li>
          )
        })}
      </ul>
      {picked && (
        <p className="max-w-md text-center text-[13px] leading-5 text-(--ts-text-2)" role="status">
          {reason ? `“${reason}”` : 'No reason given.'}
          <span className="text-(--ts-text-3)"> Only you can read this.</span>
        </p>
      )}
    </section>
  )
}
