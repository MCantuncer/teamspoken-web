import { type Participant, Track } from 'livekit-client'
import type { User } from '@/api/types'
import { useParticipantVersion } from './useParticipantVersion'
import { VideoView } from './VideoView'

/** A screen share, across the full width of the stage, letterboxed so nothing is cropped. */
export function ScreenTile({ participant, user }: { participant: Participant; user: User | undefined }) {
  useParticipantVersion(participant)
  const track = participant.getTrackPublication(Track.Source.ScreenShare)?.track
  if (!track) return null
  const name = user?.nickname ?? participant.name ?? 'Someone'
  return (
    <figure className="relative col-span-full m-0 aspect-video max-h-[70vh] overflow-hidden rounded-2xl border border-white/[0.08] bg-black">
      <VideoView track={track} fit="contain" label={`${name}’s screen`} />
      <figcaption className="absolute bottom-2 left-2 rounded-full bg-black/55 px-2.5 py-1 text-xs font-medium backdrop-blur-md">
        {participant.isLocal ? 'Your screen' : `${name}’s screen`}
      </figcaption>
    </figure>
  )
}
