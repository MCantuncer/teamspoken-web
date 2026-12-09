import type { Message } from '@/api/types'
import { sameDay } from '@/lib/format'

export type MessageGroup = {
  key: string
  authorId: string
  /** Oldest first. */
  messages: Message[]
  /** Set on the first group of a day: the day divider goes above it. */
  newDay: boolean
}

const GAP_MS = 5 * 60 * 1000

/**
 * Groups consecutive messages by one author within five minutes of each other.
 * Takes messages newest first (as the API pages them) and returns groups newest first.
 */
export function groupMessages(newestFirst: Message[]): MessageGroup[] {
  const groups: MessageGroup[] = []
  let previous: Message | undefined
  for (let i = newestFirst.length - 1; i >= 0; i--) {
    const message = newestFirst[i]
    if (!message) continue
    const last = groups[groups.length - 1]
    const newDay = !previous || !sameDay(previous.createdAt, message.createdAt)
    const close = previous && Date.parse(message.createdAt) - Date.parse(previous.createdAt) < GAP_MS
    if (last && previous && !newDay && close && previous.authorId === message.authorId) {
      last.messages.push(message)
    } else {
      groups.push({ key: message.id, authorId: message.authorId, messages: [message], newDay })
    }
    previous = message
  }
  return groups.reverse()
}
