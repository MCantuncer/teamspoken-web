import type { ThemeId } from './themes.ts'

/**
 * The special days, each with the theme it suggests. Days are the person's own calendar days
 * (local time). Fixed days repeat every year; the two feasts follow the lunar calendar, so their
 * days are listed per year from Diyanet's calendar, and need a new line each year.
 */

export type Occasion = {
  /** Stable per occasion, with its year: what a dismissal is remembered by. */
  key: string
  name: string
  /** A name that fits a toast's one-line title (about 30 characters). */
  short: string
  theme: ThemeId
  /** First and last day, as `YYYY-MM-DD`, both included. */
  from: string
  to: string
}

type Fixed = {
  id: string
  name: string
  short?: string
  theme: ThemeId
  from: [number, number]
  to?: [number, number]
}

/** Month and day. New Year starts on the 31st and runs into the next year's first day. */
const FIXED: Fixed[] = [
  { id: 'new-year', name: 'New Year', theme: 'midnight', from: [12, 31], to: [1, 1] },
  {
    id: 'sovereignty',
    name: 'National Sovereignty and Children’s Day',
    short: 'Children’s Day',
    theme: 'crimson',
    from: [4, 23],
  },
  { id: 'youth', name: 'Youth and Sports Day', theme: 'crimson', from: [5, 19] },
  { id: 'victory', name: 'Victory Day', theme: 'crimson', from: [8, 30] },
  { id: 'republic', name: 'Republic Day', theme: 'crimson', from: [10, 29] },
  { id: 'remembrance', name: 'Atatürk Remembrance Day', theme: 'graphite', from: [11, 10] },
]

/**
 * The feasts, eve included (Diyanet). 2027 is confirmed; 2028 is the expected date and moves a
 * day if the moon is sighted otherwise.
 */
const FEASTS: Omit<Occasion, 'theme' | 'short'>[] = [
  { key: 'ramadan-feast-2027', name: 'Ramadan Feast', from: '2027-03-08', to: '2027-03-11' },
  { key: 'sacrifice-feast-2027', name: 'Feast of Sacrifice', from: '2027-05-15', to: '2027-05-19' },
  { key: 'ramadan-feast-2028', name: 'Ramadan Feast', from: '2028-02-26', to: '2028-02-29' },
  { key: 'sacrifice-feast-2028', name: 'Feast of Sacrifice', from: '2028-05-04', to: '2028-05-08' },
]

const pad = (n: number) => String(n).padStart(2, '0')

/** A date as the person's own `YYYY-MM-DD`. */
export const dayOf = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

/** Every occasion that touches `year`, feasts first: on a day two share, the feast is the one shown. */
export function occasionsOf(year: number): Occasion[] {
  const feasts = FEASTS.filter((f) => f.from.startsWith(`${year}`) || f.to.startsWith(`${year}`)).map(
    (f) => ({ ...f, short: f.name, theme: 'saffron' as const }),
  )
  const fixed = FIXED.flatMap((f) => {
    const [fm, fd] = f.from
    const [tm, td] = f.to ?? f.from
    const wraps = tm < fm
    const at = (y: number): Occasion => ({
      key: `${f.id}-${wraps ? y + 1 : y}`,
      name: f.name,
      short: f.short ?? f.name,
      theme: f.theme,
      from: `${y}-${pad(fm)}-${pad(fd)}`,
      to: `${wraps ? y + 1 : y}-${pad(tm)}-${pad(td)}`,
    })
    // One that runs over the year's end also touches this year from last year's start.
    return wraps ? [at(year - 1), at(year)] : [at(year)]
  })
  return [...feasts, ...fixed]
}

/** The occasion on `date`, if any. */
export function occasionOn(date: Date): Occasion | null {
  const day = dayOf(date)
  return occasionsOf(date.getFullYear()).find((o) => o.from <= day && day <= o.to) ?? null
}

/** The occasions from `date` on, for a year: the list in Settings. */
export function upcoming(date: Date, count = 12): Occasion[] {
  const day = dayOf(date)
  const year = date.getFullYear()
  const all = [...occasionsOf(year), ...occasionsOf(year + 1)]
  const seen = new Set<string>()
  return all
    .filter((o) => o.to >= day && !seen.has(o.key) && seen.add(o.key))
    .sort((a, b) => a.from.localeCompare(b.from))
    .slice(0, count)
}
