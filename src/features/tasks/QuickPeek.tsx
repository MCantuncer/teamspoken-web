import { Cancel01Icon } from '@hugeicons/core-free-icons'
import type { KeyboardEvent } from 'react'
import type { Member } from '@/api/types'
import { DialogContent, DialogTitle } from '@/components/Dialog'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { GlassDialog, GlassDialogClose } from '@/components/liquid-glass/glass-dialog'
import type { DialogController } from '@/lib/dialog'
import type { Item, ItemPatch, Project } from './api'
import {
  assigneeOptions,
  NO_ONE,
  pointOptions,
  pointsFrom,
  pointsValue,
  priorityOptions,
  statusOptions,
} from './fields'
import { FlowMark, PRIORITY_NAMES, PriorityMark, TypeGlyph } from './marks'
import { PickMenu } from './PickMenu'

const dueWords = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })

const day = (offset: number) => {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const dueOptions = () => [
  { value: day(0), label: 'Today' },
  { value: day(1), label: 'Tomorrow' },
  { value: day(7), label: 'In a week' },
  { value: day(14), label: 'In two weeks' },
  { value: 'none', label: 'No due date' },
]

const tile =
  'flex min-w-0 flex-1 flex-col gap-1.5 rounded-[12px] border border-(--ts-line) bg-white/[0.03] px-3 pt-2 pb-2.5 text-left outline-none transition-colors duration-150 hover:border-(--ts-line-lit) hover:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.08] data-[popup-open]:border-(--ts-accent)/50 data-[popup-open]:bg-(--ts-accent)/[0.06]'
const kbd =
  'grid h-5 place-items-center rounded-[5px] border border-white/15 px-2 text-[11px] leading-none text-(--ts-text-3)'

/** The letter keys that open a field from anywhere in the peek. */
const KEYS: Record<string, string> = { s: 'status', p: 'priority', e: 'points', a: 'assignee', d: 'due' }

/**
 * Quick peek (Space on an item): the item's key, title and place in the flow, its four everyday
 * fields as tiles with a letter key each (P priority, E points, A who, D due; S the status), and
 * its description. J and K walk to the next and previous item with the peek open, Enter opens the
 * full page, Escape closes. A change saves at once.
 */
export function QuickPeek({
  controller,
  item,
  project,
  members,
  now,
  onSave,
  onOpen,
  onStep,
}: {
  controller: DialogController
  item: Item | null
  project: Project
  members: Member[]
  now: Date
  onSave: (item: Item, patch: ItemPatch) => void
  onOpen: (item: Item) => void
  onStep: (by: 1 | -1) => void
}) {
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!item || event.metaKey || event.ctrlKey || event.altKey) return
    const key = event.key.toLowerCase()
    if (key === 'j' || key === 'arrowdown') {
      event.preventDefault()
      onStep(1)
    } else if (key === 'k' || key === 'arrowup') {
      event.preventDefault()
      onStep(-1)
    } else if (key === 'enter' && !(event.target as HTMLElement).closest('button')) {
      event.preventDefault()
      onOpen(item)
    } else if (KEYS[key]) {
      const trigger = event.currentTarget.querySelector<HTMLButtonElement>(`[data-pick="${KEYS[key]}"]`)
      if (!trigger) return
      event.preventDefault()
      trigger.focus()
      trigger.click()
    }
  }

  return (
    <GlassDialog controller={controller}>
      <DialogContent className="w-[min(36rem,calc(100%-2rem))] text-[13px]">
        {item && (
          // biome-ignore lint/a11y/noStaticElementInteractions: the keys are shortcuts; every one has a button too
          <div
            className="flex flex-col gap-4 outline-none"
            onKeyDown={onKeyDown}
            data-peek={item.key}
            tabIndex={-1}
            // biome-ignore lint/a11y/noAutofocus: the peek holds the keys (J, K, P…), so it takes the focus, not the Open button.
            autoFocus
          >
            <Body item={item} project={project} members={members} now={now} onSave={onSave} onOpen={onOpen} />
          </div>
        )}
      </DialogContent>
    </GlassDialog>
  )
}

function Body({
  item,
  project,
  members,
  now,
  onSave,
  onOpen,
}: {
  item: Item
  project: Project
  members: Member[]
  now: Date
  onSave: (item: Item, patch: ItemPatch) => void
  onOpen: (item: Item) => void
}) {
  const assignee = members.find((member) => member.id === item.assigneeId)
  const status = project.statuses.find((each) => each.id === item.statusId)
  return (
    <>
      <div className="flex items-center gap-2">
        <TypeGlyph type={item.type} />
        <span className="tabular-nums text-[13px] leading-5 text-(--ts-text-3)">{item.key}</span>
        <button
          type="button"
          onClick={() => onOpen(item)}
          className="ml-auto flex h-8 items-center gap-2 rounded-full border border-(--ts-line) bg-white/[0.04] pr-1.5 pl-3 text-[13px] text-(--ts-text) outline-none transition-colors duration-150 hover:bg-white/[0.07] focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.1]"
        >
          Open
          <kbd className={kbd}>↵</kbd>
        </button>
        <GlassDialogClose
          aria-label="Close"
          className="grid size-8 place-items-center rounded-full text-(--ts-text-2) outline-none transition-colors duration-150 hover:bg-white/[0.06] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.1]"
        >
          <Icon icon={Cancel01Icon} size={16} />
        </GlassDialogClose>
      </div>
      <DialogTitle className="!text-[22px] !leading-7 !font-semibold tracking-[-0.01em] text-balance">
        {item.title}
      </DialogTitle>
      <PickMenu
        label={`Status: ${status?.name ?? ''}`}
        pick="status"
        value={item.statusId}
        options={statusOptions(project)}
        onPick={(statusId) => onSave(item, { statusId })}
        className="-mx-2 -my-1 flex min-h-9 max-w-full items-center gap-2 self-start rounded-lg px-2 py-1 outline-none transition-colors duration-150 hover:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.08]"
      >
        <FlowMark item={item} project={project} now={now} />
        <kbd className={kbd}>S</kbd>
      </PickMenu>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="flex min-w-0">
          <PickMenu
            label={`Priority: ${PRIORITY_NAMES[item.priority]}`}
            pick="priority"
            value={item.priority}
            options={priorityOptions()}
            onPick={(priority) => onSave(item, { priority })}
            className={tile}
          >
            <TileHead name="Priority" letter="P" />
            <span className="flex min-w-0 items-center gap-2 text-[15px] leading-6 text-(--ts-text)">
              <PriorityMark priority={item.priority} />
              <span className="truncate">{PRIORITY_NAMES[item.priority]}</span>
            </span>
          </PickMenu>
        </div>
        <div className="flex min-w-0">
          <PickMenu
            label={`Points: ${item.points ?? 'none'}`}
            pick="points"
            value={pointsValue(item.points)}
            options={pointOptions()}
            onPick={(value) => onSave(item, { points: pointsFrom(value) })}
            className={tile}
          >
            <TileHead name="Points" letter="E" />
            <span
              className={`tabular-nums text-[15px] leading-6 ${item.points === null ? 'text-(--ts-text-3)' : 'text-(--ts-text)'}`}
            >
              {item.points ?? 'None'}
            </span>
          </PickMenu>
        </div>
        <div className="flex min-w-0">
          <PickMenu
            label={`Assignee: ${assignee?.nickname ?? 'no one'}`}
            pick="assignee"
            value={item.assigneeId ?? NO_ONE}
            options={assigneeOptions(members)}
            onPick={(id) => onSave(item, { assigneeId: id === NO_ONE ? null : id })}
            className={tile}
          >
            <TileHead name="Who" letter="A" />
            <span className="flex min-w-0 items-center gap-2 text-[15px] leading-6">
              {assignee ? (
                <>
                  <Face userId={assignee.id} name={assignee.nickname} size={22} />
                  <span className="truncate text-(--ts-text)">{assignee.nickname}</span>
                </>
              ) : (
                <span className="text-(--ts-text-3)">No one</span>
              )}
            </span>
          </PickMenu>
        </div>
        <div className="flex min-w-0">
          <PickMenu
            label={`Due: ${item.dueOn ?? 'none'}`}
            pick="due"
            value={item.dueOn ?? 'none'}
            options={dueOptions()}
            onPick={(value) => onSave(item, { dueOn: value === 'none' ? null : value })}
            className={tile}
            align="end"
          >
            <TileHead name="Due" letter="D" />
            <span
              className={`truncate tabular-nums text-[15px] leading-6 ${item.dueOn ? 'text-(--ts-text)' : 'text-(--ts-text-3)'}`}
            >
              {item.dueOn ? dueWords.format(new Date(`${item.dueOn}T12:00`)) : 'None'}
            </span>
          </PickMenu>
        </div>
      </div>
      {item.description.trim() && (
        <p className="line-clamp-4 text-[15px] leading-6 whitespace-pre-line text-pretty text-(--ts-text-2)">
          {item.description}
        </p>
      )}
      <div className="-mx-6 -mb-4 flex items-center gap-2 border-t border-(--ts-line) px-6 py-3 text-[13px] leading-5 text-(--ts-text-3)">
        <kbd className={kbd}>J</kbd>
        <kbd className={kbd}>K</kbd>
        <span className="truncate">Next item, peek stays open</span>
        <span className="ml-auto flex shrink-0 items-center gap-2">
          <kbd className={kbd}>Esc</kbd>
          Close
        </span>
      </div>
    </>
  )
}

function TileHead({ name, letter }: { name: string; letter: string }) {
  return (
    <span className="flex w-full items-center justify-between gap-2 text-[12px] leading-5 text-(--ts-text-3)">
      {name}
      <kbd className={kbd}>{letter}</kbd>
    </span>
  )
}
