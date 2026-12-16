import {
  ArrowDown01Icon,
  ArrowRight01Icon,
  Delete02Icon,
  PencilEdit02Icon,
  PlusSignIcon,
} from '@hugeicons/core-free-icons'
import { type DragEvent, useState } from 'react'
import type { Member } from '@/api/types'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { MoreMenu } from '@/components/Menu'
import type { Item, Project, Sprint } from './api'
import { FlowMark, PRIORITY_NAMES, PriorityMark, TypeGlyph } from './marks'
import { parseDay, pointsOf, rankBetween } from './sprint'

const shortDay = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
const columns = 'grid grid-cols-[minmax(0,1fr)_200px_104px_36px_28px] items-center gap-4'
const smallButton =
  'flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13px] font-medium outline-none transition-[filter,background-color,scale] duration-150 focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:scale-[0.97]'
const startButton = `${smallButton} border border-(--ts-accent)/30 bg-linear-to-b from-(--ts-accent)/[0.24] to-(--ts-accent)/[0.15] text-[#b6f5e4] hover:brightness-115`
const quietButton = `${smallButton} border border-(--ts-line) text-(--ts-text) hover:bg-white/[0.05]`

type Section = { id: string; sprint: Sprint | null; items: Item[] }
type Drop = { section: string; index: number }

/**
 * The backlog: the running sprint, the planned ones and the backlog below them, each in rank order
 * (the top of the backlog is next). Drag a row to plan it into a sprint or to change its place.
 * The channel's admins start the next sprint here and make new ones.
 */
export function BacklogView({
  items,
  sprints,
  project,
  members,
  now,
  admin,
  phone,
  onOpen,
  onPlace,
  onStart,
  onNewSprint,
  onRename,
  onDelete,
}: {
  items: Item[]
  sprints: Sprint[]
  project: Project
  members: Map<string, Member>
  now: Date
  admin: boolean
  phone: boolean
  onOpen: (item: Item) => void
  onPlace: (item: Item, sprintId: string | null, rank: number) => void
  onStart: (sprint: Sprint) => void
  onNewSprint: () => void
  onRename: (sprint: Sprint) => void
  onDelete: (sprint: Sprint) => void
}) {
  const [dragging, setDragging] = useState<Item | null>(null)
  const [drop, setDrop] = useState<Drop | null>(null)
  const [closed, setClosed] = useState<Set<string>>(() => new Set())
  const doneIds = new Set(project.statuses.filter((s) => s.category === 'done').map((s) => s.id))
  const ranked = [...items].sort((a, b) => a.rank - b.rank)
  const open = sprints.filter((sprint) => sprint.state !== 'done')
  const running = open.some((sprint) => sprint.state === 'active')
  const sections: Section[] = [
    ...open.map((sprint) => ({
      id: sprint.id,
      sprint,
      items: ranked.filter((item) => item.sprintId === sprint.id),
    })),
    {
      id: 'backlog',
      sprint: null,
      // Finished items leave the backlog; items of done sprints are their record.
      items: ranked.filter((item) => item.sprintId === null && !doneIds.has(item.statusId)),
    },
  ]
  const firstPlanned = open.find((sprint) => sprint.state === 'planned')

  const finish = (event: DragEvent) => {
    event.preventDefault()
    const section = sections.find((each) => each.id === drop?.section)
    if (dragging && drop && section) {
      const rows = section.items.filter((each) => each.id !== dragging.id)
      const sprintId = section.sprint?.id ?? null
      const from = section.items.findIndex((each) => each.id === dragging.id)
      if (!(dragging.sprintId === sprintId && from === drop.index))
        onPlace(dragging, sprintId, rankBetween(rows[drop.index - 1]?.rank, rows[drop.index]?.rank))
    }
    setDragging(null)
    setDrop(null)
  }

  return (
    <div className="-mx-2 mt-4 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2 pb-2" data-backlog>
      {sections.map((section) => {
        const rows = dragging ? section.items.filter((item) => item.id !== dragging.id) : section.items
        const slot = drop?.section === section.id ? drop.index : -1
        const shut = closed.has(section.id)
        const toggle = () =>
          setClosed((set) => {
            const next = new Set(set)
            if (!next.delete(section.id)) next.add(section.id)
            return next
          })
        return (
          <section
            key={section.id}
            aria-label={section.sprint?.name ?? 'Backlog'}
            data-section={section.sprint?.name ?? 'Backlog'}
            onDragOver={(event) => {
              if (!dragging) return
              event.preventDefault()
              if (!(event.target as HTMLElement).closest('li'))
                setDrop({ section: section.id, index: rows.length })
            }}
            onDrop={finish}
            className={`shrink-0 rounded-[16px] border transition-colors ${
              slot >= 0
                ? 'border-(--ts-accent)/25 bg-(--ts-accent)/[0.025]'
                : 'border-(--ts-line) bg-white/[0.015]'
            }`}
          >
            <SectionHead
              section={section}
              doneIds={doneIds}
              shut={shut}
              onToggle={toggle}
              phone={phone}
              admin={admin}
              canStart={!running && section.sprint?.id === firstPlanned?.id}
              onStart={onStart}
              onNewSprint={onNewSprint}
              onRename={onRename}
              onDelete={onDelete}
            />
            {!shut && (
              <ol className="flex flex-col border-t border-(--ts-line) p-1">
                {rows.map((item, index) => (
                  <li
                    key={item.id}
                    onDragOver={(event) => {
                      if (!dragging) return
                      event.preventDefault()
                      event.stopPropagation()
                      const box = event.currentTarget.getBoundingClientRect()
                      setDrop({
                        section: section.id,
                        index: event.clientY > box.top + box.height / 2 ? index + 1 : index,
                      })
                    }}
                    className={`relative ${slot === index ? 'before:absolute before:inset-x-3 before:-top-px before:h-0.5 before:rounded-full before:bg-(--ts-accent)' : ''} ${
                      slot === rows.length && index === rows.length - 1
                        ? 'after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:rounded-full after:bg-(--ts-accent)'
                        : ''
                    }`}
                  >
                    <Row
                      item={item}
                      project={project}
                      member={item.assigneeId ? members.get(item.assigneeId) : undefined}
                      done={doneIds.has(item.statusId)}
                      now={now}
                      phone={phone}
                      onOpen={() => onOpen(item)}
                      onDragStart={() => setDragging(item)}
                      onDragEnd={() => {
                        setDragging(null)
                        setDrop(null)
                      }}
                    />
                  </li>
                ))}
                {!rows.length && (
                  <li
                    className={`m-1 grid h-12 place-items-center rounded-[12px] border border-dashed text-[13px] ${
                      slot >= 0
                        ? 'border-(--ts-accent)/45 text-[#b6f5e4]'
                        : 'border-white/[0.08] text-(--ts-text-3)'
                    }`}
                  >
                    {section.sprint
                      ? phone
                        ? 'Plan items into it from their page'
                        : 'Drag items here to plan them'
                      : 'Nothing waiting. New items land here.'}
                  </li>
                )}
              </ol>
            )}
          </section>
        )
      })}
    </div>
  )
}

function SectionHead({
  section,
  doneIds,
  shut,
  onToggle,
  phone,
  admin,
  canStart,
  onStart,
  onNewSprint,
  onRename,
  onDelete,
}: {
  section: Section
  doneIds: Set<string>
  shut: boolean
  onToggle: () => void
  phone: boolean
  admin: boolean
  canStart: boolean
  onStart: (sprint: Sprint) => void
  onNewSprint: () => void
  onRename: (sprint: Sprint) => void
  onDelete: (sprint: Sprint) => void
}) {
  const { sprint, items } = section
  const total = pointsOf(items)
  const done = pointsOf(items.filter((item) => doneIds.has(item.statusId)))
  const active = sprint?.state === 'active'
  const dates =
    sprint?.startsOn && sprint.endsOn
      ? `${shortDay.format(parseDay(sprint.startsOn))} to ${shortDay.format(parseDay(sprint.endsOn))}`
      : null
  return (
    <header className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 py-2 pr-3 pl-2">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={!shut}
        className="flex h-10 min-w-0 cursor-pointer items-center gap-2 rounded-lg px-2 outline-none hover:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-(--ts-accent)"
      >
        <span className="grid text-(--ts-text-3)">
          <Icon icon={shut ? ArrowRight01Icon : ArrowDown01Icon} size={14} />
        </span>
        <span className="truncate text-[15px] leading-5 font-medium">{sprint?.name ?? 'Backlog'}</span>
      </button>
      {active && (
        <span className="flex h-6 items-center gap-1.5 rounded-full bg-(--ts-accent)/[0.12] px-2.5 text-[12px] text-[#b6f5e4]">
          <span className="size-1.5 rounded-full bg-(--ts-accent)" />
          Active
        </span>
      )}
      {dates && <span className="text-[13px] tabular-nums leading-5 text-(--ts-text-3)">{dates}</span>}
      {sprint?.goal && !phone && (
        <span className="min-w-0 flex-1 truncate text-[13px] leading-5 text-(--ts-text-2)">
          {sprint.goal}
        </span>
      )}
      {!sprint && (
        <span className="text-[13px] leading-5 text-(--ts-text-3)">
          <span className="tabular-nums">
            {items.length} {items.length === 1 ? 'item' : 'items'} · {total} pts
          </span>
          {!phone && ' · Top is next'}
        </span>
      )}
      <span className="ml-auto flex items-center gap-3">
        {sprint && (
          <span className="flex items-center gap-3">
            <span className="text-[13px] tabular-nums leading-5 text-(--ts-text-3)">
              {active
                ? `${done} of ${total} pts`
                : `${items.length} ${items.length === 1 ? 'item' : 'items'} · ${total} pts`}
            </span>
            {active && !phone && (
              <span aria-hidden className="h-1 w-32 overflow-hidden rounded-full bg-white/[0.07]">
                <span
                  className="block h-full rounded-full bg-(--ts-accent)"
                  style={{ width: `${total ? (done / total) * 100 : 0}%` }}
                />
              </span>
            )}
          </span>
        )}
        {admin && sprint && canStart && (
          <button type="button" onClick={() => onStart(sprint)} className={startButton}>
            Start sprint
          </button>
        )}
        {admin && !sprint && (
          <button type="button" onClick={onNewSprint} className={quietButton}>
            <Icon icon={PlusSignIcon} size={14} />
            New sprint
          </button>
        )}
        {admin && sprint && !active && (
          <MoreMenu
            label={`${sprint.name} options`}
            actions={[
              { label: 'Rename sprint', icon: PencilEdit02Icon, onSelect: () => onRename(sprint) },
              null,
              { label: 'Delete sprint', icon: Delete02Icon, onSelect: () => onDelete(sprint) },
            ]}
          />
        )}
      </span>
    </header>
  )
}

function Row({
  item,
  project,
  member,
  done,
  now,
  phone,
  onOpen,
  onDragStart,
  onDragEnd,
}: {
  item: Item
  project: Project
  member: Member | undefined
  done: boolean
  now: Date
  phone: boolean
  onOpen: () => void
  onDragStart: () => void
  onDragEnd: () => void
}) {
  const points = (
    <span className="tabular-nums grid h-6 min-w-6 place-items-center justify-self-end rounded-md bg-white/[0.06] px-[8px] text-[12px] text-(--ts-text-2)">
      {item.points ?? '–'}
    </span>
  )
  const face = member ? (
    <Face userId={member.id} name={member.nickname} size={phone ? 22 : 24} />
  ) : (
    <span className="sr-only">No one has it</span>
  )
  return (
    <button
      type="button"
      data-item={item.key}
      draggable={!phone}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', item.key)
        onDragStart()
      }}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      className={`w-full cursor-pointer rounded-[10px] px-3 text-left outline-none transition-colors hover:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset active:cursor-grabbing ${
        phone ? 'flex flex-col gap-1.5 py-3' : `${columns} min-h-12`
      }`}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <TypeGlyph type={item.type} />
        <span
          className={`${phone ? 'line-clamp-2' : 'truncate'} text-[14px] leading-5 ${done ? 'text-(--ts-text-2)' : 'text-(--ts-text)'}`}
        >
          {item.title}
        </span>
        <span className="shrink-0 text-[13px] tabular-nums leading-5 text-(--ts-text-3)">{item.key}</span>
      </span>
      {phone ? (
        <span className="flex items-center gap-3 pl-[26px]">
          <FlowMark item={item} project={project} now={now} />
          <span className="ml-auto flex items-center gap-2">
            <PriorityMark priority={item.priority} />
            {points}
            {face}
          </span>
        </span>
      ) : (
        <>
          <FlowMark item={item} project={project} now={now} />
          <span className="flex items-center gap-2 text-[13px] text-(--ts-text-2)">
            <PriorityMark priority={item.priority} />
            {PRIORITY_NAMES[item.priority]}
          </span>
          {points}
          <span className="flex justify-end">{face}</span>
        </>
      )}
    </button>
  )
}
