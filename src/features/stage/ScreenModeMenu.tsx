import type { ScreenMode } from '@/features/voice/screenShare'
import { voice } from '@/features/voice/session'
import { useVoice } from '@/features/voice/useVoice'
import { type StreamChoice, StreamMenu } from './StreamMenu'

const MODES: readonly StreamChoice<ScreenMode>[] = [
  { value: 'smooth', name: 'Smooth', about: 'Games and video, up to 60 fps' },
  { value: 'crisp', name: 'Crisp', about: 'Text and code, sharper at 15 fps' },
]

/**
 * How my screen is sent, above my own stream. The change applies to the live share at once
 * (nobody watching sees a break) and is remembered.
 */
export function ScreenModeMenu({ within }: { within?: HTMLElement | null }) {
  const { screenMode } = useVoice()
  return (
    <StreamMenu
      title="Stream mode"
      value={screenMode}
      choices={MODES}
      onChange={(mode) => voice.setScreenMode(mode)}
      within={within}
    />
  )
}
