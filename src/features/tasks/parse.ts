import type { Priority } from './api'

/**
 * One-line create: a title with tokens in it. `@sam` assigns (the first person whose name starts
 * so), `!high` (or `!1` to `!4`) sets the priority, and a day at the very end sets the due date:
 * today, tomorrow, a weekday (mon to sun, the next one, today included) or a date (20 dec, dec 20).
 * Tokens leave the title; what is left is the title.
 */
export type Parsed = {
  title: string
  assignee?: { id: string; name: string }
  priority?: Priority
  /** YYYY-MM-DD. */
  dueOn?: string
}

const PRIORITY_WORDS: Record<string, Priority> = {
  low: 'low',
  '1': 'low',
  med: 'medium',
  medium: 'medium',
  '2': 'medium',
  high: 'high',
  '3': 'high',
  highest: 'highest',
  top: 'highest',
  '4': 'highest',
}
const WEEKDAY_WORDS: Record<string, number> = Object.fromEntries(
  [
    ['sun', 'sunday'],
    ['mon', 'monday'],
    ['tue', 'tues', 'tuesday'],
    ['wed', 'wednesday'],
    ['thu', 'thur', 'thurs', 'thursday'],
    ['fri', 'friday'],
    ['sat', 'saturday'],
  ].flatMap((words, day) => words.map((word) => [word, day])),
)
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

const pad = (n: number) => String(n).padStart(2, '0')
export const dayValue = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

function addDays(date: Date, days: number) {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

/** The date one or two trailing words name, or nothing. */
function dueFrom(words: string[], today: Date): { dueOn: string; used: number } | null {
  const last = words.at(-1)?.toLowerCase() ?? ''
  if (last === 'today') return { dueOn: dayValue(today), used: 1 }
  if (last === 'tomorrow') return { dueOn: dayValue(addDays(today, 1)), used: 1 }
  const weekday = WEEKDAY_WORDS[last]
  if (weekday !== undefined)
    return { dueOn: dayValue(addDays(today, (weekday - today.getDay() + 7) % 7)), used: 1 }
  const before = words.at(-2)?.toLowerCase() ?? ''
  const pair = (dayWord: string, monthWord: string) => {
    const month = MONTHS.indexOf(monthWord.slice(0, 3))
    const day = Number(dayWord)
    if (month < 0 || !/^\d{1,2}$/.test(dayWord) || day < 1 || day > 31 || !/^[a-z]{3,9}$/.test(monthWord))
      return null
    let date = new Date(today.getFullYear(), month, day)
    if (date.getMonth() !== month) return null
    // A date already past this year is next year's.
    if (date < today) date = new Date(today.getFullYear() + 1, month, day)
    return dayValue(date)
  }
  const dated = pair(last, before) ?? pair(before, last)
  return dated ? { dueOn: dated, used: 2 } : null
}

export function parseLine(line: string, people: { id: string; name: string }[], today = new Date()): Parsed {
  const out: Parsed = { title: '' }
  const kept: string[] = []
  for (const word of line.trim().split(/\s+/)) {
    if (word.length > 1 && word.startsWith('@')) {
      const wanted = word.slice(1).toLowerCase()
      const person = people.find((p) => p.name.toLowerCase().startsWith(wanted))
      if (person) {
        out.assignee = person
        continue
      }
    }
    if (word.length > 1 && word.startsWith('!')) {
      const priority = PRIORITY_WORDS[word.slice(1).toLowerCase()]
      if (priority) {
        out.priority = priority
        continue
      }
    }
    if (word) kept.push(word)
  }
  // A due day only at the very end, and never the whole title.
  const due = kept.length > 1 ? dueFrom(kept, today) : null
  if (due && kept.length > due.used) {
    out.dueOn = due.dueOn
    kept.splice(kept.length - due.used)
  }
  out.title = kept.join(' ')
  return out
}
