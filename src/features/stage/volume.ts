import { VolumeHighIcon, VolumeLowIcon, VolumeOffIcon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState } from 'react'
import { voice } from '@/features/voice/session'

/** How long a level has to rest before it is the one that unmuting returns to. */
const SETTLED_MS = 300

/**
 * How loud one person is for me, 0 to 100: their voice, or the sound of their shared screen
 * (`stream`). Remembered on this device (session.ts). `toggle` silences them and brings back the
 * level they were at; a level passed on the way down to silence is not that level, so it has to
 * rest a moment to count.
 */
export function useVolume(userId: string, stream: boolean) {
  const [volume, setVolume] = useState(() =>
    Math.round((stream ? voice.getStreamVolume(userId) : voice.getVolume(userId)) * 100),
  )
  const before = useRef(volume > 0 ? volume : 100)
  // The level as it is now, for a `toggle` called from a handler that was made a render ago.
  const now = useRef(volume)
  useEffect(() => {
    if (volume === 0) return
    const timer = setTimeout(() => {
      before.current = volume
    }, SETTLED_MS)
    return () => clearTimeout(timer)
  }, [volume])
  const set = (value: number) => {
    const next = Math.min(100, Math.max(0, Math.round(value)))
    now.current = next
    setVolume(next)
    if (stream) voice.setStreamVolume(userId, next / 100)
    else voice.setVolume(userId, next / 100)
  }
  return { volume, set, toggle: () => set(now.current === 0 ? before.current : 0) }
}

/**
 * The speaker that says how loud: crossed out at silence (as a muted mic is), one wave when low,
 * two from half up.
 */
export function volumeIcon(volume: number) {
  return volume === 0 ? VolumeOffIcon : volume < 50 ? VolumeLowIcon : VolumeHighIcon
}
