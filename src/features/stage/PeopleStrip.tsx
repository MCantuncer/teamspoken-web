import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { LiveDot } from '@/components/Panel'
import type { VoiceRow } from '@/features/channel/useRoomVoice'
import { silence, VoiceMemberState } from '@/features/channel/VoiceMemberState'
import { useArrivals } from '@/lib/useArrivals'
import { VolumePopover } from './VolumePopover'

type Props = {
  people: VoiceRow[]
  /** In the call: each other person's chip opens their volume. */
  adjustable: boolean
  compact?: boolean
}

/** The thin row of people under the stream. Someone joining slides in. */
export function PeopleStrip({ people, adjustable, compact = false }: Props) {
  const arrivals = useArrivals(people.map((row) => row.userId))
  return (
    <ul
      aria-label="In voice"
      className={
        compact
          ? 'flex h-[72px] shrink-0 items-center justify-center gap-2 overflow-x-auto px-4'
          : 'flex min-h-10 flex-wrap items-center justify-center'
      }
    >
      {people.map((row) => {
        const chip = compact ? <PhoneChip row={row} /> : <Chip row={row} />
        return (
          <li key={row.userId} className={arrivals.has(row.userId) ? 'ts-enter-col' : ''}>
            <div>
              {adjustable && !row.you ? (
                <VolumePopover
                  userId={row.userId}
                  name={row.name}
                  size={compact ? 40 : 32}
                  overFace={!compact}
                >
                  {chip}
                </VolumePopover>
              ) : (
                chip
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

function Chip({ row }: { row: VoiceRow }) {
  return (
    <span className="flex items-center gap-2 px-3 py-1">
      <Face userId={row.userId} color={row.color} size={24} speaking={row.speaking} />
      <span className="text-[13px] whitespace-nowrap text-(--ts-text-2)">{row.name}</span>
      <VoiceMemberState row={row} push={false} />
    </span>
  )
}

/** Phone: a face over a name, with the state as a small badge on the face. */
function PhoneChip({ row }: { row: VoiceRow }) {
  const silent = silence(row)
  return (
    <span className="flex w-16 flex-col items-center gap-2">
      <span className="relative">
        <Face userId={row.userId} color={row.color} size={32} speaking={row.speaking} />
        {row.live ? (
          <span
            role="img"
            aria-label="Live"
            className="absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full bg-(--ts-bg)"
          >
            <LiveDot />
          </span>
        ) : silent ? (
          <span
            role="img"
            aria-label={silent.label}
            className="absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full bg-(--ts-raised) text-(--ts-text-2) ring-2 ring-(--ts-bg)"
          >
            <Icon icon={silent.icon} size={10} />
          </span>
        ) : null}
      </span>
      <span className="max-w-16 truncate text-[13px] leading-4 text-(--ts-text-2)">
        {row.you ? 'You' : row.name}
      </span>
    </span>
  )
}
