import {
  Bookmark02Icon,
  Bug01Icon,
  Cancel01Icon,
  InboxIcon,
  Layers01Icon,
  Link01Icon,
  NodeMoveDownIcon,
  PauseIcon,
  Rocket01Icon,
  Target02Icon,
  TestTube01Icon,
  Tick02Icon,
  UserIcon,
  ViewIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react'
import { STROKE } from '@/components/Icon'
import type { Item, ItemType, Priority, Project, Status } from './api'

/** Words for the marks, as people read them. */
export const TYPE_NAMES: Record<ItemType, string> = {
  epic: 'Epic',
  story: 'Story',
  task: 'Task',
  bug: 'Bug',
  subtask: 'Sub-task',
}
export const PRIORITY_NAMES: Record<Priority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  highest: 'Highest',
}

const TYPE_ICONS: Record<ItemType, IconSvgElement> = {
  epic: Layers01Icon,
  story: Bookmark02Icon,
  task: Tick02Icon,
  bug: Bug01Icon,
  subtask: NodeMoveDownIcon,
}

/** An epic is a soft violet, a bug warm; the rest stay quiet. */
const TYPE_TONE: Partial<Record<ItemType, string>> = { epic: 'text-[#c4b5fd]', bug: 'text-[#f2a48f]' }

/** An item's type as a quiet line glyph; a bug is warm, an epic violet. */
export function TypeGlyph({ type, size = 16 }: { type: ItemType; size?: number }) {
  return (
    <span
      aria-hidden
      data-type={type}
      className={`grid shrink-0 place-items-center ${TYPE_TONE[type] ?? 'text-(--ts-text-3)'}`}
    >
      <HugeiconsIcon icon={TYPE_ICONS[type]} size={size} strokeWidth={STROKE} absoluteStrokeWidth />
    </span>
  )
}

/**
 * Priority as a ripple, a journey of colour: Low a cool grey dot; Medium mint with one ring; High
 * amber with two; Highest coral with three. The rings are hairlines that fade outward.
 */
const RIPPLE: Record<Priority, { color: string; rings: number }> = {
  low: { color: '#8a8f98', rings: 0 },
  medium: { color: 'var(--ts-accent)', rings: 1 },
  high: { color: '#f5c26b', rings: 2 },
  highest: { color: '#ff8a73', rings: 3 },
}
const RING_OPACITY = [0.42, 0.2, 0.1]

export function PriorityMark({ priority, size = 18 }: { priority: Priority; size?: number }) {
  const { color, rings } = RIPPLE[priority]
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 18 18"
      className="shrink-0"
      data-priority={priority}
    >
      {RING_OPACITY.slice(0, rings).map((opacity, index) => (
        <circle
          key={opacity}
          cx="9"
          cy="9"
          r={4.5 + index * 2}
          fill="none"
          stroke={color}
          strokeOpacity={opacity}
          strokeWidth="0.8"
        />
      ))}
      <circle cx="9" cy="9" r="2.6" fill={color} />
    </svg>
  )
}

/** In progress: a pulse line, Speik's own. */
function Pulse({ size }: { size: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor">
      <path
        d="M3 12h4l2.5-5 5 10 2.5-5h4"
        strokeWidth={(STROKE * 24) / size}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

const STATUS_ICONS: Record<string, IconSvgElement> = {
  target: Target02Icon,
  eye: ViewIcon,
  check: Tick02Icon,
  flask: TestTube01Icon,
  inbox: InboxIcon,
  user: UserIcon,
  rocket: Rocket01Icon,
  pause: PauseIcon,
  cross: Cancel01Icon,
}

/** A status's own icon: To do a target, In progress a pulse, In review an eye, Done a check. */
export function StatusIcon({ icon, size = 14 }: { icon: string; size?: number }) {
  if (icon === 'pulse') return <Pulse size={size} />
  const svg = STATUS_ICONS[icon] ?? Target02Icon
  return <HugeiconsIcon icon={svg} size={size} strokeWidth={STROKE} absoluteStrokeWidth aria-hidden />
}

/** How long ago, short: 4m, 2h, 3d. */
export const since = (iso: string, now: Date) => {
  const minutes = Math.max(0, Math.floor((now.getTime() - Date.parse(iso)) / 60_000))
  if (minutes < 60) return `${Math.max(1, minutes)}m`
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}h`
  return `${Math.floor(minutes / (24 * 60))}d`
}
const doneDay = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })

/**
 * Where an item is in its flow: a bead track (small lit beads for the steps passed, a big lit bead
 * with the status's icon for where it is, hollow beads ahead), its status and how long it has been
 * there. A halo while it moved in the last hour. Done: a check and the day.
 */
export function FlowMark({
  item,
  project,
  now,
  showTime = true,
}: {
  item: Pick<Item, 'statusId' | 'statusAt'>
  project: Project
  now: Date
  showTime?: boolean
}) {
  const index = project.statuses.findIndex((status) => status.id === item.statusId)
  const status: Status | undefined = project.statuses[index]
  if (!status) return null
  if (status.category === 'done')
    return (
      <span className="flex items-center gap-2 text-[13px] leading-5 text-(--ts-text-2)" data-flow="done">
        <span className="grid text-(--ts-accent)">
          <HugeiconsIcon icon={Tick02Icon} size={14} strokeWidth={1.6} absoluteStrokeWidth aria-hidden />
        </span>
        {status.name}
        {showTime && (
          <span className="ts-nums text-[12px] text-(--ts-text-3)">
            {doneDay.format(new Date(item.statusAt))}
          </span>
        )}
      </span>
    )
  const fresh = now.getTime() - Date.parse(item.statusAt) < 60 * 60_000
  return (
    <span className="flex min-w-0 items-center gap-2" data-flow={status.category}>
      <span aria-hidden className="flex shrink-0 items-center">
        {project.statuses.map((each, position) => {
          if (position === index)
            return (
              <span
                key={each.id}
                className={`mx-0.5 grid size-[22px] place-items-center rounded-full border text-[#b6f5e4] ${
                  status.category === 'todo'
                    ? 'border-(--ts-accent)/45 bg-(--ts-accent)/[0.08]'
                    : 'border-(--ts-accent)/60 bg-(--ts-accent)/[0.2]'
                } ${fresh ? 'shadow-[0_0_0_3px_color-mix(in_srgb,var(--ts-accent)_14%,transparent),0_0_12px_color-mix(in_srgb,var(--ts-accent)_40%,transparent)]' : ''}`}
              >
                <StatusIcon icon={each.icon} size={13} />
              </span>
            )
          const passed = position < index
          return (
            <span key={each.id} className="flex items-center">
              {position > 0 && position !== index + 1 && (
                <span className={`h-px w-1.5 ${passed ? 'bg-(--ts-accent)/60' : 'bg-white/[0.12]'}`} />
              )}
              <span
                className={`size-[5px] rounded-full ${passed ? 'bg-(--ts-accent)' : 'border border-white/25'}`}
              />
              {position < project.statuses.length - 1 && position !== index - 1 && (
                <span className={`h-px w-1.5 ${passed ? 'bg-(--ts-accent)/60' : 'bg-white/[0.12]'}`} />
              )}
            </span>
          )
        })}
      </span>
      <span className="truncate text-[13px] leading-5 text-(--ts-text)">{status.name}</span>
      {showTime && (
        <span className="ts-nums shrink-0 text-[12px] leading-5 text-(--ts-text-3)">
          {since(item.statusAt, now)}
        </span>
      )}
    </span>
  )
}

/** Waits on an open item: an amber link and its key, "Waiting on CUP-2". */
export function WaitingMark({ on, compact = false }: { on: string; compact?: boolean }) {
  return (
    <span
      className="flex shrink-0 items-center gap-1 text-[12px] leading-5 text-[#f5c26b]"
      title={`Waiting on ${on}`}
      data-waiting={on}
    >
      <HugeiconsIcon icon={Link01Icon} size={12} strokeWidth={STROKE} absoluteStrokeWidth aria-hidden />
      {compact ? (
        <span className="sr-only">Waiting on {on}</span>
      ) : (
        <span className="ts-nums">Waiting on {on}</span>
      )}
    </span>
  )
}
