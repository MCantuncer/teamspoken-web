import { Cancel01Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { type KeyboardEvent, useState } from 'react'
import type { Member } from '@/api/types'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import type { BulkPatch, Item, ItemPatch, Project, Sprint } from './api'
import {
  assigneeOptions,
  BACKLOG,
  NO_ONE,
  pointOptions,
  pointsFrom,
  pointsValue,
  priorityOptions,
  sprintOptions,
  statusOptions,
} from './fields'
import { FlowMark, PRIORITY_NAMES, PriorityMark, TypeGlyph } from './marks'
import { PickMenu } from './PickMenu'

const columns = 'grid grid-cols-[32px_minmax(0,1fr)_220px_112px_40px_32px] items-center gap-4'

/** A cell that edits in place: quiet until hovered or focused, then a faint box. */
const cell =
  'relative z-10 -mx-2 flex h-9 min-w-0 items-center gap-2 rounded-lg px-2 text-[13px] outline-none transition-colors duration-150 hover:bg-white/[0.06] focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.1] data-[popup-open]:bg-white/[0.08] data-[popup-open]:ring-1 data-[popup-open]:ring-(--ts-accent)/50'

const kbd =
  'grid h-5 place-items-center rounded-[5px] border border-white/15 px-2 text-[11px] leading-none text-(--ts-text-3)'

/** Moves focus to the row `by` away from the focused one. */
function step(list: HTMLElement, by: 1 | -1) {
  const rows = [...list.querySelectorAll<HTMLButtonElement>('[data-row-open]')]
  const at = rows.indexOf(
    document.activeElement?.closest('li')?.querySelector('[data-row-open]') as HTMLButtonElement,
  )
  const next = rows[at === -1 ? 0 : Math.min(rows.length - 1, Math.max(0, at + by))]
  next?.focus()
  next?.scrollIntoView({ block: 'nearest' })
}

/**
 * The project's items as a list. On a desktop it is keyboard-first: J and K (or the arrows) walk
 * the rows, Space peeks, Enter opens, X picks a row. Priority, points and who edit in place. Picked
 * rows get the bulk bar: change status, priority, who or sprint for all of them at once.
 */
export function ListView({
  items,
  allItems,
  project,
  members,
  memberMap,
  sprints,
  now,
  phone,
  onOpen,
  onPeek,
  onSave,
  onBulk,
}: {
  items: Item[]
  /** Every item of the project, for the limits a bulk move would pass. */
  allItems: Item[]
  project: Project
  members: Member[]
  memberMap: Map<string, Member>
  sprints: Sprint[]
  now: Date
  phone: boolean
  onOpen: (item: Item) => void
  onPeek: (item: Item) => void
  onSave: (item: Item, patch: ItemPatch) => void
  onBulk: (items: Item[], patch: BulkPatch) => void
}) {
  const [picked, setPicked] = useState<Set<string>>(() => new Set())
  const chosen = items.filter((item) => picked.has(item.id))
  const toggle = (item: Item) =>
    setPicked((before) => {
      const next = new Set(before)
      if (next.has(item.id)) next.delete(item.id)
      else next.add(item.id)
      return next
    })

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const target = event.target as HTMLElement
    if (target.closest('input:not([type=checkbox]), textarea, [role=menu]')) return
    const row = target.closest<HTMLElement>('[data-item]')
    const item = row ? items.find((each) => each.key === row.dataset.item) : undefined
    const key = event.key.toLowerCase()
    if (key === 'j' || key === 'arrowdown') {
      event.preventDefault()
      step(event.currentTarget, 1)
    } else if (key === 'k' || key === 'arrowup') {
      event.preventDefault()
      step(event.currentTarget, -1)
    } else if (key === ' ' && item && target.matches('[data-row-open]')) {
      event.preventDefault()
      onPeek(item)
    } else if (key === 'x' && item) {
      event.preventDefault()
      toggle(item)
    } else if (key === 'escape' && picked.size) {
      event.preventDefault()
      setPicked(new Set())
    }
  }

  if (phone)
    return (
      <div className="-mx-2 mt-4 flex min-h-0 flex-1 flex-col overflow-y-auto" data-item-list>
        <ul className="flex flex-col pb-2">
          {items.map((item) => {
            const assignee = item.assigneeId ? memberMap.get(item.assigneeId) : undefined
            const done = project.statuses.find((s) => s.id === item.statusId)?.category === 'done'
            return (
              <li key={item.id} className="border-b border-(--ts-line)">
                <button
                  type="button"
                  data-item={item.key}
                  onClick={() => onOpen(item)}
                  className="flex w-full cursor-pointer flex-col gap-1.5 rounded-lg px-4 py-3 text-left outline-none transition-colors hover:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset active:bg-white/[0.07]"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <TypeGlyph type={item.type} />
                    <span
                      className={`line-clamp-2 text-[15px] leading-5 ${done ? 'text-(--ts-text-2)' : 'text-(--ts-text)'}`}
                    >
                      {item.title}
                    </span>
                    <span className="ts-nums shrink-0 text-[12px] leading-5 text-(--ts-text-3)">
                      {item.key}
                    </span>
                  </span>
                  <span className="flex items-center gap-3 pl-[26px]">
                    <FlowMark item={item} project={project} now={now} />
                    <span className="ml-auto flex items-center gap-2">
                      <PriorityMark priority={item.priority} />
                      {assignee && <Face userId={assignee.id} name={assignee.nickname} size={22} />}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    )

  const points = chosen.reduce((sum, item) => sum + (item.points ?? 0), 0)
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: J/K/X/Space are shortcuts over the rows' own buttons
    <div className="relative -mx-2 mt-4 flex min-h-0 flex-1 flex-col" onKeyDown={onKeyDown}>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto" data-item-list>
        <div
          className={`${columns} h-9 shrink-0 border-b border-(--ts-line) px-4 text-[13px] text-(--ts-text-3)`}
          aria-hidden
        >
          <span />
          <span>Item</span>
          <span>Where in the flow</span>
          <span>Priority</span>
          <span>Pts</span>
          <span />
        </div>
        <ul className={`flex flex-col ${chosen.length ? 'pb-24' : 'pb-2'}`}>
          {items.map((item) => (
            <Row
              key={item.id}
              item={item}
              project={project}
              members={members}
              memberMap={memberMap}
              now={now}
              picked={picked.has(item.id)}
              onToggle={() => toggle(item)}
              onOpen={() => onOpen(item)}
              onSave={(patch) => onSave(item, patch)}
            />
          ))}
        </ul>
      </div>
      {chosen.length > 0 ? (
        <BulkBar
          items={chosen}
          allItems={allItems}
          points={points}
          project={project}
          members={members}
          sprints={sprints}
          onBulk={(patch) => onBulk(chosen, patch)}
          onClear={() => setPicked(new Set())}
        />
      ) : (
        <p className="flex h-10 shrink-0 items-center gap-2 border-t border-(--ts-line) px-4 text-[12px] leading-5 text-(--ts-text-3)">
          <kbd className={kbd}>J</kbd>
          <kbd className={kbd}>K</kbd>
          <span className="mr-3">Walk</span>
          <kbd className={kbd}>Space</kbd>
          <span className="mr-3">Peek</span>
          <kbd className={kbd}>X</kbd>
          <span className="mr-3">Select</span>
          <span className="ml-auto truncate">Changes save as you go</span>
        </p>
      )}
    </div>
  )
}

function Row({
  item,
  project,
  members,
  memberMap,
  now,
  picked,
  onToggle,
  onOpen,
  onSave,
}: {
  item: Item
  project: Project
  members: Member[]
  memberMap: Map<string, Member>
  now: Date
  picked: boolean
  onToggle: () => void
  onOpen: () => void
  onSave: (patch: ItemPatch) => void
}) {
  const assignee = item.assigneeId ? memberMap.get(item.assigneeId) : undefined
  const done = project.statuses.find((s) => s.id === item.statusId)?.category === 'done'
  return (
    <li
      data-item={item.key}
      data-picked={picked || undefined}
      className={`${columns} relative min-h-14 border-b border-(--ts-line) px-4 transition-colors duration-150 hover:bg-white/[0.03] ${
        picked
          ? 'bg-(--ts-accent)/[0.05] shadow-[inset_2px_0_0_var(--ts-accent)] hover:bg-(--ts-accent)/[0.07]'
          : ''
      }`}
    >
      <label className="relative z-10 -ml-1.5 grid size-8 cursor-pointer place-items-center">
        <input
          type="checkbox"
          checked={picked}
          onChange={onToggle}
          aria-label={`Select ${item.key}`}
          className="peer absolute inset-0 cursor-pointer appearance-none rounded-lg outline-none"
        />
        <span
          aria-hidden
          className={`pointer-events-none grid size-5 place-items-center rounded-[5px] border transition-colors duration-150 peer-hover:border-white/35 peer-focus-visible:ring-2 peer-focus-visible:ring-(--ts-accent) peer-active:scale-95 ${
            picked
              ? 'border-(--ts-accent)/50 bg-gradient-to-b from-(--ts-accent)/[0.3] to-(--ts-accent)/[0.18] text-[#b6f5e4]'
              : 'border-white/20'
          }`}
        >
          {picked && <Icon icon={Tick02Icon} size={12} />}
        </span>
      </label>
      <button
        type="button"
        data-row-open
        onClick={onOpen}
        className="flex min-w-0 items-center gap-2.5 self-stretch pr-2 text-left outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-(--ts-accent) focus-visible:after:ring-inset"
      >
        <TypeGlyph type={item.type} />
        <span
          className={`truncate text-[15px] leading-5 ${done ? 'text-(--ts-text-2)' : 'text-(--ts-text)'}`}
        >
          {item.title}
        </span>
        <span className="ts-nums shrink-0 text-[12px] leading-5 text-(--ts-text-3)">{item.key}</span>
      </button>
      <FlowMark item={item} project={project} now={now} />
      <PickMenu
        label={`Priority of ${item.key}: ${PRIORITY_NAMES[item.priority]}`}
        value={item.priority}
        options={priorityOptions()}
        onPick={(priority) => onSave({ priority })}
        className={`${cell} ${done ? 'text-(--ts-text-3)' : 'text-(--ts-text-2)'}`}
      >
        <PriorityMark priority={item.priority} />
        {PRIORITY_NAMES[item.priority]}
      </PickMenu>
      <PickMenu
        label={`Points of ${item.key}: ${item.points ?? 'none'}`}
        value={pointsValue(item.points)}
        options={pointOptions()}
        onPick={(value) => onSave({ points: pointsFrom(value) })}
        className={`${cell} justify-center`}
      >
        <span
          className={`tabular-nums grid h-6 min-w-6 place-items-center rounded-md bg-white/[0.06] px-1.5 text-[12px] ${
            item.points === null ? 'text-(--ts-text-3)' : 'text-(--ts-text-2)'
          }`}
        >
          {item.points ?? '–'}
        </span>
      </PickMenu>
      <PickMenu
        label={`Assignee of ${item.key}: ${assignee?.nickname ?? 'no one'}`}
        value={item.assigneeId ?? NO_ONE}
        options={assigneeOptions(members)}
        onPick={(id) => onSave({ assigneeId: id === NO_ONE ? null : id })}
        className={`${cell} -mx-1 justify-center px-1`}
        align="end"
      >
        {assignee ? (
          <Face userId={assignee.id} name={assignee.nickname} size={24} />
        ) : (
          <span className="size-6 rounded-[5.3px] border border-dashed border-white/20" />
        )}
      </PickMenu>
    </li>
  )
}

const barButton =
  'flex h-9 shrink-0 items-center gap-2 rounded-full px-3 text-[13px] text-(--ts-text-2) outline-none transition-colors duration-150 hover:bg-white/[0.06] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.1] data-[popup-open]:bg-white/[0.08] data-[popup-open]:text-(--ts-text)'

/** Picked rows: how many and their points, then one change for all of them. */
function BulkBar({
  items,
  allItems,
  points,
  project,
  members,
  sprints,
  onBulk,
  onClear,
}: {
  items: Item[]
  allItems: Item[]
  points: number
  project: Project
  members: Member[]
  sprints: Sprint[]
  onBulk: (patch: BulkPatch) => void
  onClear: () => void
}) {
  const count = `${items.length} ${items.length === 1 ? 'item' : 'items'}`
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-3">
      <div
        role="toolbar"
        aria-label={`${items.length} selected`}
        data-bulk-bar
        className="ts-menu pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-full py-1.5 pr-1.5 pl-5"
      >
        <span className="mr-2 flex shrink-0 items-baseline gap-2 text-[13px] text-(--ts-text)">
          {items.length} selected
          <span className="tabular-nums text-[12px] text-(--ts-text-3)">{points} pts</span>
        </span>
        <span aria-hidden className="h-5 w-px shrink-0 bg-white/10" />
        <PickMenu
          label="Status"
          heading={`Move ${count} to`}
          value={null}
          options={statusOptions(project, allItems, items)}
          onPick={(statusId) => onBulk({ statusId })}
          className={barButton}
          side="top"
        >
          Status
        </PickMenu>
        <PickMenu
          label="Priority"
          heading={`Priority for ${count}`}
          value={null}
          options={priorityOptions()}
          onPick={(priority) => onBulk({ priority })}
          className={barButton}
          side="top"
        >
          Priority
        </PickMenu>
        <PickMenu
          label="Assign"
          heading={`Assign ${count} to`}
          value={null}
          options={assigneeOptions(members)}
          onPick={(id) => onBulk({ assigneeId: id === NO_ONE ? null : id })}
          className={barButton}
          side="top"
        >
          Assign
        </PickMenu>
        <PickMenu
          label="Move to sprint"
          heading={`Move ${count} to`}
          value={null}
          options={sprintOptions(sprints)}
          onPick={(value) => onBulk({ sprintId: value === BACKLOG ? null : value })}
          className={barButton}
          side="top"
          align="end"
        >
          Move to sprint
        </PickMenu>
        <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-white/10" />
        <button
          type="button"
          aria-label="Clear selection"
          title="Clear selection (Esc)"
          onClick={onClear}
          className="grid size-9 shrink-0 place-items-center rounded-full text-(--ts-text-2) outline-none transition-colors duration-150 hover:bg-white/[0.06] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.1]"
        >
          <Icon icon={Cancel01Icon} size={16} />
        </button>
      </div>
    </div>
  )
}
