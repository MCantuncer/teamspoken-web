// Sprint arithmetic with no React in it, so node's test runner can load it.

/** A rank between two neighbours (either may be missing): lower comes first. */
export function rankBetween(before: number | undefined, after: number | undefined) {
  if (before !== undefined && after !== undefined) return (before + after) / 2
  if (before !== undefined) return before + 1
  if (after !== undefined) return after - 1
  return 1
}

/** A local calendar day as YYYY-MM-DD. */
export function dayOf(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** YYYY-MM-DD to a local Date at midnight. */
export function parseDay(day: string) {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1)
}

export function addDays(day: string, days: number) {
  const date = parseDay(day)
  date.setDate(date.getDate() + days)
  return dayOf(date)
}

/** The last day of a sprint of `weeks` weeks that starts on `startsOn` (a Monday ends on a Friday). */
export function endFor(startsOn: string, weeks: number) {
  const end = addDays(startsOn, weeks * 7 - 1)
  const weekday = parseDay(end).getDay()
  // Ending on a weekend: the Friday before.
  return weekday === 0 ? addDays(end, -2) : weekday === 6 ? addDays(end, -1) : end
}

/** Monday to Friday days from `from` to `to`, both counted. */
export function workingDays(from: string, to: string) {
  let count = 0
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const weekday = parseDay(day).getDay()
    if (weekday !== 0 && weekday !== 6) count += 1
  }
  return count
}

/** Whole days left until the end of `endsOn` (0 on its last day, negative after). */
export function daysLeft(endsOn: string, today: string) {
  return Math.round((parseDay(endsOn).getTime() - parseDay(today).getTime()) / 86_400_000)
}

type Pointed = { points: number | null; assigneeId: string | null }

export const pointsOf = (items: Pointed[]) => items.reduce((sum, item) => sum + (item.points ?? 0), 0)

/** Points per person (null = no one), most first. */
export function loadByPerson(items: Pointed[]) {
  const load = new Map<string | null, number>()
  for (const item of items) load.set(item.assigneeId, (load.get(item.assigneeId) ?? 0) + (item.points ?? 0))
  return [...load.entries()].sort((a, b) => b[1] - a[1])
}

/** The points scale offered in pickers. */
export const POINTS = [1, 2, 3, 5, 8, 13, 21] as const
