/** Calendar dates, in the viewer's own time zone. Kept free of React so they can be tested. */

const DAY_MS = 86_400_000

/** ISO week number: weeks start on Monday, and week 1 holds the year's first Thursday. */
export function isoWeek(date: Date): number {
  const day = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  const weekday = day.getUTCDay() || 7
  day.setUTCDate(day.getUTCDate() + 4 - weekday)
  const yearStart = Date.UTC(day.getUTCFullYear(), 0, 1)
  return Math.ceil(((day.getTime() - yearStart) / DAY_MS + 1) / 7)
}

/** The same wall-clock time `days` later (calendar days, so a clock change does not shift it). */
export function addDays(date: Date, days: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

/** Local midnight that starts the day. */
export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

/** Local midnight of the Monday that starts the week. */
export function startOfWeek(date: Date): Date {
  const day = startOfDay(date)
  return addDays(day, -((day.getDay() + 6) % 7))
}

export const sameDate = (a: Date, b: Date) => a.toDateString() === b.toDateString()

/** Minutes since local midnight of `day`, clamped to that day. */
export function minutesInto(day: Date, at: Date): number {
  const start = startOfDay(day)
  const end = addDays(start, 1)
  const clamped = Math.min(Math.max(at.getTime(), start.getTime()), end.getTime())
  // Through wall-clock fields, so a day with a clock change still runs 0 to 1440.
  if (clamped === end.getTime()) return 24 * 60
  const local = new Date(clamped)
  return local.getHours() * 60 + local.getMinutes()
}

export type Span = { id: string; start: number; end: number }

/**
 * Side by side, as calendars do: meetings that overlap share the day's width in lanes. Each gets
 * its lane and how many lanes its cluster of overlapping meetings uses. A meeting shorter than
 * `minimum` minutes is laid out as `minimum` long, as it is drawn.
 */
export function lanes(spans: Span[], minimum = 0): Map<string, { lane: number; of: number }> {
  const sorted = [...spans].sort((a, b) => a.start - b.start || b.end - a.end || a.id.localeCompare(b.id))
  const out = new Map<string, { lane: number; of: number }>()
  let cluster: { id: string; lane: number }[] = []
  let laneEnds: number[] = []
  let clusterEnd = Number.NEGATIVE_INFINITY
  const close = () => {
    for (const each of cluster) out.set(each.id, { lane: each.lane, of: laneEnds.length })
    cluster = []
    laneEnds = []
  }
  for (const span of sorted) {
    const end = Math.max(span.end, span.start + minimum)
    if (span.start >= clusterEnd) close()
    let lane = laneEnds.findIndex((laneEnd) => laneEnd <= span.start)
    if (lane === -1) lane = laneEnds.length
    laneEnds[lane] = end
    cluster.push({ id: span.id, lane })
    clusterEnd = Math.max(clusterEnd === Number.NEGATIVE_INFINITY ? end : clusterEnd, end)
  }
  close()
  return out
}

/** "14:00" from a time input and a date: that local time on that day. */
export function atTime(day: Date, time: string): Date {
  const [hours = 0, minutes = 0] = time.split(':').map(Number)
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes)
}

/** "2026-12-17" for a date input, in local time. */
export function dateValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** "09:30" for a time input, in local time. */
export function timeValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** Local midnight of a date input's value ("2026-12-17"). */
export function fromDateValue(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
}

/** The next quarter hour from `now`, at least 5 minutes away: where a new meeting starts. */
export function nextSlot(now: Date): Date {
  const slot = new Date(now)
  slot.setSeconds(0, 0)
  slot.setMinutes(Math.ceil((slot.getMinutes() + 5) / 15) * 15)
  return slot
}
