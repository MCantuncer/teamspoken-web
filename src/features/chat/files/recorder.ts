import { useCallback, useEffect, useRef, useState } from 'react'

/** Voice messages stop here and are sent as they are. */
export const MAX_RECORDING_MS = 120_000
/** Opus at 48 kbps: clear speech, about 360 KB a minute. */
const BITRATE = 48_000
/** Shorter than this is a slip of the finger, not a message. */
export const MIN_RECORDING_MS = 700

/** The first type this browser can record: Opus in WebM (Chrome, Firefox), else MP4 (Safari). */
export function recordingType(
  supports: (type: string) => boolean = (type) => MediaRecorder.isTypeSupported(type),
) {
  return ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4'].find(
    supports,
  )
}

export const canRecord = () =>
  typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && !!recordingType()

export type Recording = { blob: Blob; type: string; durationMs: number }

type State = { phase: 'idle' } | { phase: 'starting' } | { phase: 'recording'; startedAt: number }

/**
 * Records one voice message from the microphone. `finish` gives the recording, `cancel` drops it;
 * either way the microphone is let go at once (its light goes off). At the two minute limit the
 * recording finishes by itself and goes to `onLimit`.
 */
export function useRecorder(onLimit: (recording: Recording) => void) {
  const [state, setState] = useState<State>({ phase: 'idle' })
  const [elapsed, setElapsed] = useState(0)
  const recorder = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const chunks = useRef<Blob[]>([])
  const startedAt = useRef(0)
  const limit = useRef(onLimit)
  limit.current = onLimit

  const release = useCallback(() => {
    for (const track of stream.current?.getTracks() ?? []) track.stop()
    stream.current = null
    recorder.current = null
    setState({ phase: 'idle' })
    setElapsed(0)
  }, [])

  const stop = useCallback(
    (keep: boolean) =>
      new Promise<Recording | null>((resolve) => {
        const current = recorder.current
        if (!current || current.state === 'inactive') {
          release()
          return resolve(null)
        }
        const durationMs = Math.min(Date.now() - startedAt.current, MAX_RECORDING_MS)
        current.onstop = () => {
          const type = current.mimeType.split(';')[0] || 'audio/webm'
          const blob = new Blob(chunks.current, { type })
          chunks.current = []
          release()
          resolve(keep && durationMs >= MIN_RECORDING_MS && blob.size > 0 ? { blob, type, durationMs } : null)
        }
        current.stop()
      }),
    [release],
  )

  const start = useCallback(async () => {
    if (recorder.current) return
    setState({ phase: 'starting' })
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      })
      stream.current = media
      const next = new MediaRecorder(media, { mimeType: recordingType(), audioBitsPerSecond: BITRATE })
      chunks.current = []
      next.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.current.push(event.data)
      }
      recorder.current = next
      // Chunks every second, so a long recording is not one buffer at the end.
      next.start(1000)
      startedAt.current = Date.now()
      setState({ phase: 'recording', startedAt: startedAt.current })
    } catch (error) {
      release()
      throw error
    }
  }, [release])

  const recording = state.phase === 'recording'
  useEffect(() => {
    if (!recording) return
    const tick = setInterval(() => {
      const ms = Date.now() - startedAt.current
      setElapsed(ms)
      if (ms >= MAX_RECORDING_MS) {
        void stop(true).then((result) => result && limit.current(result))
      }
    }, 200)
    return () => clearInterval(tick)
  }, [recording, stop])

  // Leaving the room (or the page) mid-recording drops it and lets the microphone go.
  useEffect(() => () => void stop(false), [stop])

  return {
    phase: state.phase,
    elapsed,
    start,
    finish: () => stop(true),
    cancel: () => void stop(false),
  }
}

/** 0:07, 1:42: a recording's or a voice message's length. */
export function formatDuration(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
