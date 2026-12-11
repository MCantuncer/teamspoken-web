import { VolumeHighIcon, VolumeLowIcon, VolumeOffIcon } from '@hugeicons/core-free-icons'
import { useSyncExternalStore } from 'react'
import { voice } from '@/features/voice/session'

/** How long a level has to rest before it is the one that unmuting returns to. */
const SETTLED_MS = 300

/**
 * How loud each person is for me, shared by every control that shows it: the stream's speaker in
 * the page and in the full screen bar, and the M key, all move the same level.
 */
const listeners = new Set<() => void>()
/** The level unmuting returns to, by `keyOf`. */
const before = new Map<string, number>()
const settling = new Map<string, ReturnType<typeof setTimeout>>()
const keyOf = (userId: string, stream: boolean) => `${stream ? 'stream' : 'voice'}:${userId}`

const read = (userId: string, stream: boolean) =>
  Math.round((stream ? voice.getStreamVolume(userId) : voice.getVolume(userId)) * 100)

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Sets a level, 0 to 100. A level passed on the way down to silence is not one to return to, so it has to rest a moment to count. */
export function setVolume(userId: string, stream: boolean, value: number) {
  const next = Math.min(100, Math.max(0, Math.round(value)))
  const key = keyOf(userId, stream)
  if (stream) voice.setStreamVolume(userId, next / 100)
  else voice.setVolume(userId, next / 100)
  clearTimeout(settling.get(key))
  settling.delete(key)
  if (next > 0)
    settling.set(
      key,
      setTimeout(() => {
        settling.delete(key)
        before.set(key, next)
      }, SETTLED_MS),
    )
  for (const listener of listeners) listener()
}

/** Silences one person (or their screen) and brings back the level they were at. */
export function toggleVolume(userId: string, stream: boolean) {
  const key = keyOf(userId, stream)
  const now = read(userId, stream)
  if (now === 0) return setVolume(userId, stream, before.get(key) ?? 100)
  // A level still settling was chosen just now: it is the one to come back to.
  if (settling.has(key) || !before.has(key)) before.set(key, now)
  setVolume(userId, stream, 0)
}

/**
 * How loud one person is for me, 0 to 100: their voice, or the sound of their shared screen
 * (`stream`). Remembered on this device (session.ts).
 */
export function useVolume(userId: string, stream: boolean) {
  const volume = useSyncExternalStore(subscribe, () => read(userId, stream))
  return {
    volume,
    set: (value: number) => setVolume(userId, stream, value),
    toggle: () => toggleVolume(userId, stream),
  }
}

/**
 * The speaker that says how loud: crossed out at silence (as a muted mic is), one wave when low,
 * two from half up.
 */
export function volumeIcon(volume: number) {
  return volume === 0 ? VolumeOffIcon : volume < 50 ? VolumeLowIcon : VolumeHighIcon
}
