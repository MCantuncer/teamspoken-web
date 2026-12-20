import {
  Cancel01Icon,
  DragDropVerticalIcon,
  LockIcon,
  PlusSignIcon,
  SlidersHorizontalIcon,
  UserIcon,
} from '@hugeicons/core-free-icons'
import { Popover, PopoverContent, PopoverTrigger } from '@ui-sdk/react/popover'
import { type DragEvent, type KeyboardEvent, type ReactNode, useState } from 'react'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { toast } from '@/components/liquid-glass/glass-toast'
import { COLUMNS, type Column, useColumns, useViewMutations } from './api'
import { COLUMN_SPECS } from './ListView'
import { PriorityMark, StatusIcon } from './marks'

/** A small picture of what a column shows, on its tile and its add chip. */
function Sample({ column, meId, meName }: { column: Column; meId: string; meName: string }) {
  switch (column) {
    case 'flow':
      return (
        <span aria-hidden className="flex items-center gap-1">
          <span className="size-[5px] rounded-full bg-(--ts-accent)" />
          <span className="h-px w-1.5 bg-(--ts-accent)/60" />
          <span className="grid size-[18px] place-items-center rounded-full border border-(--ts-accent)/60 bg-(--ts-accent)/[0.2] text-[#b6f5e4]">
            <StatusIcon icon="pulse" size={11} />
          </span>
          <span className="h-px w-1.5 bg-white/[0.12]" />
          <span className="size-[5px] rounded-full border border-white/25" />
        </span>
      )
    case 'priority':
      return (
        <span className="flex items-center gap-1.5 text-[12px] text-(--ts-text-2)">
          <PriorityMark priority="high" size={16} />
          High
        </span>
      )
    case 'points':
      return (
        <span className="tabular-nums grid h-5 min-w-5 place-items-center rounded-md bg-white/[0.06] px-2 text-[11px] text-(--ts-text-2)">
          5
        </span>
      )
    case 'assignee':
    case 'reporter':
      return meId ? <Face userId={meId} name={meName} size={20} /> : <Icon icon={UserIcon} size={16} />
    case 'due':
      return <span className="tabular-nums text-[12px] text-(--ts-text-2)">19 Dec</span>
    case 'sprint':
      return <span className="text-[12px] text-(--ts-text-2)">Sprint 2</span>
    case 'updated':
      return <span className="tabular-nums text-[12px] text-(--ts-text-2)">2h</span>
  }
}

const tileBase =
  'group relative flex h-[88px] w-[118px] shrink-0 flex-col justify-between rounded-[12px] border bg-white/[0.03] p-2.5 text-left'

/**
 * The list's columns, as a strip of tiles to drag into order (or move with the arrow keys), each
 * with an × to take it away, and chips to add the rest. Only you see your layout; the channel's
 * admins can make theirs the project's default.
 */
export function ColumnsMenu({
  projectId,
  meId,
  meName,
  admin,
}: {
  projectId: string
  meId: string
  meName: string
  admin: boolean
}) {
  const layout = useColumns(projectId).data
  const { saveColumns, resetColumns, saveDefaultColumns } = useViewMutations(projectId)
  const [dragging, setDragging] = useState<Column | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const columns = layout?.columns ?? []
  const missing = COLUMNS.filter((column) => !columns.includes(column))
  const failed = (title: string) => (error: Error) => toast.error(title, { description: error.message })
  const save = (next: Column[]) => saveColumns.mutate(next, { onError: failed('Columns not saved') })

  const move = (column: Column, to: number) => {
    const rest = columns.filter((each) => each !== column)
    rest.splice(Math.max(0, Math.min(rest.length, to)), 0, column)
    if (rest.join() !== columns.join()) save(rest)
  }
  const onDrop = (event: DragEvent, index: number) => {
    event.preventDefault()
    const from = dragging ?? (event.dataTransfer.getData('text/plain') as Column)
    if (from) {
      const at = columns.indexOf(from)
      move(from, at < index ? index - 1 : index)
    }
    setDragging(null)
    setOver(null)
  }
  const onTileKey = (event: KeyboardEvent, column: Column, index: number) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      move(column, index + (event.key === 'ArrowLeft' ? -1 : 1))
      // Keep the focus on the tile that moved.
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>(`[data-column-tile="${column}"] [data-column-handle]`)?.focus(),
      )
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      save(columns.filter((each) => each !== column))
    }
  }

  return (
    <Popover>
      <PopoverTrigger
        aria-label="Columns"
        title="Columns"
        data-columns-open
        className="relative z-10 grid size-8 place-items-center rounded-lg text-(--ts-text-3) outline-none transition-colors duration-150 hover:bg-white/[0.06] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.1] data-[popup-open]:bg-(--ts-accent)/[0.12] data-[popup-open]:text-[#b6f5e4]"
      >
        <Icon icon={SlidersHorizontalIcon} size={16} />
      </PopoverTrigger>
      <PopoverContent
        aria-label="Columns"
        side="bottom"
        align="end"
        sideOffset={8}
        collisionPadding={12}
        className="ts-menu z-50 flex w-[min(44rem,calc(100vw-1.5rem))] flex-col rounded-[20px] outline-none"
        data-columns-menu
      >
        <div className="flex items-baseline gap-3 px-4 pt-4">
          <h3 className="text-[15px] leading-5 font-medium text-(--ts-text)">Columns</h3>
          <p className="text-[13px] leading-5 text-(--ts-text-3)">Drag to reorder, or use the arrow keys</p>
          {layout?.own && (
            <button
              type="button"
              onClick={() => resetColumns.mutate(undefined, { onError: failed('Columns not reset') })}
              className="-my-2 ml-auto flex h-8 items-center rounded-full px-3 text-[13px] text-(--ts-text-2) outline-none transition-colors duration-150 hover:bg-white/[0.06] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.1]"
            >
              Reset
            </button>
          )}
        </div>
        <ol className="flex gap-2 overflow-x-auto px-4 pt-3 pb-1" aria-label="Shown columns">
          <li className={`${tileBase} border-(--ts-line)`} aria-label="Item, always shown">
            <span aria-hidden className="flex flex-col gap-1.5 pt-1">
              <span className="h-1.5 w-16 rounded-full bg-white/25" />
              <span className="h-1.5 w-10 rounded-full bg-white/12" />
            </span>
            <span className="flex items-center gap-1.5 text-[13px] text-(--ts-text-2)">
              <Icon icon={LockIcon} size={12} />
              Item
            </span>
          </li>
          {columns.map((column, index) => (
            <li
              key={column}
              data-column-tile={column}
              draggable
              onDragStart={(event) => {
                setDragging(column)
                event.dataTransfer.effectAllowed = 'move'
                event.dataTransfer.setData('text/plain', column)
              }}
              onDragEnd={() => {
                setDragging(null)
                setOver(null)
              }}
              onDragOver={(event) => {
                event.preventDefault()
                const box = event.currentTarget.getBoundingClientRect()
                setOver(event.clientX < box.left + box.width / 2 ? index : index + 1)
              }}
              onDrop={(event) => onDrop(event, over ?? index)}
              className={`${tileBase} cursor-grab transition-[border-color,opacity,transform] duration-150 active:cursor-grabbing ${
                dragging === column
                  ? 'scale-[0.97] opacity-40'
                  : 'border-(--ts-line) hover:border-(--ts-line-lit)'
              } ${over === index && dragging && dragging !== column ? 'shadow-[-5px_0_0_-3px_var(--ts-accent)]' : ''} ${
                over === index + 1 && index === columns.length - 1 && dragging && dragging !== column
                  ? 'shadow-[5px_0_0_-3px_var(--ts-accent)]'
                  : ''
              }`}
            >
              <span className="flex h-8 items-center pr-6 pl-0.5">
                <Sample column={column} meId={meId} meName={meName} />
              </span>
              <button
                type="button"
                data-column-handle
                aria-label={`${COLUMN_SPECS[column].name}, column ${index + 1} of ${columns.length}. Left and right arrows move it.`}
                onKeyDown={(event) => onTileKey(event, column, index)}
                className="-mx-1 -mb-1 flex h-8 min-w-0 items-center gap-1.5 rounded-lg px-1 text-[13px] text-(--ts-text) outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent)"
              >
                <span className="grid shrink-0 text-(--ts-text-3)">
                  <Icon icon={DragDropVerticalIcon} size={12} />
                </span>
                <span className="truncate">{COLUMN_SPECS[column].name}</span>
              </button>
              <button
                type="button"
                aria-label={`Hide ${COLUMN_SPECS[column].name}`}
                onClick={() => save(columns.filter((each) => each !== column))}
                className="absolute top-1 right-1 grid size-8 place-items-center rounded-full text-(--ts-text-3) outline-none transition-colors duration-150 hover:bg-white/[0.08] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.12]"
              >
                <Icon icon={Cancel01Icon} size={12} />
              </button>
            </li>
          ))}
        </ol>
        {missing.length > 0 && (
          <div className="flex flex-col gap-2 px-4 pt-3">
            <h4 className="text-[12px] leading-5 text-(--ts-text-3)">Add a column</h4>
            <div className="flex flex-wrap gap-1.5">
              {missing.map((column) => (
                <AddChip
                  key={column}
                  onClick={() => save([...columns, column])}
                  label={COLUMN_SPECS[column].name}
                >
                  <Sample column={column} meId={meId} meName={meName} />
                </AddChip>
              ))}
            </div>
          </div>
        )}
        <div className="mt-4 flex items-center gap-2 border-t border-(--ts-line) py-2.5 pr-2.5 pl-4">
          <span className="grid text-(--ts-text-3)">
            <Icon icon={UserIcon} size={14} />
          </span>
          <p className="min-w-0 flex-1 truncate text-[13px] leading-5 text-(--ts-text-3)">
            {layout?.own ? 'Only you see this layout' : 'The project’s layout'}
          </p>
          {admin && (
            <button
              type="button"
              disabled={!layout || layout.projectDefault.join() === columns.join()}
              onClick={() =>
                saveDefaultColumns.mutate(columns, {
                  onSuccess: () => toast.success('Project default saved'),
                  onError: failed('Default not saved'),
                })
              }
              className="flex h-9 items-center rounded-full border border-(--ts-accent)/30 bg-gradient-to-b from-(--ts-accent)/[0.24] to-(--ts-accent)/[0.15] px-4 text-[13px] text-[#b6f5e4] outline-none transition-[opacity,transform] duration-150 focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:scale-[0.97] disabled:opacity-40 disabled:active:scale-100"
            >
              Make project default
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

function AddChip({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-column-add
      className="flex h-9 items-center gap-2 rounded-full border border-dashed border-white/20 pr-3 pl-2.5 text-[13px] text-(--ts-text-2) outline-none transition-colors duration-150 hover:border-white/35 hover:bg-white/[0.04] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.08]"
    >
      <Icon icon={PlusSignIcon} size={12} />
      {label}
      <span aria-hidden className="h-4 w-px bg-white/10" />
      <span aria-hidden className="flex items-center">
        {children}
      </span>
    </button>
  )
}
