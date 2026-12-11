import { useEffect, useState } from 'react'
import { snapFps, standardLines } from '@/features/voice/screenShare'

export type StreamQuality = { width: number; height: number; fps: number | null }

/** `1080p60`: the standard size a stream's real picture is nearest to, and its real rate. */
export function qualityLabel(quality: StreamQuality | null) {
  if (!quality || quality.width === 0 || quality.height === 0) return null
  return `${standardLines(quality.width, quality.height)}p${quality.fps ? quality.fps : ''}`
}

/** `1669 × 699, 30 frames a second`: the same stream exactly, for whoever wants it. */
export function qualityDetail(quality: StreamQuality | null) {
  if (!quality || quality.width === 0 || quality.height === 0) return null
  const rate = quality.fps ? `, ${quality.fps} frames a second` : ''
  return `${quality.width} × ${quality.height}${rate}`
}

type FrameVideo = HTMLVideoElement & {
  requestVideoFrameCallback?: (
    callback: (now: number, metadata: { presentedFrames: number }) => void,
  ) => number
  cancelVideoFrameCallback?: (handle: number) => void
}

/**
 * The size of the frames a <video> actually shows, and their rate, measured over each second
 * with `requestVideoFrameCallback` where the browser has it (size only, elsewhere).
 */
export function useStreamQuality(video: HTMLVideoElement | null): StreamQuality | null {
  const [quality, setQuality] = useState<StreamQuality | null>(null)
  useEffect(() => {
    if (!video) return
    const element = video as FrameVideo
    let handle = 0
    let windowStart = performance.now()
    let frames = 0
    let fps: number | null = null
    const report = () => {
      const { videoWidth: width, videoHeight: height } = element
      setQuality((previous) =>
        previous && previous.width === width && previous.height === height && previous.fps === fps
          ? previous
          : { width, height, fps },
      )
    }
    const onFrame = (now: number) => {
      frames += 1
      if (now - windowStart >= 1000) {
        fps = snapFps((frames * 1000) / (now - windowStart))
        frames = 0
        windowStart = now
        report()
      }
      handle = element.requestVideoFrameCallback?.(onFrame) ?? 0
    }
    handle = element.requestVideoFrameCallback?.(onFrame) ?? 0
    element.addEventListener('resize', report)
    element.addEventListener('loadedmetadata', report)
    report()
    return () => {
      element.cancelVideoFrameCallback?.(handle)
      element.removeEventListener('resize', report)
      element.removeEventListener('loadedmetadata', report)
    }
  }, [video])
  return quality
}
