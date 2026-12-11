import { useSyncExternalStore } from 'react'

/**
 * Unread rooms, kept on this device only (the API has no read state). A room becomes unread when
 * someone else writes in it while it is not the open room; opening it reads it.
 */
let unread: ReadonlySet<string> = new Set()
let activeRoomId: string | null = null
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

/** A message arrived in `roomId`. The open room, while its chat is in sight, stays read. */
export function noteMessage(roomId: string) {
  if (roomId === activeRoomId && chatVisible && document.visibilityState === 'visible') return
  if (unread.has(roomId)) return
  set(new Set(unread).add(roomId))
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
