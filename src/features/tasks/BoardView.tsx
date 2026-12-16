import { SlidersHorizontalIcon } from '@hugeicons/core-free-icons'
import { type DragEvent, type ReactNode, useState } from 'react'
import type { Member } from '@/api/types'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import type { Item, Project, Status } from './api'
import { PriorityMark, StatusIcon, TypeGlyph } from './marks'
import { PickMenu } from './PickMenu'
import { pointsOf, rankBetween } from './sprint'

const LIMITS = ['none', '2', '3', '4', '5', '6', '8', '10'] as const
/** Moved in the last hour and still being worked on: the card glows faintly. */
const MOVING_MS = 60 * 60_000

type Drop = { statusId: string; index: number }

/**
 * The board: one column per status of the flow, the sprint's items as cards in rank order. Drag
 * a card to another column to move it on, or up and down to change its place. A column with a
 * limit shows it as pips; it turns amber at the limit and warm over it. Admins set the limits.
 */
export function BoardView({
  items,
  project,
  members,
  now,
  admin,
  phone,
  onOpen,
  onMove,
  onLimit,
}: {
  items: Item[]
  project: Project
  members: Map<string, Member>
  now: Date
  admin: boolean
  phone: boolean
  onOpen: (item: Item) => void
  onMove: (item: Item, statusId: string, rank: number) => void
  onLimit: (status: Status, limit: number | null) => void
}) {
  const [dragging, setDragging] = useState<Item | null>(null)
  const [drop, setDrop] = useState<Drop | null>(null)
  const byStatus = new Map(project.statuses.map((status) => [status.id, [] as Item[]]))
  for (const item of [...items].sort((a, b) => a.rank - b.rank)) byStatus.get(item.statusId)?.push(item)

  const finish = (event: DragEvent) => {
    event.preventDefault()
    if (dragging && drop) {
      const column = (byStatus.get(drop.statusId) ?? []).filter((each) => each.id !== dragging.id)
      const before = column[drop.index - 1]
      const after = column[drop.index]
      const from = (byStatus.get(dragging.statusId) ?? []).findIndex((each) => each.id === dragging.id)
      const stays = dragging.statusId === drop.statusId && drop.index === from
      if (!stays) onMove(dragging, drop.statusId, rankBetween(before?.rank, after?.rank))
    }
    setDragging(null)
    setDrop(null)
  }

  return (
    <div
      // A phone stacks the columns: one status under the other, read top to bottom.
      className={`-mx-2 mt-4 min-h-0 flex-1 gap-3 px-2 pb-2 ${
        phone
          ? 'flex flex-col overflow-y-auto'
          : 'grid auto-cols-[minmax(200px,1fr)] grid-flow-col overflow-x-auto'
      }`}
      data-board
    >
      {project.statuses.map((status, place) => {
        const cards = byStatus.get(status.id) ?? []
        // Where the dragged card would land, counted without it.
        const others = dragging ? cards.filter((card) => card.id !== dragging.id) : cards
        const slot = drop?.statusId === status.id ? drop.index : -1
        const done = status.category === 'done'
        return (
          <section
            key={status.id}
            aria-label={status.name}
            data-column={status.name}
            onDragOver={(event) => {
              if (!dragging) return
              event.preventDefault()
              // Below the last card: the end of the column.
              if (
                event.target === event.currentTarget ||
                (event.target as HTMLElement).dataset.columnEnd !== undefined
              )
                setDrop({ statusId: status.id, index: others.length })
            }}
            onDrop={finish}
            className={`flex flex-col rounded-[16px] border transition-colors ${phone ? 'shrink-0' : 'min-h-0'} ${
              slot >= 0
                ? 'border-(--ts-accent)/25 bg-(--ts-accent)/[0.03]'
                : 'border-(--ts-line) bg-white/[0.015]'
            }`}
          >
            <ColumnHead
              status={status}
              count={cards.length}
              points={pointsOf(cards)}
              admin={admin}
              first={place === 0}
              onLimit={(limit) => onLimit(status, limit)}
            />
            <ol
              className={`flex flex-col gap-2 px-2 pb-2 ${phone ? '' : 'min-h-0 flex-1 overflow-y-auto'}`}
              data-column-end
            >
              {others.map((item, index) => (
                <li
                  key={item.id}
                  className="flex flex-col gap-2"
                  onDragOver={(event) => {
                    if (!dragging) return
                    event.preventDefault()
                    event.stopPropagation()
                    const box = event.currentTarget.getBoundingClientRect()
                    const below = event.clientY > box.top + box.height / 2
                    setDrop({ statusId: status.id, index: below ? index + 1 : index })
                  }}
                >
                  {slot === index && <Slot />}
                  <Card
                    item={item}
                    member={item.assigneeId ? members.get(item.assigneeId) : undefined}
                    done={done}
                    moving={
                      !done &&
                      status.category === 'doing' &&
                      now.getTime() - Date.parse(item.statusAt) < MOVING_MS
                    }
                    phone={phone}
                    onOpen={() => onOpen(item)}
                    onDragStart={() => setDragging(item)}
                    onDragEnd={() => {
                      setDragging(null)
                      setDrop(null)
                    }}
                  />
                  {slot === others.length && index === others.length - 1 && <Slot />}
                </li>
              ))}
              {slot === 0 && others.length === 0 && <Slot />}
              {!cards.length && !dragging && (
                <li className="grid h-16 place-items-center rounded-[12px] border border-dashed border-white/[0.08] text-[13px] text-(--ts-text-3)">
                  Nothing here
                </li>
              )}
            </ol>
          </section>
        )
      })}
    </div>
  )
}

function Slot() {
  return (
    <div
      aria-hidden
      className="h-[76px] shrink-0 rounded-[12px] border border-dashed border-(--ts-accent)/40 bg-(--ts-accent)/[0.05]"
    />
  )
}

/** A column's head: its bead, name and count, its limit as pips, and its points. */
function ColumnHead({
  status,
  count,
  points,
  admin,
  first,
  onLimit,
}: {
  status: Status
  count: number
  points: number
  admin: boolean
  first: boolean
  onLimit: (limit: number | null) => void
}) {
  const limit = status.wipLimit
  const over = limit !== null && count > limit
  const at = limit !== null && count === limit
  const tone = over ? 'text-[#ff8a73]' : at ? 'text-[#f5c26b]' : 'text-(--ts-text-3)'
  const editable = admin && !first && status.category !== 'done'
  const mark = limit !== null && (
    <span className={`flex shrink-0 items-center gap-1.5 text-[12px] leading-5 ${tone}`} data-limit>
      <span aria-hidden className="flex items-center gap-[3px]">
        {Array.from({ length: Math.min(limit, 10) }, (_, index) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: pips have no identity.
            key={index}
            className={`h-2.5 w-[3px] rounded-full ${index < count ? 'bg-current' : 'bg-white/[0.12]'}`}
          />
        ))}
      </span>
      <span aria-hidden className="tabular-nums">
        {count}/{limit}
      </span>
      <span className="sr-only">
        {over ? `over by ${count - limit}` : at ? 'at its limit' : `limit ${limit}`}
      </span>
    </span>
  )
  // Admins set the limit from the pips, or from a quiet button while there is none.
  const limitMenu = (children: ReactNode) => (
    <PickMenu
      label={`Limit for ${status.name}`}
      value={limit === null ? 'none' : (String(limit) as (typeof LIMITS)[number])}
      options={LIMITS.map((value) => ({ value, label: value === 'none' ? 'No limit' : `At most ${value}` }))}
      onPick={(value) => onLimit(value === 'none' ? null : Number(value))}
      align="end"
      className={`flex h-8 shrink-0 cursor-pointer items-center rounded-full text-(--ts-text-3) outline-none hover:bg-white/[0.07] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) data-[popup-open]:bg-white/[0.07] ${
        limit === null ? 'w-8 justify-center' : 'px-2'
      }`}
    >
      {children}
    </PickMenu>
  )
  const lit =
    status.category === 'done'
      ? 'border-white/15 text-(--ts-text-2)'
      : 'border-(--ts-accent)/45 bg-(--ts-accent)/[0.12] text-[#b6f5e4]'
  return (
    <header className="flex h-12 shrink-0 items-center gap-2 pr-1.5 pl-3">
      <span className={`grid size-6 shrink-0 place-items-center rounded-full border ${lit}`}>
        <StatusIcon icon={status.icon} size={13} />
      </span>
      <span className="min-w-0 truncate text-[14px] leading-5 font-medium">{status.name}</span>
      {limit === null && (
        <span className="text-[13px] tabular-nums leading-5 text-(--ts-text-3)">{count}</span>
      )}
      {limit !== null && (editable ? limitMenu(mark) : mark)}
      <span className="ml-auto shrink-0 text-[13px] tabular-nums leading-5 text-(--ts-text-3)">
        {points} pts
      </span>
      {limit === null && editable ? (
        limitMenu(<Icon icon={SlidersHorizontalIcon} size={14} />)
      ) : (
        <span className="w-1.5" />
      )}
    </header>
  )
}

function Card({
  item,
  member,
  done,
  moving,
  phone,
  onOpen,
  onDragStart,
  onDragEnd,
}: {
  item: Item
  member: Member | undefined
  done: boolean
  moving: boolean
  phone: boolean
  onOpen: () => void
  onDragStart: () => void
  onDragEnd: () => void
}) {
  return (
    <button
      type="button"
      data-card={item.key}
      draggable={!phone}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', item.key)
        onDragStart()
      }}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      className={`flex w-full cursor-pointer flex-col gap-2.5 rounded-[12px] border bg-(--ts-raised) p-3 text-left outline-none transition-[border-color,background-color,box-shadow] hover:bg-white/[0.06] focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:cursor-grabbing ${
        moving
          ? 'border-(--ts-accent)/35 shadow-[0_6px_24px_-8px_color-mix(in_srgb,var(--ts-accent)_35%,transparent)]'
          : 'border-(--ts-line)'
      }`}
    >
      <span
        className={`line-clamp-2 text-[14px] leading-5 ${done ? 'text-(--ts-text-2)' : 'text-(--ts-text)'}`}
      >
        {item.title}
      </span>
      <span className="flex h-6 items-center gap-2">
        <TypeGlyph type={item.type} size={14} />
        <span
          className={`text-[13px] tabular-nums leading-5 text-(--ts-text-3) ${done ? 'line-through decoration-white/25' : ''}`}
        >
          {item.key}
        </span>
        <span className="ml-auto flex items-center gap-2">
          <PriorityMark priority={item.priority} size={16} />
          {item.points !== null && (
            <span className="tabular-nums grid h-6 min-w-6 place-items-center rounded-md bg-white/[0.06] px-[8px] text-[12px] text-(--ts-text-2)">
              {item.points}
            </span>
          )}
          {member ? (
            <Face userId={member.id} name={member.nickname} size={22} />
          ) : (
            <span className="sr-only">No one has it</span>
          )}
        </span>
      </span>
    </button>
  )
}
