import { useSyncExternalStore } from 'react'
import { api } from '@/api/endpoints'

/** How long "is typing" holds without a new signal: two of the sender's beats and a margin. */
const LAPSE_MS = 6000
/** How often the composer says it is still being typed in. */
const BEAT_MS = 4000

/** Room id → who is typing there → when that lapses. */
const typing = new Map<string, Map<string, number>>()
const timers = new Map<string, ReturnType<typeof setTimeout>>()
const listeners = new Set<() => void>()
/** A stable list per room for useSyncExternalStore, rebuilt only on a change. */
const snapshots = new Map<string, string[]>()
const NOBODY: string[] = []

function changed(roomId: string) {
  const people = typing.get(roomId)
  snapshots.set(roomId, people?.size ? [...people.keys()] : NOBODY)
  for (const listener of listeners) listener()
}

/** Someone else started or kept typing in a room (a `typing.started` event). */
export function noteTyping(roomId: string, userId: string) {
  const people = typing.get(roomId) ?? new Map<string, number>()
  typing.set(roomId, people)
  const isNew = !people.has(userId)
  people.set(userId, Date.now() + LAPSE_MS)
  const key = `${roomId}:${userId}`
  clearTimeout(timers.get(key))
  timers.set(
    key,
    setTimeout(() => stopTyping(roomId, userId), LAPSE_MS),
  )
  if (isNew) changed(roomId)
}

/** Their message arrived, or the signal lapsed: they are no longer typing. */
export function stopTyping(roomId: string, userId: string) {
  const key = `${roomId}:${userId}`
  clearTimeout(timers.get(key))
  timers.delete(key)
  if (typing.get(roomId)?.delete(userId)) changed(roomId)
}

/** The user ids typing in a room now, in the order they started. */
export function useTyping(roomId: string): string[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => snapshots.get(roomId) ?? NOBODY,
  )
}

let lastBeat = { roomId: '', at: 0 }

/**
 * The composer has text: tell the others, at most once every few seconds per room. A failure
 * (offline, chat turned off) is not worth a word to the person writing.
 */
export function sendTyping(roomId: string) {
  const now = Date.now()
  if (lastBeat.roomId === roomId && now - lastBeat.at < BEAT_MS) return
  lastBeat = { roomId, at: now }
  api.typing(roomId).catch(() => {})
}

/** The message went: the next keystroke starts a new beat at once. */
export function resetTyping() {
  lastBeat = { roomId: '', at: 0 }
}
