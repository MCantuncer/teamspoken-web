import type { WatchQuality } from '@/features/voice/screenShare'
import { voice } from '@/features/voice/session'
import { useVoice } from '@/features/voice/useVoice'
import { type StreamChoice, StreamMenu } from './StreamMenu'

const QUALITIES: readonly StreamChoice<WatchQuality>[] = [
  { value: 'full', name: 'Full', about: 'The best your screen can show' },
  { value: 'light', name: 'Light', about: 'Up to 720p, uses far less data' },
]

/**
 * How someone else's screen reaches me, above their stream: all of it, or the lighter picture for
 * a slow line. It is my choice alone (nobody else's picture changes), it applies to every screen
 * I watch, and it is remembered. The label beside it shows what arrives.
 */
export function WatchQualityMenu({ within }: { within?: HTMLElement | null }) {
  const { watchQuality } = useVoice()
  return (
    <StreamMenu
      title="Stream quality"
      value={watchQuality}
      choices={QUALITIES}
      onChange={(quality) => voice.setWatchQuality(quality)}
      within={within}
    />
  )
}
