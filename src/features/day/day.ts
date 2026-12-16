import type { Meeting } from '@/features/calendar/api'
import { addDays, sameDate, startOfDay } from '../calendar/week.ts'

/** Where a meeting stands for me now. */
export type DayState = 'past' | 'live' | 'later'

export const stateOf = (meeting: Meeting, now: Date): DayState =>
  meeting.endedAt || new Date(meeting.endsAt) <= now
    ? 'past'
    : new Date(meeting.startsAt) <= now
      ? 'live'
      : 'later'

const declined = (meeting: Meeting, meId: string) => meeting.answers[meId] === 'declined'

/**
 * Your day, from my meetings of the coming week: the one to look at now (live, else the next one
 * I have not declined), the rest of today, what already happened today, and the days after, each
 * with its meetings.
 */
export function planDay(meetings: Meeting[], meId: string, now: Date) {
  const today = startOfDay(now)
  const todays = meetings.filter((m) => sameDate(new Date(m.startsAt), now) || stateOf(m, now) === 'live')
  const open = meetings.filter((m) => stateOf(m, now) !== 'past' && !declined(m, meId))
  const live = open.filter((m) => stateOf(m, now) === 'live')
  const focus = live[0] ?? open.find((m) => stateOf(m, now) === 'later') ?? null
  const laterToday = todays.filter((m) => m !== focus && stateOf(m, now) !== 'past')
  const earlierToday = todays.filter((m) => m !== focus && stateOf(m, now) === 'past')
  const days: { day: Date; meetings: Meeting[] }[] = []
  for (let index = 1; index < 7; index++) {
    const day = addDays(today, index)
    const list = meetings.filter(
      (m) => m !== focus && sameDate(new Date(m.startsAt), day) && !todays.includes(m),
    )
    if (list.length) days.push({ day, meetings: list })
  }
  return { focus, laterToday, earlierToday, days, todays }
}

/** "Three meetings left today." / "Nothing left today." and how many happened. */
export function summaryOf(todays: Meeting[], meId: string, now: Date) {
  const left = todays.filter((m) => stateOf(m, now) !== 'past' && !declined(m, meId)).length
  const done = todays.filter((m) => stateOf(m, now) === 'past').length
  const words = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine']
  const count = (n: number) => words[n] ?? String(n)
  if (!todays.length) return 'Nothing on your calendar today.'
  const head =
    left === 0
      ? 'No meetings left today.'
      : `${count(left)} ${left === 1 ? 'meeting' : 'meetings'} left today.`
  return done ? `${head} ${count(done)} done already.` : head
}

/**
 * The day strip's hours: 09:00 to 19:00, wider when a meeting falls outside them, in whole hours.
 */
export function stripHours(todays: Meeting[], now: Date) {
  const day = startOfDay(now).getTime()
  let from = 9
  let to = 19
  for (const meeting of todays) {
    const start = Math.max(0, (new Date(meeting.startsAt).getTime() - day) / 3_600_000)
    const end = Math.min(24, (new Date(meeting.endsAt).getTime() - day) / 3_600_000)
    from = Math.min(from, Math.floor(start))
    to = Math.max(to, Math.ceil(end))
  }
  const hour = now.getHours() + now.getMinutes() / 60
  return { from: Math.min(from, Math.floor(hour)), to: Math.max(to, Math.ceil(hour)) }
}
