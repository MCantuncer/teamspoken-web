import { MicOff01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { type Participant, Track } from 'livekit-client'
import { useRef } from 'react'
import type { User } from '@/api/types'
import { Avatar } from '@/components/Avatar'
import { useParticipantVersion } from './useParticipantVersion'
import { useSpeakingRing } from './useSpeakingRing'
import { VideoView } from './VideoView'
import { VolumePopover } from './VolumePopover'

type Props = { participant: Participant; user: User | undefined }

export function ParticipantTile({ participant, user }: Props) {
  useParticipantVersion(participant)
  const ref = useRef<HTMLDivElement>(null)
  useSpeakingRing(participant, ref)

  const name = user?.nickname ?? participant.name ?? 'Someone'
  const camera = participant.getTrackPublication(Track.Source.Camera)
  const video = camera && !camera.isMuted ? camera.track : undefined
  const micOff = !participant.isMicrophoneEnabled
  const isRemote = !participant.isLocal

  return (
    <figure
      ref={ref}
      aria-label={`${name}${participant.isLocal ? ' (you)' : ''}${micOff ? ', muted' : ''}`}
      className="relative m-0 grid min-h-36 place-items-center overflow-hidden rounded-2xl border border-white/[0.08] bg-[radial-gradient(120%_90%_at_50%_0%,rgb(255_255_255/0.07),rgb(255_255_255/0.02))]"
      style={user ? { backgroundColor: `color-mix(in oklab, ${user.color} 14%, transparent)` } : undefined}
    >
      {video ? (
        <VideoView track={video} mirror={participant.isLocal} label={`${name}’s camera`} />
      ) : (
        <Avatar user={user ?? { nickname: name, color: '#52525b' }} size="xl" />
      )}
      <figcaption className="absolute bottom-2 left-2 flex max-w-[calc(100%-4rem)] items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 text-xs font-medium backdrop-blur-md">
        {micOff && <HugeiconsIcon icon={MicOff01Icon} aria-hidden className="size-3.5 text-rose-400" />}
        <span className="truncate">
          {name}
          {participant.isLocal && <span className="text-white/50"> (you)</span>}
        </span>
      </figcaption>
      {isRemote && (
        <div className="absolute right-2 bottom-2">
          <VolumePopover participant={participant} name={name} />
        </div>
      )}
      <span aria-hidden className="speaking-ring" />
    </figure>
  )
}
