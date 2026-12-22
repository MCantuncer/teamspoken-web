import type { InboxItem } from './api'

const day = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })
const shortDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString()

/** "Tue 16 Dec, 14:00–14:30". */
export function whenOf(startsAt: string | undefined, endsAt: string | undefined) {
  if (!startsAt) return ''
  const start = new Date(startsAt)
  const end = endsAt ? new Date(endsAt) : null
  const span = end && sameDay(start, end) ? `${time.format(start)}–${time.format(end)}` : time.format(start)
  return `${day.format(start)}, ${span}`
}

/** "now", "4m", "2h", "Mon", "3 Dec": how long ago, as the list's right edge shows it. */
export function ageOf(createdAt: string, now: Date) {
  const at = new Date(createdAt)
  const minutes = Math.floor((now.getTime() - at.getTime()) / 60_000)
  if (minutes < 1) return 'now'
  if (minutes < 60) return `${minutes}m`
  if (minutes < 24 * 60 && sameDay(at, now)) return `${Math.floor(minutes / 60)}h`
  if (minutes < 6 * 24 * 60) return at.toLocaleDateString('en-GB', { weekday: 'short' })
  return shortDate.format(at)
}

/**
 * What an item says: who did it (`actor`, bold), what happened (`action`), the meeting's title
 * (bold), and a quiet detail line. The words are the same in the Inbox and in a browser alert.
 */
export function wordsOf(item: InboxItem, actor: string) {
  const title = item.data.title ?? 'A meeting'
  const when = whenOf(item.data.startsAt, item.data.endsAt)
  switch (item.kind) {
    case 'meeting.soon': {
      // Sent about 5 minutes ahead; less when the meeting was made later, or the server was away.
      const left = item.data.startsAt
        ? Math.round((Date.parse(item.data.startsAt) - Date.parse(item.createdAt)) / 60_000)
        : 5
      const after =
        left <= 0 ? ' has started' : left === 1 ? ' starts in 1 minute' : ` starts in ${left} minutes`
      return { actor: '', action: '', title, after, detail: when }
    }
    case 'meeting.invited':
      return { actor, action: ' invited you to ', title, after: '', detail: when }
    case 'meeting.moved': {
      const was = item.data.was ? new Date(item.data.was) : null
      const from =
        was && item.data.startsAt && sameDay(was, new Date(item.data.startsAt))
          ? time.format(was)
          : was
            ? `${day.format(was)}, ${time.format(was)}`
            : ''
      return {
        actor,
        action: ' moved ',
        title,
        after: '',
        detail: from ? `Now ${when}, was ${from}` : `Now ${when}`,
      }
    }
    case 'meeting.cancelled': {
      const later = (item.data.count ?? 1) - 1
      return {
        actor,
        action: ' cancelled ',
        title,
        after: later === 1 ? ' and the one after it' : later > 1 ? ` and ${later} later meetings` : '',
        detail: when,
      }
    }
    case 'meeting.declined':
      return { actor, action: ' declined ', title, after: '', detail: when }
    default:
      return taskWords(item, actor)
  }
}

/** Tasks: who did what to which item; the detail is its key (and, for a move, where it was). */
function taskWords(item: InboxItem, actor: string) {
  const title = item.data.title ?? 'An item'
  const detail = item.data.key ?? ''
  const words = { actor, title, after: '', detail }
  switch (item.kind) {
    case 'task.assigned':
      return { ...words, action: ' gave you ' }
    case 'task.asked':
      return { ...words, action: ' asked for your input on ' }
    case 'task.mentioned':
      return { ...words, action: ' mentioned you on ' }
    case 'task.answered':
      return { ...words, action: ' answered you on ' }
    case 'task.ready':
      return {
        ...words,
        action: ' finished what blocked ',
        detail: [detail, item.data.from && `${item.data.from} is done, it can start`]
          .filter(Boolean)
          .join(', '),
      }
    case 'task.moved':
      return {
        ...words,
        action: ' moved ',
        after: item.data.to ? ` to ${item.data.to}` : '',
        detail: [detail, item.data.from && `was ${item.data.from}`].filter(Boolean).join(', '),
      }
    default:
      return { ...words, action: ' commented on ' }
  }
}

/** One line, for a browser alert's title. */
export function sentenceOf(item: InboxItem, actor: string) {
  const words = wordsOf(item, actor)
  return `${words.actor}${words.action}${words.title}${words.after}`
}
