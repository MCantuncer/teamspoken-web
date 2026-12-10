import { useCallback, useState } from 'react'
import { useMe, useMemberMap } from '@/api/queries'
import type { MyChannel, Room } from '@/api/types'
import { useRoomVoice } from '@/features/channel/useRoomVoice'
import type { VoiceScreen } from '@/features/voice/session'
import { useVoice } from '@/features/voice/useVoice'
import { qualityLabel, type StreamQuality } from './useStreamQuality'

export type StageMode = 'live' | 'call' | 'connecting' | 'preview' | 'empty'

/** Everything the stage of a room shows, desktop or phone. */
export function useStage(channel: MyChannel, room: Room) {
  const voice = useVoice()
  const me = useMe().data
  const members = useMemberMap(channel.id)
  const people = useRoomVoice(room, members, me?.id)
  const here = voice.roomId === room.id && voice.status !== 'idle'
  const connecting = here && voice.status === 'connecting'
  const screens = here ? voice.screens : []
  const [chosen, setChosen] = useState<string | null>(null)
  // The first live screen is the hero, unless someone picked another that is still live.
  const hero: VoiceScreen | undefined = screens.find((screen) => screen.identity === chosen) ?? screens[0]
  const [quality, setQualityState] = useState<StreamQuality | null>(null)
  const setQuality = useCallback((next: StreamQuality | null) => setQualityState(next), [])

  const mode: StageMode = connecting
    ? 'connecting'
    : hero
      ? 'live'
      : here
        ? 'call'
        : people.length
          ? 'preview'
          : 'empty'

  const heroName = hero
    ? hero.isLocal
      ? 'Your screen'
      : `${members.get(hero.identity)?.nickname ?? hero.name}’s screen`
    : ''
  const nameOf = (screen: VoiceScreen) =>
    screen.isLocal ? 'You' : (members.get(screen.identity)?.nickname ?? screen.name)
  const aspect = quality && quality.width > 0 && quality.height > 0 ? quality.width / quality.height : 16 / 9

  return {
    mode,
    here,
    people,
    screens,
    hero,
    heroName,
    nameOf,
    colorOf: (userId: string) => members.get(userId)?.color,
    choose: setChosen,
    setQuality,
    label: hero ? qualityLabel(quality) : null,
    aspect,
    reconnecting: here && voice.status === 'reconnecting',
    audioBlocked: here && voice.audioBlocked,
  }
}

export type Stage = ReturnType<typeof useStage>

/** The words on the stage's card when nothing is live. */
export function stageCopy(stage: Stage, roomName: string): { title: string; body: string } {
  switch (stage.mode) {
    case 'connecting':
      return { title: 'Connecting…', body: `Joining voice in ${roomName}.` }
    case 'call':
      return { title: 'No one is sharing', body: 'Share your screen to watch together.' }
    case 'preview': {
      const names = stage.people.map((row) => row.name)
      const who =
        names.length === 1
          ? `${names[0]} is`
          : names.length === 2
            ? `${names[0]} and ${names[1]} are`
            : `${names[0]}, ${names[1]} and ${names.length - 2} more are`
      return { title: `${who} in voice`, body: 'Join to talk and watch together.' }
    }
    default:
      return { title: `No one is in ${roomName}`, body: 'Join voice to watch together.' }
  }
}
