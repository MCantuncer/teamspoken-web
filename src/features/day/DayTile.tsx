import { useEffect, useState } from 'react'
import { Link, useMatch } from 'react-router'
import { useChannels, useMe } from '@/api/queries'
import { useMyMeetings } from '@/features/calendar/api'
import { startOfDay } from '@/features/calendar/week'
import { markFocus } from '@/features/dock/ChannelMark'
import { stateOf } from './day'

const month = new Intl.DateTimeFormat('en-GB', { month: 'short' })

/** The date, turning over at midnight. */
function useToday() {
  const [today, setToday] = useState(() => startOfDay(new Date()))
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = startOfDay(new Date())
      setToday((before) => (before.getTime() === now.getTime() ? before : now))
    }, 60_000)
    return () => window.clearInterval(timer)
  }, [])
  return today
}

/**
 * Your day's tile in the dock: today's date. Shown once a channel of mine has Calendar on. A mint
 * dot while one of my meetings is live.
 */
export function DayTile({ onOpen }: { onOpen?: () => void }) {
  const today = useToday()
  const current = !!useMatch('/day')
  const anyCalendar = (useChannels().data ?? []).some((channel) => channel.calendarEnabled)
  const meId = useMe().data?.id
  const { data: meetings = [] } = useMyMeetings(today, anyCalendar && !!meId)
  if (!anyCalendar) return null
  const now = new Date()
  const live = meetings.some(
    (meeting) => stateOf(meeting, now) === 'live' && meId && meeting.answers[meId] !== 'declined',
  )
  return (
    <Link
      to="/day"
      aria-label={`Your day, ${today.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}${live ? ', a meeting is live' : ''}`}
      aria-current={current ? 'page' : undefined}
      title="Your day"
      data-day-tile
      onClick={onOpen}
      className={`relative flex size-10 shrink-0 flex-col items-center justify-center rounded-[8.8px] border transition-colors duration-150 ${markFocus} ${
        current
          ? 'border-white/[0.14] bg-[#232327] text-(--ts-text)'
          : 'border-white/[0.07] bg-[#141416] text-(--ts-text-2) hover:bg-[#1C1C1F] hover:text-(--ts-text)'
      }`}
    >
      <span
        aria-hidden
        className="text-[9px] tabular-nums leading-[10px] font-medium tracking-[0.02em] text-(--ts-accent) uppercase"
      >
        {month.format(today)}
      </span>
      <span aria-hidden className="text-[15px] leading-[18px] font-semibold tabular-nums">
        {today.getDate()}
      </span>
      {live && (
        <span
          aria-hidden
          className="absolute -top-[3px] -right-[3px] size-2.5 rounded-full border-2 border-(--ts-bg) bg-(--ts-accent)"
        />
      )}
    </Link>
  )
}
