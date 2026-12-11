import { VolumeHighIcon, VolumeLowIcon, VolumeOffIcon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState } from 'react'
import { RangeSlider } from '@/components/liquid-glass/controls/RangeSlider'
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
  useEffect(() => {
    if (volume === 0) return
    const timer = setTimeout(() => {
      before.current = volume
    }, SETTLED_MS)
    return () => clearTimeout(timer)
  }, [volume])
  const set = (value: number) => {
    const next = Math.min(100, Math.max(0, Math.round(value)))
    setVolume(next)
    if (stream) voice.setStreamVolume(userId, next / 100)
    else voice.setVolume(userId, next / 100)
  }
  return { volume, set, toggle: () => set(volume === 0 ? before.current : 0) }
}

/**
 * The speaker that says how loud: crossed out at silence (as a muted mic is), one wave when low,
 * two from half up.
 */
export function volumeIcon(volume: number) {
  return volume === 0 ? VolumeOffIcon : volume < 50 ? VolumeLowIcon : VolumeHighIcon
}

/**
 * The kit's slider as a bare track: its label is kept for screen readers (`ts-slider-bare`,
 * app.css) and its number is left out. The thumb turns to glass while it is held.
 */
export function VolumeSlider({
  label,
  value,
  onChange,
}: {
  label: string
  value: number
  onChange: (value: number) => void
}) {
  return (
    <div className="ts-slider-bare w-full">
      <RangeSlider
        label={label}
        showValue={false}
        value={value}
        onChange={onChange}
        min={0}
        max={100}
        color="#4FE3C1"
        theme="dark"
        size="sm"
      />
    </div>
  )
}
