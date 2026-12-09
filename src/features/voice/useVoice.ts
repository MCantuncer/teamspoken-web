import { useSyncExternalStore } from 'react'
import { voice } from './session'

export function useVoice() {
  return useSyncExternalStore(voice.subscribe, voice.getSnapshot)
}
