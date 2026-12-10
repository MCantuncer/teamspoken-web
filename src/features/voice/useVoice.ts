import { useSyncExternalStore } from 'react'
import { voice } from './session'

export function useVoice() {
  return useSyncExternalStore(voice.subscribe, voice.getSnapshot)
}

/** Whether I am in (or joining) this room's call. */
export function useInRoom(roomId: string | undefined) {
  const { roomId: current, status } = useVoice()
  return !!roomId && current === roomId && status !== 'idle'
}
