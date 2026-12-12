import { useCallback, useEffect, useState } from 'react'
import { useMe, useMemberMap } from '@/api/queries'
import type { MyChannel, Room } from '@/api/types'
import { useRoomVoice } from '@/features/channel/useRoomVoice'
import { useSettings } from '@/features/settings/settingsStore'
import type { VoiceScreen } from '@/features/voice/session'
import { useVoice } from '@/features/voice/useVoice'
import { usePresenceWash } from '@/lib/wash'
import { useArrival } from './useArrival'
import { qualityDetail, qualityLabel, type StreamQuality } from './useStreamQuality'

export type StageMode = 'live' | 'call' | 'connecting' | 'preview' | 'empty'

/**
 * Everything the stage of a room shows, desktop or phone. `joining`: Join voice is turning the
 * page (useTurn.ts), so the stage is not settled in the call yet.
 */
export function useStage(channel: MyChannel, room: Room, joining = false) {
  const voice = useVoice()
  const me = useMe().data
  const members = useMemberMap(channel.id)
  const people = useRoomVoice(room, members, me?.id)
  const here = voice.roomId === room.id && voice.status !== 'idle'
  const connecting = here && voice.status === 'connecting'
  const live = here ? voice.screens : []
  // The first stream on a settled stage waits for its page turn; until then there is none.
  const arrival = useArrival(live, here && !connecting && !joining)
  const screens = arrival.waiting ? [] : live
  const [chosen, setChosen] = useState<string | null>(null)
  // The first live screen is the hero, unless someone picked another that is still live.
  const hero: VoiceScreen | undefined = screens.find((screen) => screen.identity === chosen) ?? screens[0]
  const [quality, setQualityState] = useState<StreamQuality | null>(null)
  const setQuality = useCallback((next: StreamQuality | null) => setQualityState(next), [])
  // My pen for drawing on the screen on the stage. It is put down when that screen goes or changes.
  const { drawings } = useSettings()
  const [penOn, setPenOn] = useState(false)
  const heroId = hero?.identity
  // biome-ignore lint/correctness/useExhaustiveDependencies: a change of screen is what puts it down.
  useEffect(() => setPenOn(false), [heroId])

  const mode: StageMode = connecting
    ? 'connecting'
    : hero
      ? 'live'
      : here
        ? 'call'
        : people.length
          ? 'preview'
          : 'empty'

  // The room's own light: the hues of the people in it, until a screen lights the canvas instead.
  const hues = people.flatMap((row) => row.color ?? [])
  usePresenceWash(mode === 'live' ? null : hues)

  const heroName = hero
    ? hero.isLocal
      ? 'Your screen'
      : `${members.get(hero.identity)?.nickname ?? hero.name}’s screen`
    : ''
  const nameOf = (screen: VoiceScreen) =>
    screen.isLocal ? 'You' : (members.get(screen.identity)?.nickname ?? screen.name)
  const { waiting } = arrival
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
    /** A person's name, by their id. */
    personName: (userId: string) => members.get(userId)?.nickname ?? '',
    me: me?.id,
    /** Drawing on the live screen: off for whoever turned drawings off in Settings. */
    pen: drawings ? { on: penOn && !!hero, set: setPenOn } : null,
    choose: setChosen,
    setQuality,
    /** The page turn a first stream gets, for the action button (CallControls). */
    arrival: {
      first: arrival.first,
      /** Someone else's stream is waiting to be let in: their name. */
      from: waiting && !waiting.isLocal ? nameOf(waiting) : null,
      /** My own stream is waiting: Share screen's turn is under way. */
      mine: !!waiting?.isLocal,
      letIn: arrival.letIn,
    },
    // Over my own screen the <video> plays what is captured: the label says what is sent instead.
    label: hero ? qualityLabel(hero.isLocal ? voice.sent : quality) : null,
    /** The label's picture in exact numbers, for its tooltip. */
    labelDetail: hero ? qualityDetail(hero.isLocal ? voice.sent : quality) : null,
    aspect,
    reconnecting: here && voice.status === 'reconnecting',
    audioBlocked: here && voice.audioBlocked,
  }
}

export type Stage = ReturnType<typeof useStage>

/**
 * The words on the stage when nothing is live. Most of the time there are none: the portraits say
 * who is here, and Join voice says what to do (and that it is connecting).
 */
export function stageCopy(stage: Stage): { title: string; body?: string } | null {
  if (stage.mode === 'empty') return { title: 'No one here yet', body: 'Join voice and others can drop in.' }
  if (stage.mode === 'call' && stage.people.length <= 1)
    return { title: 'Only you so far. Others can drop in any time.' }
  // The phone has no Join voice beside the people to say it.
  if (stage.mode === 'connecting') return { title: 'Connecting…' }
  return null
}
