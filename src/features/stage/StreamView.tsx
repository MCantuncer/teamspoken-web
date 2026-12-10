import type { VideoTrack } from 'livekit-client'
import { useEffect, useState } from 'react'
import { useVideoWash } from '@/lib/wash'
import { type StreamQuality, useStreamQuality } from './useStreamQuality'

type Props = {
  track: VideoTrack
  label: string
  /** The hero lights the canvas with its colours. */
  wash?: boolean
  onQuality?: (quality: StreamQuality | null) => void
  className?: string
}

/** A live screen share: the track in a <video>, letterboxed, with nothing drawn over it. */
export function StreamView({ track, label, wash = true, onQuality, className = '' }: Props) {
  const [video, setVideo] = useState<HTMLVideoElement | null>(null)
  const quality = useStreamQuality(video)
  useVideoWash(wash ? video : null)

  useEffect(() => {
    onQuality?.(quality)
  }, [quality, onQuality])

  useEffect(() => {
    if (!video) return
    track.attach(video)
    return () => {
      track.detach(video)
    }
  }, [track, video])

  return (
    <video
      ref={setVideo}
      aria-label={label}
      muted
      playsInline
      autoPlay
      className={`block size-full bg-black object-contain ${className}`}
    />
  )
}
