import { MicOff01Icon } from '@hugeicons/core-free-icons'
import { Icon } from '@/components/Icon'
import { LiveDot } from '@/components/Panel'
import type { VoiceRow } from './useRoomVoice'

/** The trailing state of a person in voice: live, muted or you. Speaking is the ring itself. */
export function VoiceMemberState({ row, push = true }: { row: VoiceRow; push?: boolean }) {
  const place = push ? 'ml-auto' : ''
  if (row.live)
    return (
      <span className={`${place} flex items-center gap-2 text-[13px] text-(--ts-text-2)`}>
        <LiveDot />
        Live
      </span>
    )
  if (row.muted)
    return (
      <span className={`${place} flex text-(--ts-text-3)`} role="img" aria-label="Muted">
        <Icon icon={MicOff01Icon} size={14} />
      </span>
    )
  if (row.you) return <span className={`${place} text-[13px] text-(--ts-text-3)`}>You</span>
  return null
}
