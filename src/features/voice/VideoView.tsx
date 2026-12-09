import type { Track } from 'livekit-client'
import { useEffect, useRef } from 'react'

type Props = { track: Track; mirror?: boolean; fit?: 'cover' | 'contain'; label: string }

/** Attaches a LiveKit video track to a <video> for as long as it is shown. */
export function VideoView({ track, mirror = false, fit = 'cover', label }: Props) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    track.attach(element)
    return () => {
      track.detach(element)
    }
  }, [track])
  return (
    <video
      ref={ref}
      aria-label={label}
      muted
      playsInline
      autoPlay
      className={`absolute inset-0 size-full ${fit === 'cover' ? 'object-cover' : 'object-contain'} ${
        mirror ? '-scale-x-100' : ''
      }`}
    />
  )
}
