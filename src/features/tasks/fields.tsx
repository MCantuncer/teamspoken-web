import type { Member } from '@/api/types'
import { Face } from '@/components/Face'
import { type Item, PRIORITIES, type Priority, type Project, type Sprint } from './api'
import { PRIORITY_NAMES, PriorityMark, StatusIcon } from './marks'
import type { PickOption } from './PickMenu'
import { POINTS } from './sprint'

/** The choices for an item's fields, shared by the item page, the quick peek, the list and bulk edit. */

export const NO_ONE = '__none'
export const NO_POINTS = 'none'
export const BACKLOG = 'backlog'

/** A status's icon in a small mint ring. */
export function StatusRing({ icon, size = 20 }: { icon: string; size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full border border-(--ts-accent)/40 text-[#b6f5e4]"
      style={{ width: size, height: size }}
    >
      <StatusIcon icon={icon} size={Math.round(size * 0.55)} />
    </span>
  )
}

/**
 * The project's statuses. With `moving` (the items about to move), a status whose limit they would
 * pass says so: "over the limit of 4".
 */
export function statusOptions(
  project: Project,
  items?: Item[],
  moving?: Item[],
  /** The status the item is in: only the ones its flow allows from there are offered. */
  from?: string,
): PickOption<string>[] {
  const allowed = from ? (project.statuses.find((each) => each.id === from)?.moves ?? []) : []
  const statuses = allowed.length
    ? project.statuses.filter((each) => each.id === from || allowed.includes(each.id))
    : project.statuses
  return statuses.map((status) => {
    let hint: string | undefined
    if (status.wipLimit !== null && items && moving) {
      const movingIds = new Set(moving.map((item) => item.id))
      const staying = items.filter((item) => item.statusId === status.id && !movingIds.has(item.id)).length
      const arriving = moving.length
      if (staying + arriving > status.wipLimit) hint = `over the limit of ${status.wipLimit}`
    }
    return {
      value: status.id,
      label: status.name,
      mark: <StatusRing icon={status.icon} />,
      hint,
      warn: !!hint,
    }
  })
}

export function priorityOptions(): PickOption<Priority>[] {
  return [...PRIORITIES].reverse().map((each) => ({
    value: each,
    label: PRIORITY_NAMES[each],
    mark: <PriorityMark priority={each} />,
  }))
}

export function pointOptions(): PickOption<string>[] {
  return [
    { value: NO_POINTS, label: 'No points' },
    ...POINTS.map((each) => ({ value: String(each), label: `${each} ${each === 1 ? 'point' : 'points'}` })),
  ]
}

export function assigneeOptions(members: Member[]): PickOption<string>[] {
  return [
    { value: NO_ONE, label: 'No one' },
    ...members.map((member) => ({
      value: member.id,
      label: member.nickname,
      mark: <Face userId={member.id} name={member.nickname} size={22} />,
    })),
  ]
}

/** Open sprints first (the active one marked), then the backlog. */
export function sprintOptions(sprints: Sprint[]): PickOption<string>[] {
  return [
    ...sprints
      .filter((each) => each.state !== 'done')
      .map((each) => ({
        value: each.id,
        label: each.name,
        hint: each.state === 'active' ? 'Active' : undefined,
      })),
    { value: BACKLOG, label: 'Backlog' },
  ]
}

export const pointsValue = (points: number | null) => (points === null ? NO_POINTS : String(points))
export const pointsFrom = (value: string) => (value === NO_POINTS ? null : Number(value))
export const pointsWord = (points: number) => `${points} ${points === 1 ? 'point' : 'points'}`

const dayValue = (offset: number) => {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export const NO_DUE = 'none'

/** Quick due dates; the item page keeps a full date field. */
export const dueOptions = (): PickOption<string>[] => [
  { value: dayValue(0), label: 'Today' },
  { value: dayValue(1), label: 'Tomorrow' },
  { value: dayValue(7), label: 'In a week' },
  { value: dayValue(14), label: 'In two weeks' },
  { value: NO_DUE, label: 'No due date' },
]

export const dueWords = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
export const dueText = (dueOn: string) => dueWords.format(new Date(`${dueOn}T12:00`))
