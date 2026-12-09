import { type Participant, ParticipantEvent } from 'livekit-client'
import { useEffect, useState } from 'react'

const EVENTS = [
  ParticipantEvent.TrackMuted,
  ParticipantEvent.TrackUnmuted,
  ParticipantEvent.TrackSubscribed,
  ParticipantEvent.TrackUnsubscribed,
  ParticipantEvent.LocalTrackPublished,
  ParticipantEvent.LocalTrackUnpublished,
  ParticipantEvent.TrackPublished,
  ParticipantEvent.TrackUnpublished,
  ParticipantEvent.ParticipantNameChanged,
] as const

/** Re-renders when a participant's tracks, mute state or name change. */
export function useParticipantVersion(participant: Participant) {
  const [version, setVersion] = useState(0)
  useEffect(() => {
    const bump = () => setVersion((v) => v + 1)
    for (const event of EVENTS) participant.on(event, bump)
    return () => {
      for (const event of EVENTS) participant.off(event, bump)
    }
  }, [participant])
  return version
}
