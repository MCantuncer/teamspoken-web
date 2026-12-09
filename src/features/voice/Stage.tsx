import { type Participant, Track } from 'livekit-client'
import { useUserMap } from '@/api/queries'
import { ParticipantTile } from './ParticipantTile'
import { ScreenTile } from './ScreenTile'
import { useVoice } from './useVoice'

/** The call: a tile per person, and screen shares across the full width above them. */
export function Stage() {
  const { participants, status, error } = useVoice()
  const users = useUserMap()
  const sharing = participants.filter((p) => p.getTrackPublication(Track.Source.ScreenShare)?.track)
  const userOf = (p: Participant) => users.get(p.identity)

  return (
    <section
      aria-label="Voice call"
      className="min-h-0 overflow-y-auto rounded-3xl border border-white/10 bg-neutral-950/40 p-3 backdrop-blur-xl"
    >
      {status === 'connecting' && participants.length === 0 ? (
        <div role="status" className="grid h-full place-items-center text-sm text-white/50">
          Connecting to voice…
        </div>
      ) : (
        <div className="grid auto-rows-[minmax(9rem,1fr)] grid-cols-[repeat(auto-fit,minmax(min(14rem,100%),1fr))] gap-3">
          {sharing.map((p) => (
            <ScreenTile key={`${p.identity}:screen`} participant={p} user={userOf(p)} />
          ))}
          {participants.map((p) => (
            <ParticipantTile key={p.identity} participant={p} user={userOf(p)} />
          ))}
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-rose-300">
          {error}
        </p>
      )}
    </section>
  )
}
