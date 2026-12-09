import { type Participant, ParticipantEvent } from 'livekit-client'
import { type RefObject, useEffect } from 'react'

const TICK_MS = 80

/**
 * Drives the tile's speaking ring without re-rendering React: `data-speaking` from LiveKit's
 * isSpeaking, and `--level` (0–1) from its audio level, sampled only while speaking.
 */
export function useSpeakingRing(participant: Participant, ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = ref.current
    if (!element) return
    let timer: ReturnType<typeof setInterval> | undefined
    const set = (speaking: boolean) => {
      element.dataset.speaking = String(speaking)
      clearInterval(timer)
      if (!speaking) {
        element.style.setProperty('--level', '0')
        return
      }
      timer = setInterval(() => {
        // Audio level is roughly 0–1 but speech sits low: lift it so normal talk reads.
        const level = Math.min(1, Math.sqrt(participant.audioLevel) * 1.4)
        element.style.setProperty('--level', level.toFixed(2))
      }, TICK_MS)
    }
    set(participant.isSpeaking)
    participant.on(ParticipantEvent.IsSpeakingChanged, set)
    return () => {
      clearInterval(timer)
      participant.off(ParticipantEvent.IsSpeakingChanged, set)
    }
  }, [participant, ref])
}
