import type { QueryClient } from '@tanstack/react-query'
import { keys } from '@/api/queries'
import type { Member, MyChannel } from '@/api/types'
import { getSettings } from '@/features/settings/settingsStore'
import type { InboxItem } from './api'
import { DEFAULT_REACH, isQuiet } from './kinds'
import { sentenceOf, wordsOf } from './words'

/** Where an item opens: a reminder's room, the meeting in its channel's Calendar, or the task. */
export function placeOf(item: InboxItem): string {
  const channel = `/c/${encodeURIComponent(item.channelId)}`
  if (item.kind.startsWith('task.'))
    return item.data.key ? `${channel}/tasks/${encodeURIComponent(item.data.key)}` : `${channel}/tasks`
  if (item.kind === 'meeting.soon' && item.data.roomId)
    return `${channel}/r/${encodeURIComponent(item.data.roomId)}`
  if (item.kind === 'meeting.cancelled' || !item.meetingId) return `${channel}/calendar`
  const at = item.data.startsAt ? `&at=${encodeURIComponent(item.data.startsAt)}` : ''
  return `${channel}/calendar?meeting=${encodeURIComponent(item.meetingId)}${at}`
}

export function actorName(client: QueryClient, item: InboxItem) {
  if (!item.actorId) return ''
  return (
    client.getQueryData<Member[]>(keys.members(item.channelId))?.find((m) => m.id === item.actorId)
      ?.nickname ?? 'Someone'
  )
}

/**
 * A new Inbox item: a browser alert when its kind asks for one, Speik is in the background, the
 * browser allows it and it is not quiet hours. Nothing else: the dock's count shows it in Speik.
 */
export function inboxArrived(client: QueryClient, item: InboxItem, open: (path: string) => void) {
  const settings = getSettings()
  const reach = { ...DEFAULT_REACH, ...settings.inboxReach }[item.kind]
  if (!reach.browser || typeof Notification === 'undefined') return
  if (Notification.permission !== 'granted' || document.visibilityState === 'visible') return
  if (isQuiet(settings.quietHours, new Date())) return
  const channel = client.getQueryData<MyChannel[]>(keys.channels)?.find((c) => c.id === item.channelId)
  const actor = actorName(client, item)
  const detail = wordsOf(item, actor).detail
  try {
    const notification = new Notification(sentenceOf(item, actor), {
      body: [detail, channel?.name].filter(Boolean).join(' · '),
      // One per meeting and kind: a newer one takes the older one's place.
      tag: `speik-${item.kind}-${item.meetingId ?? item.itemId ?? item.id}`,
    })
    notification.onclick = () => {
      window.focus()
      open(placeOf(item))
      notification.close()
    }
  } catch {
    // Some browsers only notify from a service worker (Chrome on Android): the Inbox stands.
  }
}
