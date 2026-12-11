import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { LiveDot } from '@/components/Panel'
import type { VoiceRow } from '@/features/channel/useRoomVoice'
import { silence } from '@/features/channel/VoiceMemberState'
import { useArrivals } from '@/lib/useArrivals'
import { VolumePopover } from './VolumePopover'

type Props = {
  people: VoiceRow[]
  /** In the call: each other person's portrait opens their volume. */
  adjustable: boolean
  /** I am on my way in: my own portrait waits at half strength. */
  connecting?: boolean
  /** The phone's band: one size, smaller. */
  compact?: boolean
}

/**
 * Fewer people, larger portraits: the room looks full with two and still fits twelve. Each size
 * grows a little with the stage (its container), so a wide screen does not leave them small.
 */
const portraitSize = (count: number) =>
  count <= 4
    ? 'clamp(88px, 9cqw, 112px)'
    : count <= 8
      ? 'clamp(72px, 7.5cqw, 96px)'
      : 'clamp(56px, 6cqw, 72px)'

/**
 * The room itself, when no screen is live: the people in its call as large portraits. The accent
 * ring breathes around whoever speaks; a small badge says muted, deafened or live. Someone joining slides in.
 */
export function RoomPeople({ people, adjustable, connecting = false, compact = false }: Props) {
  const arrivals = useArrivals(people.map((row) => row.userId))
  // The phone's band holds four across at 56 px, and more at 44.
  const size = compact ? (people.length <= 4 ? '56px' : '44px') : portraitSize(people.length)
  return (
    <ul
      aria-label="In voice"
      className={`flex flex-wrap justify-center ${compact ? 'gap-x-2 gap-y-3' : 'gap-x-4 gap-y-6'}`}
    >
      {people.map((row) => {
        const tile = <Tile row={row} size={size} compact={compact} dim={connecting && row.you} />
        return (
          <li key={row.userId} className={arrivals.has(row.userId) ? 'ts-enter-col' : ''}>
            <div>
              {adjustable && !row.you ? (
                <VolumePopover
                  userId={row.userId}
                  name={row.name}
                  size={compact ? 40 : 32}
                  shape="rounded-2xl"
                >
                  {tile}
                </VolumePopover>
              ) : (
                tile
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

function Tile({ row, size, compact, dim }: { row: VoiceRow; size: string; compact: boolean; dim: boolean }) {
  return (
    <span
      className={`flex flex-col items-center pt-2 pb-1 transition-opacity duration-300 ${
        compact ? 'gap-2' : 'gap-3 px-2'
      } ${dim ? 'opacity-50' : ''}`}
      style={{ width: `calc(${size} + ${compact ? 16 : 32}px)` }}
    >
      <span className="relative">
        <Face userId={row.userId} color={row.color} size={size} speaking={row.speaking} ring="lg" />
        <Badge row={row} />
      </span>
      <span
        className={`max-w-full truncate text-[15px] leading-5 transition-colors duration-200 ${
          row.speaking ? 'text-(--ts-text)' : 'text-(--ts-text-2)'
        }`}
      >
        {row.you ? 'You' : row.name}
      </span>
    </span>
  )
}

/** Live, muted or deafened, on the portrait's lower right. Speaking is the ring itself. */
function Badge({ row }: { row: VoiceRow }) {
  const place = 'absolute -right-0.5 -bottom-0.5 grid size-6 place-items-center rounded-full'
  const silent = silence(row)
  if (row.live)
    return (
      <span role="img" aria-label="Live" className={`${place} bg-(--ts-bg)`}>
        <LiveDot />
      </span>
    )
  if (silent)
    return (
      <span
        role="img"
        aria-label={silent.label}
        className={`${place} bg-(--ts-raised) text-(--ts-text-2) ring-2 ring-(--ts-bg)`}
      >
        <Icon icon={silent.icon} size={12} />
      </span>
    )
  return null
}
