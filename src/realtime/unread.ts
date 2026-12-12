import { useSyncExternalStore } from 'react'

/**
 * Unread rooms, kept on this device only (the API has no read state). A room becomes unread when
 * someone else writes in it while it is not the open room; opening it reads it. A room whose chat
 * is in its own window is read for as long as that window is open.
 */
let unread: ReadonlySet<string> = new Set()
let activeRoomId: string | null = null
let windowRoomId: string | null = null
/** False while the open room's chat is out of sight (hidden, or the member list in its place). */
let chatVisible = true
const listeners = new Set<() => void>()

function set(next: ReadonlySet<string>) {
  unread = next
  for (const listener of listeners) listener()
}

export function setActiveRoom(roomId: string | null) {
  activeRoomId = roomId
  if (roomId) markRead(roomId)
}

/** The open room's chat came into sight (which reads it) or went out of it. */
export function setChatVisible(visible: boolean) {
  chatVisible = visible
  if (visible && activeRoomId) markRead(activeRoomId)
}

/** The room whose chat is in its own window, or null once that window has closed. */
export function setWindowRoom(roomId: string | null) {
  windowRoomId = roomId
  if (roomId) markRead(roomId)
}

/**
 * Whether a message arriving in `roomId` is read as it arrives: its chat is in its own window, or
 * it is the open room and its chat is in sight (shown, in a tab that is in front).
 */
export function readOnArrival(
  roomId: string,
  open: { active: string | null; inWindow: string | null; inSight: boolean },
) {
  return roomId === open.inWindow || (roomId === open.active && open.inSight)
}

/**
 * A message arrived in `roomId`. Says whether it went unseen (its room is not the one in sight)
 * and whether it is the first to do so since the room was last read.
 */
export function noteMessage(roomId: string): { unseen: boolean; firstUnread: boolean } {
  const inSight = chatVisible && document.visibilityState === 'visible'
  if (readOnArrival(roomId, { active: activeRoomId, inWindow: windowRoomId, inSight }))
    return { unseen: false, firstUnread: false }
  if (unread.has(roomId)) return { unseen: true, firstUnread: false }
  set(new Set(unread).add(roomId))
  return { unseen: true, firstUnread: true }
}

export function markRead(roomId: string) {
  if (!unread.has(roomId)) return
  const next = new Set(unread)
  next.delete(roomId)
  set(next)
}

/** Coming back to the tab reads the open room. */
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && activeRoomId) markRead(activeRoomId)
  })
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useUnreadRooms() {
  return useSyncExternalStore(subscribe, () => unread)
}
