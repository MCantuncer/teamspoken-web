import { useEffect, useState } from 'react'

export type StreamQuality = { width: number; height: number; fps: number | null }

const COMMON_FPS = [5, 10, 15, 24, 25, 30, 48, 50, 60, 90, 120, 144]

/** A measured frame rate, snapped to the common rate it is within 10% of (59.6 → 60). */
function snapFps(fps: number) {
  const near = COMMON_FPS.find((common) => Math.abs(fps - common) <= common * 0.1)
  return near ?? Math.round(fps)
}

/** `1080p60`: the plain label of a stream's real size and rate. */
export function qualityLabel(quality: StreamQuality | null) {
  if (!quality || quality.height === 0) return null
  const lines = Math.min(quality.width, quality.height)
  return `${lines}p${quality.fps ? quality.fps : ''}`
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
