import type { Filter, Item, ItemType, Priority } from './api.ts'

const PRIORITY_NAMES: Record<Priority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  highest: 'Highest',
}
const TYPE_NAMES: Record<ItemType, string> = {
  epic: 'Epic',
  story: 'Story',
  task: 'Task',
  bug: 'Bug',
  subtask: 'Sub-task',
}

/** YYYY-MM-DD of a local day. */
const dayValue = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

/** Whether a filter has anything in it. */
export function isActive(filter: Filter) {
  return !!(
    filter.text?.trim() ||
    filter.people?.length ||
    filter.priorities?.length ||
    filter.types?.length ||
    filter.epics?.length ||
    filter.due
  )
}

/** Drops empty parts, so a filter saves and compares cleanly. */
export function tidy(filter: Filter): Filter {
  const out: Filter = {}
  const text = filter.text?.trim()
  if (text) out.text = text
  if (filter.people?.length) out.people = filter.people
  if (filter.priorities?.length) out.priorities = filter.priorities
  if (filter.types?.length) out.types = filter.types
  if (filter.epics?.length) out.epics = filter.epics
  if (filter.due) out.due = filter.due
  return out
}

/**
 * Whether an item passes every part of a filter. Words match the title, key or description. An
 * epic filter keeps the epic's work, and that work's sub-tasks: `epicOf` names an item's epic.
 */
export function matches(
  item: Item,
  filter: Filter,
  today: Date,
  epicOf: (item: Item) => string | null = (each) => each.parentId,
) {
  const text = filter.text?.trim().toLowerCase()
  if (text) {
    const words = text.split(/\s+/)
    const haystack = `${item.title} ${item.key} ${item.description}`.toLowerCase()
    if (!words.every((word) => haystack.includes(word))) return false
  }
  if (filter.people?.length) {
    const who = item.assigneeId ?? 'none'
    if (!filter.people.includes(who)) return false
  }
  if (filter.priorities?.length && !filter.priorities.includes(item.priority)) return false
  if (filter.types?.length && !filter.types.includes(item.type)) return false
  if (filter.epics?.length) {
    if (item.type === 'epic') return false
    if (!filter.epics.includes(epicOf(item) ?? 'none')) return false
  }
  if (filter.due) {
    const now = dayValue(today)
    const week = new Date(today)
    week.setDate(week.getDate() + 6)
    const due = item.dueOn
    if (filter.due === 'none' && due) return false
    if (filter.due === 'overdue' && !(due && due < now)) return false
    if (filter.due === 'today' && due !== now) return false
    if (filter.due === 'week' && !(due && due >= now && due <= dayValue(week))) return false
  }
  return true
}

export const DUE_NAMES: Record<NonNullable<Filter['due']>, string> = {
  overdue: 'Overdue',
  today: 'Due today',
  week: 'Due this week',
  none: 'No due date',
}

/** A priority set as people say it: "High and up" for the top of the scale, else the names. */
export function priorityWords(priorities: Priority[]) {
  const order: Priority[] = ['low', 'medium', 'high', 'highest']
  const sorted = order.filter((each) => priorities.includes(each))
  if (sorted.length > 1 && sorted.length < 4 && sorted.at(-1) === 'highest') {
    const lowest = sorted[0] as Priority
    const run = order.slice(order.indexOf(lowest))
    if (run.length === sorted.length) return `${PRIORITY_NAMES[lowest]} and up`
  }
  return sorted.map((each) => PRIORITY_NAMES[each]).join(', ')
}

/** The filter's parts in words, for the "3 of 28 match" line. */
export function describe(
  filter: Filter,
  nameOf: (id: string) => string,
  epicName: (id: string) => string = () => 'An epic',
) {
  const parts: string[] = []
  if (filter.text?.trim()) parts.push(`“${filter.text.trim()}”`)
  if (filter.people?.length)
    parts.push(filter.people.map((id) => (id === 'none' ? 'No one' : nameOf(id))).join(', '))
  if (filter.priorities?.length) parts.push(priorityWords(filter.priorities))
  if (filter.types?.length) parts.push(filter.types.map((type) => TYPE_NAMES[type]).join(', '))
  if (filter.epics?.length)
    parts.push(filter.epics.map((id) => (id === 'none' ? 'No epic' : epicName(id))).join(', '))
  if (filter.due) parts.push(DUE_NAMES[filter.due])
  return parts
}

/** Splits a title around the searched words, so they can be lit. */
export function lightWords(title: string, text: string | undefined) {
  const words = text?.trim().split(/\s+/).filter(Boolean) ?? []
  if (!words.length) return [{ text: title, lit: false }]
  const pattern = new RegExp(
    `(${words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`,
    'gi',
  )
  return title
    .split(pattern)
    .filter((part) => part !== '')
    .map((part) => ({ text: part, lit: words.some((word) => word.toLowerCase() === part.toLowerCase()) }))
}
