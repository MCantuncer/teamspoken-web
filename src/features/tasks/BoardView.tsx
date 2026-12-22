import { ArrowRight01Icon, NodeMoveDownIcon, SlidersHorizontalIcon } from '@hugeicons/core-free-icons'
import { type DragEvent, type ReactNode, useState } from 'react'
import type { Member } from '@/api/types'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { canMove, type Item, type Project, type Status } from './api'
import { PriorityMark, StatusIcon, TypeGlyph, WaitingMark } from './marks'
import { PickMenu } from './PickMenu'
import { pointsOf, rankBetween } from './sprint'

const LIMITS = ['none', '2', '3', '4', '5', '6', '8', '10'] as const
/** Moved in the last hour and still being worked on: the card glows faintly. */
const MOVING_MS = 60 * 60_000

/** Where a dragged card would land: a column, a place in it, and with lanes on, a lane. */
type Drop = { statusId: string; index: number; lane: string }

/** The lane of work on no epic. */
const NO_EPIC = 'none'

/**
 * The board: one column per status of the flow, the sprint's items as cards in rank order. Drag
 * a card to another column to move it on, or up and down to change its place. A column with a
 * limit shows it as pips; it turns amber at the limit and warm over it. Admins set the limits.
 *
 * With lanes by epic, each epic gets a band across the columns, with work on no epic last. Drag a
 * card into another band to put it on that epic. A sub-task rides in its parent's band.
 */
export function BoardView({
  items,
  project,
  members,
  now,
  admin,
  phone,
  epics,
  laneOf,
  subtasks,
  parentKey,
  waiting,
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
  /** The lanes, in order; none for a board without lanes. */
  epics: Item[] | null
  /** An item's epic, for its lane. */
  laneOf: (item: Item) => string | null
  /** Sub-tasks done of all, per item. */
  subtasks: Map<string, { done: number; all: number }>
  /** A sub-task's parent key. */
  parentKey: (item: Item) => string | undefined
  /** Items that wait on an open blocker, with its key. */
  waiting: Map<string, string>
  onOpen: (item: Item) => void
  onMove: (item: Item, statusId: string, rank: number, epicId?: string | null) => void
  onLimit: (status: Status, limit: number | null) => void
}) {
  const [dragging, setDragging] = useState<Item | null>(null)
  const [drop, setDrop] = useState<Drop | null>(null)
  const laned = !!epics && !phone
  const laneKey = (item: Item) => (laned ? (laneOf(item) ?? NO_EPIC) : '')
  const sortedItems = [...items].sort((a, b) => a.rank - b.rank)
  const cardsOf = (statusId: string, lane: string) =>
    sortedItems.filter((item) => item.statusId === statusId && laneKey(item) === lane)
  const countOf = (statusId: string) => items.filter((item) => item.statusId === statusId)

  const finish = (event: DragEvent) => {
    event.preventDefault()
    if (dragging && drop) {
      const column = cardsOf(drop.statusId, drop.lane).filter((each) => each.id !== dragging.id)
      const before = column[drop.index - 1]
      const after = column[drop.index]
      const from = cardsOf(dragging.statusId, laneKey(dragging)).findIndex((each) => each.id === dragging.id)
      const sameLane = laneKey(dragging) === drop.lane
      const stays = sameLane && dragging.statusId === drop.statusId && drop.index === from
      // A sub-task follows its parent's epic, so it only moves along the flow.
      const epicId =
        sameLane || dragging.type === 'subtask' ? undefined : drop.lane === NO_EPIC ? null : drop.lane
      if (!stays && (sameLane || dragging.type !== 'subtask'))
        onMove(dragging, drop.statusId, rankBetween(before?.rank, after?.rank), epicId)
    }
    setDragging(null)
    setDrop(null)
  }

  const column = (status: Status, lane: string, scroll: boolean) => {
    const cards = cardsOf(status.id, lane)
    // Where the dragged card would land, counted without it.
    const others = dragging ? cards.filter((card) => card.id !== dragging.id) : cards
    const slot = drop?.statusId === status.id && drop.lane === lane ? drop.index : -1
    const done = status.category === 'done'
    // The flow does not let the dragged card go here: the column dims and takes no drop.
    const closed = !!dragging && !canMove(project, dragging.statusId, status.id)
    return {
      slot,
      closed,
      body: (
        <ol
          className={`flex flex-col gap-2 px-2 pb-2 ${scroll ? 'min-h-0 flex-1 overflow-y-auto' : 'min-h-16 flex-1'}`}
          data-column-end
        >
          {others.map((item, index) => (
            <li
              key={item.id}
              className="flex flex-col gap-2"
              onDragOver={(event) => {
                if (!dragging || closed) return
                event.preventDefault()
                event.stopPropagation()
                const box = event.currentTarget.getBoundingClientRect()
                const below = event.clientY > box.top + box.height / 2
                setDrop({ statusId: status.id, index: below ? index + 1 : index, lane })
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
                subtasks={subtasks.get(item.id)}
                parentKey={parentKey(item)}
                waitingOn={waiting.get(item.id)}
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
          {!cards.length && !dragging && !laned && (
            <li className="grid h-16 place-items-center rounded-[12px] border border-dashed border-white/[0.08] text-[13px] text-(--ts-text-3)">
              Nothing here
            </li>
          )}
        </ol>
      ),
      onDragOver: (event: DragEvent<HTMLElement>) => {
        if (!dragging || closed) return
        event.preventDefault()
        // Below the last card: the end of the column.
        if (
          event.target === event.currentTarget ||
          (event.target as HTMLElement).dataset.columnEnd !== undefined
        )
          setDrop({ statusId: status.id, index: others.length, lane })
      },
    }
  }

  const head = (status: Status, place: number) => {
    const cards = countOf(status.id)
    return (
      <ColumnHead
        status={status}
        count={cards.length}
        points={pointsOf(cards)}
        admin={admin}
        first={place === 0}
        onLimit={(limit) => onLimit(status, limit)}
      />
    )
  }

  if (laned) {
    const lanes = [
      ...(epics ?? []).map((epic) => ({ key: epic.id, epic })),
      { key: NO_EPIC, epic: null as Item | null },
    ].filter((lane) => lane.epic || items.some((item) => laneKey(item) === NO_EPIC) || !epics?.length)
    const grid = { gridTemplateColumns: `repeat(${project.statuses.length}, minmax(200px, 1fr))` }
    return (
      <div className="-mx-2 mt-4 min-h-0 flex-1 overflow-auto px-2 pb-2" data-board data-lanes>
        <div className="grid gap-x-3" style={{ ...grid, minWidth: project.statuses.length * 212 - 12 }}>
          <div
            className="sticky top-0 z-10 col-span-full grid gap-x-3 bg-(--ts-surface)"
            style={{ ...grid, gridTemplateColumns: 'subgrid' }}
          >
            {project.statuses.map((status, place) => (
              <section
                key={status.id}
                aria-label={status.name}
                data-column={status.name}
                className="rounded-[16px] border border-(--ts-line) bg-white/[0.015]"
              >
                {head(status, place)}
              </section>
            ))}
          </div>
          {lanes.map((lane) => (
            <Lane
              key={lane.key}
              epic={lane.epic}
              count={items.filter((item) => laneKey(item) === lane.key).length}
            >
              {project.statuses.map((status) => {
                const cell = column(status, lane.key, false)
                return (
                  <section
                    key={status.id}
                    aria-label={`${status.name}, ${lane.epic?.title ?? 'No epic'}`}
                    onDragOver={cell.onDragOver}
                    onDrop={finish}
                    className={`flex flex-col rounded-[14px] border pt-2 transition-[opacity,border-color,background-color] ${cell.closed ? 'opacity-40' : ''} ${
                      cell.slot >= 0
                        ? 'border-(--ts-accent)/25 bg-(--ts-accent)/[0.03]'
                        : 'border-transparent bg-white/[0.012]'
                    }`}
                  >
                    {cell.body}
                  </section>
                )
              })}
            </Lane>
          ))}
        </div>
      </div>
    )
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
        const cell = column(status, '', !phone)
        return (
          <section
            key={status.id}
            aria-label={status.name}
            data-column={status.name}
            onDragOver={cell.onDragOver}
            onDrop={finish}
            data-closed={cell.closed || undefined}
            className={`flex flex-col rounded-[16px] border transition-[opacity,border-color,background-color] ${cell.closed ? 'opacity-40' : ''} ${phone ? 'shrink-0' : 'min-h-0'} ${
              cell.slot >= 0
                ? 'border-(--ts-accent)/25 bg-(--ts-accent)/[0.03]'
                : 'border-(--ts-line) bg-white/[0.015]'
            }`}
          >
            {head(status, place)}
            {cell.body}
          </section>
        )
      })}
    </div>
  )
}

/** A band across the columns for one epic: its name, how far it is, and its cards under it. */
function Lane({ epic, count, children }: { epic: Item | null; count: number; children: ReactNode }) {
  const [open, setOpen] = useState(true)
  return (
    <section
      aria-label={epic ? `Epic ${epic.title}` : 'No epic'}
      className="col-span-full grid gap-x-3"
      style={{ gridTemplateColumns: 'subgrid' }}
      data-lane={epic?.key ?? 'none'}
    >
      <h3 className="sticky left-0 col-span-full mt-4 mb-2 w-fit">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex h-8 cursor-pointer items-center gap-2 rounded-full pr-3 pl-2 text-[13px] outline-none transition-colors hover:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.08]"
        >
          <span className={`grid text-(--ts-text-3) transition-transform ${open ? 'rotate-90' : ''}`}>
            <Icon icon={ArrowRight01Icon} size={14} />
          </span>
          {epic ? <TypeGlyph type="epic" size={14} /> : null}
          <span className="font-medium text-(--ts-text)">{epic?.title ?? 'No epic'}</span>
          {epic && <span className="ts-nums text-[12px] text-(--ts-text-3)">{epic.key}</span>}
          <span className="ts-nums text-[12px] text-(--ts-text-3)">
            {count} {count === 1 ? 'card' : 'cards'}
          </span>
        </button>
      </h3>
      {open && children}
    </section>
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
      <span aria-hidden className="ts-nums">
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
      {limit === null && <span className="ts-nums text-[12px] leading-5 text-(--ts-text-3)">{count}</span>}
      {limit !== null && (editable ? limitMenu(mark) : mark)}
      <span className="ts-nums ml-auto shrink-0 text-[12px] leading-5 text-(--ts-text-3)">{points} pts</span>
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
  subtasks,
  parentKey,
  waitingOn,
  onOpen,
  onDragStart,
  onDragEnd,
}: {
  item: Item
  member: Member | undefined
  done: boolean
  moving: boolean
  phone: boolean
  subtasks: { done: number; all: number } | undefined
  parentKey: string | undefined
  waitingOn: string | undefined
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
      {waitingOn && (
        <span className="-mt-1">
          <WaitingMark on={waitingOn} />
        </span>
      )}
      {parentKey && (
        <span className="ts-nums -mt-1 text-[12px] leading-4 text-(--ts-text-3)">
          Sub-task of {parentKey}
        </span>
      )}
      <span className="flex h-6 items-center gap-2">
        <TypeGlyph type={item.type} size={14} />
        <span
          className={`ts-nums text-[12px] leading-5 text-(--ts-text-3) ${done ? 'line-through decoration-white/25' : ''}`}
        >
          {item.key}
        </span>
        {subtasks && (
          <span
            className="ts-nums flex items-center gap-1 text-[12px] leading-5 text-(--ts-text-3)"
            title={`${subtasks.done} of ${subtasks.all} sub-tasks done`}
          >
            <Icon icon={NodeMoveDownIcon} size={12} />
            {subtasks.done}/{subtasks.all}
            <span className="sr-only">sub-tasks done</span>
          </span>
        )}
        <span className="ml-auto flex items-center gap-2">
          <PriorityMark priority={item.priority} size={16} />
          {item.points !== null && (
            <span className="ts-nums grid h-6 min-w-6 place-items-center rounded-md bg-white/[0.06] px-[8px] text-[12px] text-(--ts-text-2)">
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
