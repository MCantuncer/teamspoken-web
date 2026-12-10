import { HeadphoneMuteIcon, MicOff01Icon } from '@hugeicons/core-free-icons'
import { Icon } from '@/components/Icon'
import { LiveDot } from '@/components/Panel'
import type { VoiceRow } from './useRoomVoice'

/**
 * How a person who cannot be heard is drawn, wherever they appear: crossed headphones when they
 * hear nothing either (deafened), a crossed mic when only muted. Nothing when their mic is open.
 */
export const silence = (row: VoiceRow) =>
  row.deafened
    ? ({ icon: HeadphoneMuteIcon, label: 'Deafened' } as const)
    : row.muted
      ? ({ icon: MicOff01Icon, label: 'Muted' } as const)
      : null

/** The trailing state of a person in voice: live, muted or you. Speaking is the ring itself. */
export function VoiceMemberState({ row, push = true }: { row: VoiceRow; push?: boolean }) {
  const place = push ? 'ml-auto' : ''
  const silent = silence(row)
  if (row.live)
    return (
      <span className={`${place} flex items-center gap-2 text-[13px] text-(--ts-text-2)`}>
        <LiveDot />
        Live
      </span>
    )
  if (silent)
    return (
      <span className={`${place} flex text-(--ts-text-3)`} role="img" aria-label={silent.label}>
        <Icon icon={silent.icon} size={14} />
      </span>
    )
  if (row.you) return <span className={`${place} text-[13px] text-(--ts-text-3)`}>You</span>
  return null
}
