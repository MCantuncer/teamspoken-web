import type { Member, Message } from '@/api/types'
import { toast } from '@/components/liquid-glass/glass-toast'
import { plainBody } from '@/features/chat/mentions'
import { getSettings, updateSettings } from '@/features/settings/settingsStore'
import { voice } from '@/features/voice/session'
import { isForMe } from './rules'
import { play } from './sounds'

/**
 * What tells me something happened while I was not looking: a sound, and for a message that is
 * for me (it names me, or answers one of mine) a desktop notification when the tab is in the
 * background. Everything here is on this device; nothing is asked of the server.
 */

const supported = () => typeof Notification !== 'undefined'

/** Asks the browser for leave to notify, and switches notifications on when it is given. */
export async function turnOnNotifications(): Promise<boolean> {
  if (!supported()) return false
  const answer =
    Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission
  const on = answer === 'granted'
  updateSettings({ notifications: on, notifyAsked: true })
  return on
}

/** Whether the browser will show notifications at all: `denied` can only be changed in its own settings. */
export const notificationState = (): NotificationPermission | 'unsupported' =>
  supported() ? Notification.permission : 'unsupported'

export type Arrival = {
  message: Message
  meId: string
  /** The message was not read as it arrived: its room is not the one in sight. */
  unseen: boolean
  /** Its room had no unread messages before this one. */
  firstUnread: boolean
  author: Pick<Member, 'nickname'> | undefined
  members: ReadonlyMap<string, Pick<Member, 'nickname'>>
  /** "Friday crew · announcements". */
  place: string
  /** Opens the message's room. */
  open: () => void
}

/**
 * Someone else's message arrived. One that is for me sounds and, in a background tab, notifies.
 * Any other sounds once when it makes its room unread, and stays quiet after that until the room
 * is read: a busy room is one soft note, not a string of them.
 */
export function messageArrived({
  message,
  meId,
  unseen,
  firstUnread,
  author,
  members,
  place,
  open,
}: Arrival) {
  if (!unseen) return
  if (!isForMe(message, meId)) {
    if (firstUnread) play('message')
    return
  }
  play('mention')
  const settings = getSettings()
  if (!supported()) return
  if (settings.notifications && Notification.permission === 'granted') {
    if (document.visibilityState === 'visible') return
    const name = author?.nickname ?? 'Someone'
    const words = plainBody(message.body, members).trim()
    try {
      const notification = new Notification(`${name} in ${place}`, {
        body: words || (message.file?.kind === 'audio' ? 'Voice message' : 'Image'),
        // One per room: a newer one takes the older one's place.
        tag: `speik-${message.roomId}`,
      })
      notification.onclick = () => {
        window.focus()
        open()
        notification.close()
      }
    } catch {
      // Some browsers only notify from a service worker (Chrome on Android): the sound stands.
    }
    return
  }
  // The first message for me on this device is the moment to offer notifications, once.
  if (!settings.notifyAsked && Notification.permission === 'default') {
    updateSettings({ notifyAsked: true })
    toast('Get notified of mentions', {
      id: 'notify-offer',
      description: 'Speik can tell you when someone mentions you while it is in the background.',
      duration: 12000,
      action: { label: 'Turn on', onAction: () => void turnOnNotifications() },
    })
  }
}

/** Someone joined or left a room's call: it sounds when that is the call I am in. */
export function voiceChanged(roomId: string, userId: string, meId: string | undefined, joined: boolean) {
  const call = voice.getSnapshot()
  if (userId === meId || call.roomId !== roomId || call.status !== 'connected') return
  play(joined ? 'join' : 'leave')
}

/**
 * My own call: connecting sounds like someone arriving, leaving like someone going, and a screen
 * share that starts while I am in it has its own sound. Returns what stops the watching.
 */
export function watchCall() {
  let before = voice.getSnapshot()
  return voice.subscribe(() => {
    const now = voice.getSnapshot()
    const was = before
    before = now
    if (was.status !== 'connected' && now.status === 'connected' && was.status !== 'reconnecting')
      play('join')
    else if (was.status === 'connected' && now.status === 'idle') play('leave')
    else if (now.status === 'connected' && was.status === 'connected') {
      const known = new Set(was.screens.map((screen) => screen.identity))
      if (now.screens.some((screen) => !screen.isLocal && !known.has(screen.identity))) play('stream')
    }
  })
}
