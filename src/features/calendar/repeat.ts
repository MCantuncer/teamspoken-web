/** How a meeting repeats, as the API knows it. */
export const EVERY = ['day', 'weekday', 'week', '2weeks', 'month'] as const
export type Every = (typeof EVERY)[number]

export type Repeat = { seriesId: string; every: Every; until: string | null }

const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'long' })

/** 1st, 2nd, 3rd, 4th … 21st, 22nd, 31st. */
export function ordinal(day: number) {
  const tens = day % 100
  if (tens >= 11 && tens <= 13) return `${day}th`
  return `${day}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[day % 10] ?? 'th'}`
}

/** "Every week on Tuesday", read from the first meeting's day. */
export function everyLabel(every: Every, start: Date) {
  switch (every) {
    case 'day':
      return 'Every day'
    case 'weekday':
      return 'Every weekday'
    case 'week':
      return `Every week on ${weekday.format(start)}`
    case '2weeks':
      return `Every 2 weeks on ${weekday.format(start)}`
    case 'month':
      return `Every month on the ${ordinal(start.getDate())}`
  }
}

/** The person's own time zone: a series keeps its time on their wall clock. */
export const myTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
