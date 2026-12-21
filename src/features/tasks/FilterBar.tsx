import {
  BookmarkAdd02Icon,
  Calendar03Icon,
  Cancel01Icon,
  PlusSignIcon,
  Search01Icon,
  UserIcon,
} from '@hugeicons/core-free-icons'
import { Popover, PopoverContent, PopoverTrigger } from '@ui-sdk/react/popover'
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import type { Member } from '@/api/types'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { toast } from '@/components/liquid-glass/glass-toast'
import { isTyping } from '@/features/shortcuts/keys'
import { type Filter, ITEM_TYPES, type Item, PRIORITIES, useViewMutations, useViews, type View } from './api'
import { DUE_NAMES, isActive, priorityWords, tidy } from './filter'
import { PRIORITY_NAMES, PriorityMark, TYPE_NAMES, TypeGlyph } from './marks'

const DUES = ['overdue', 'today', 'week', 'none'] as const

const kbd =
  'grid h-5 place-items-center rounded-[5px] border border-white/15 px-2 text-[11px] leading-none text-(--ts-text-3)'

/** A chip that turns on and off; on is a tinted mint. */
const toggleChip = (on: boolean) =>
  `flex h-8 shrink-0 items-center gap-2 rounded-full border px-3 text-[13px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:scale-[0.97] ${
    on
      ? 'border-(--ts-accent)/40 bg-gradient-to-b from-(--ts-accent)/[0.2] to-(--ts-accent)/[0.12] text-[#b6f5e4]'
      : 'border-(--ts-line) bg-white/[0.03] text-(--ts-text-2) hover:border-(--ts-line-lit) hover:bg-white/[0.06] hover:text-(--ts-text)'
  }`

const toggle = <T,>(list: T[] | undefined, value: T) =>
  list?.includes(value) ? list.filter((each) => each !== value) : [...(list ?? []), value]

/** Built-in views everyone has; one's own saved views follow them. */
const builtIns = (meId: string): { id: string; name: string; icon: typeof UserIcon; filter: Filter }[] => [
  { id: 'mine', name: 'My work', icon: UserIcon, filter: { people: [meId] } },
  { id: 'week', name: 'Due this week', icon: Calendar03Icon, filter: { due: 'week' } },
  { id: 'no-one', name: 'No one has it', icon: UserIcon, filter: { people: ['none'] } },
]

const same = (a: Filter, b: Filter) => JSON.stringify(tidy(a)) === JSON.stringify(tidy(b))

/**
 * Above the items: a search field (/), the people as faces to tap, the filter's parts as chips
 * with an ×, and Filter, which holds saved views and every choice. Save as a view keeps the
 * current filter under a name, for me only.
 */
export function FilterBar({
  projectId,
  filter,
  onChange,
  members,
  meId,
  phone,
  shown,
  total,
  epics,
}: {
  projectId: string
  filter: Filter
  onChange: (filter: Filter) => void
  members: Member[]
  meId: string
  phone: boolean
  shown: number
  total: number
  /** The project's epics, to filter by. */
  epics: Item[]
}) {
  const search = useRef<HTMLInputElement>(null)
  const nameOf = (id: string) => members.find((member) => member.id === id)?.nickname ?? 'Someone'

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target))
        return
      if (document.querySelector('[role=dialog], [role=menu]')) return
      event.preventDefault()
      search.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const active = isActive(filter)
  return (
    <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2" data-filter-bar>
      <label
        className={`flex h-10 min-w-0 items-center rounded-full border bg-white/[0.03] pr-2 pl-3 transition-colors duration-150 focus-within:border-(--ts-accent)/50 focus-within:bg-white/[0.05] ${
          filter.text ? 'border-(--ts-accent)/40' : 'border-(--ts-line) hover:border-(--ts-line-lit)'
        } ${phone ? 'flex-1' : 'w-72'}`}
      >
        <span className="grid shrink-0 text-(--ts-text-3)">
          <Icon icon={Search01Icon} size={16} />
        </span>
        <input
          ref={search}
          type="search"
          aria-label="Search items"
          placeholder="Search items"
          value={filter.text ?? ''}
          onChange={(event) => onChange({ ...filter, text: event.target.value })}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && filter.text) {
              event.stopPropagation()
              onChange({ ...filter, text: '' })
            }
          }}
          maxLength={100}
          className="h-full min-w-0 flex-1 bg-transparent px-2 text-[13px] text-(--ts-text) outline-none placeholder:text-(--ts-text-3) [&::-webkit-search-cancel-button]:hidden"
        />
        {!phone && !filter.text && <kbd className={kbd}>/</kbd>}
      </label>
      {!phone && members.length > 1 && (
        <fieldset className="m-0 flex min-w-0 items-center border-0 p-0">
          <legend className="sr-only">People</legend>
          {members.slice(0, 6).map((member) => {
            const on = !!filter.people?.includes(member.id)
            return (
              <button
                key={member.id}
                type="button"
                aria-pressed={on}
                aria-label={`Items ${member.nickname} has`}
                title={member.nickname}
                onClick={() => onChange({ ...filter, people: toggle(filter.people, member.id) })}
                className={`grid size-8 place-items-center rounded-[9px] outline-none transition-[opacity,transform] duration-150 focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:scale-95 ${
                  filter.people?.length && !on ? 'opacity-45 hover:opacity-80' : 'hover:-translate-y-px'
                }`}
              >
                <span
                  className={`grid rounded-[7px] ${on ? 'shadow-[0_0_0_2px_var(--ts-bg),0_0_0_3.5px_var(--ts-accent)]' : ''}`}
                >
                  <Face userId={member.id} name={member.nickname} size={26} />
                </span>
              </button>
            )
          })}
        </fieldset>
      )}
      {!phone && <Chips filter={filter} onChange={onChange} nameOf={nameOf} epics={epics} />}
      <FilterMenu
        epics={epics}
        projectId={projectId}
        filter={filter}
        onChange={onChange}
        members={members}
        meId={meId}
        phone={phone}
      />
      {active && (
        <p
          className="ml-auto shrink-0 text-[13px] leading-5 text-(--ts-text-3)"
          data-filter-count
          aria-live="polite"
        >
          <span className="tabular-nums text-(--ts-text-2)">{shown}</span> of{' '}
          <span className="tabular-nums">{total}</span> match
        </p>
      )}
    </div>
  )
}

/** The filter's parts, each with an × that drops it. */
function Chips({
  filter,
  onChange,
  nameOf,
  epics,
}: {
  filter: Filter
  onChange: (filter: Filter) => void
  nameOf: (id: string) => string
  epics: Item[]
}) {
  const chips: { key: string; mark?: ReactNode; label: string; drop: () => void }[] = []
  for (const id of filter.people ?? []) {
    chips.push({
      key: `p-${id}`,
      mark:
        id === 'none' ? (
          <span className="size-5 rounded-[4.4px] border border-dashed border-white/25" />
        ) : (
          <Face userId={id} name={nameOf(id)} size={20} />
        ),
      label: id === 'none' ? 'No one' : nameOf(id),
      drop: () => onChange({ ...filter, people: filter.people?.filter((each) => each !== id) }),
    })
  }
  if (filter.priorities?.length) {
    const top = (['highest', 'high', 'medium', 'low'] as const).find((each) =>
      filter.priorities?.includes(each),
    )
    chips.push({
      key: 'priority',
      mark: top && <PriorityMark priority={top} />,
      label: priorityWords(filter.priorities),
      drop: () => onChange({ ...filter, priorities: [] }),
    })
  }
  if (filter.types?.length) {
    const first = filter.types[0]
    chips.push({
      key: 'types',
      mark: first && <TypeGlyph type={first} />,
      label: filter.types.map((type) => TYPE_NAMES[type]).join(', '),
      drop: () => onChange({ ...filter, types: [] }),
    })
  }
  if (filter.epics?.length) {
    chips.push({
      key: 'epics',
      mark: <TypeGlyph type="epic" size={14} />,
      label: filter.epics
        .map((id) => (id === 'none' ? 'No epic' : (epics.find((each) => each.id === id)?.title ?? 'An epic')))
        .join(', '),
      drop: () => onChange({ ...filter, epics: [] }),
    })
  }
  if (filter.due) {
    chips.push({
      key: 'due',
      mark: (
        <span className="grid text-[#b6f5e4]">
          <Icon icon={Calendar03Icon} size={14} />
        </span>
      ),
      label: DUE_NAMES[filter.due],
      drop: () => onChange({ ...filter, due: undefined }),
    })
  }
  return (
    <>
      {chips.map((chip) => (
        <span
          key={chip.key}
          data-filter-chip
          className="flex h-8 shrink-0 items-center gap-2 rounded-full border border-(--ts-accent)/35 bg-(--ts-accent)/[0.08] pl-2 text-[13px] text-(--ts-text)"
        >
          {chip.mark}
          <span className="max-w-40 truncate">{chip.label}</span>
          <button
            type="button"
            aria-label={`Remove ${chip.label}`}
            onClick={chip.drop}
            className="grid size-8 place-items-center rounded-full text-(--ts-text-3) outline-none transition-colors duration-150 hover:bg-white/[0.06] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.1]"
          >
            <Icon icon={Cancel01Icon} size={12} />
          </button>
        </span>
      ))}
    </>
  )
}

function FilterMenu({
  epics,
  projectId,
  filter,
  onChange,
  members,
  meId,
  phone,
}: {
  epics: Item[]
  projectId: string
  filter: Filter
  onChange: (filter: Filter) => void
  members: Member[]
  meId: string
  phone: boolean
}) {
  const [open, setOpen] = useState(false)
  const [naming, setNaming] = useState(false)
  const [name, setName] = useState('')
  const views = useViews(projectId).data ?? []
  const { createView, deleteView } = useViewMutations(projectId)
  const active = isActive(filter)
  const count = [
    filter.people?.length,
    filter.priorities?.length ? 1 : 0,
    filter.types?.length ? 1 : 0,
    filter.due ? 1 : 0,
  ].reduce<number>((sum, each) => sum + (each ?? 0), 0)

  const save = (event: FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || !active) return
    createView.mutate(
      { name: trimmed, filter: tidy(filter) },
      {
        onSuccess: (view) => {
          toast.success('View saved', { description: view.name })
          setNaming(false)
          setName('')
        },
        onError: (error) => toast.error('View not saved', { description: error.message }),
      },
    )
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setNaming(false)
      }}
    >
      <PopoverTrigger
        data-filter-open
        className="flex h-8 shrink-0 items-center gap-2 rounded-full border border-dashed border-white/20 pr-3 pl-2.5 text-[13px] text-(--ts-text-2) outline-none transition-colors duration-150 hover:border-white/35 hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.06] data-[popup-open]:border-(--ts-accent)/50 data-[popup-open]:text-(--ts-text)"
      >
        <Icon icon={PlusSignIcon} size={14} />
        Filter
        {phone && count > 0 && <span className="tabular-nums text-[#b6f5e4]">{count}</span>}
      </PopoverTrigger>
      <PopoverContent
        aria-label="Filter items"
        side="bottom"
        align={phone ? 'end' : 'start'}
        sideOffset={8}
        collisionPadding={12}
        className="ts-menu z-50 flex max-h-[min(36rem,calc(100dvh-6rem))] w-[min(28rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-[20px] outline-none"
        data-filter-menu
      >
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-4">
          <Section title="Saved views">
            {builtIns(meId).map((view) => (
              <button
                key={view.id}
                type="button"
                aria-pressed={same(filter, view.filter)}
                onClick={() => onChange(same(filter, view.filter) ? {} : view.filter)}
                className={toggleChip(same(filter, view.filter))}
              >
                <Icon icon={view.icon} size={14} />
                {view.name}
              </button>
            ))}
            {views.map((view) => (
              <SavedView
                key={view.id}
                view={view}
                on={same(filter, view.filter)}
                onApply={() => onChange(same(filter, view.filter) ? {} : view.filter)}
                onDelete={() =>
                  deleteView.mutate(view, {
                    onError: (error) => toast.error('View not deleted', { description: error.message }),
                  })
                }
              />
            ))}
          </Section>
          <Section title="People">
            {members.map((member) => {
              const on = !!filter.people?.includes(member.id)
              return (
                <button
                  key={member.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onChange({ ...filter, people: toggle(filter.people, member.id) })}
                  className={`${toggleChip(on)} pl-1.5`}
                >
                  <Face userId={member.id} name={member.nickname} size={20} />
                  <span className="max-w-32 truncate">{member.nickname}</span>
                </button>
              )
            })}
            <button
              type="button"
              aria-pressed={!!filter.people?.includes('none')}
              onClick={() => onChange({ ...filter, people: toggle(filter.people, 'none') })}
              className={`${toggleChip(!!filter.people?.includes('none'))} pl-1.5`}
            >
              <span className="size-5 rounded-[4.4px] border border-dashed border-white/25" />
              No one
            </button>
          </Section>
          <Section title="Priority">
            {PRIORITIES.map((priority) => {
              const on = !!filter.priorities?.includes(priority)
              return (
                <button
                  key={priority}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onChange({ ...filter, priorities: toggle(filter.priorities, priority) })}
                  className={`${toggleChip(on)} pl-2`}
                >
                  <PriorityMark priority={priority} />
                  {PRIORITY_NAMES[priority]}
                </button>
              )
            })}
          </Section>
          <Section title="Type">
            {ITEM_TYPES.map((type) => {
              const on = !!filter.types?.includes(type)
              return (
                <button
                  key={type}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onChange({ ...filter, types: toggle(filter.types, type) })}
                  className={`${toggleChip(on)} pl-2.5`}
                >
                  <TypeGlyph type={type} size={14} />
                  {TYPE_NAMES[type]}
                </button>
              )
            })}
          </Section>
          {epics.length > 0 && (
            <Section title="Epic">
              {[
                ...epics.map((epic) => ({ id: epic.id, name: epic.title })),
                { id: 'none', name: 'No epic' },
              ].map((epic) => {
                const on = !!filter.epics?.includes(epic.id)
                return (
                  <button
                    key={epic.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => onChange({ ...filter, epics: toggle(filter.epics, epic.id) })}
                    className={`${toggleChip(on)} ${epic.id === 'none' ? '' : 'pl-2.5'}`}
                  >
                    {epic.id !== 'none' && <TypeGlyph type="epic" size={14} />}
                    <span className="max-w-48 truncate">{epic.name}</span>
                  </button>
                )
              })}
            </Section>
          )}
          <Section title="Due">
            {DUES.map((due) => (
              <button
                key={due}
                type="button"
                aria-pressed={filter.due === due}
                onClick={() => onChange({ ...filter, due: filter.due === due ? undefined : due })}
                className={toggleChip(filter.due === due)}
              >
                {DUE_NAMES[due]}
              </button>
            ))}
          </Section>
        </div>
        <div className="flex shrink-0 items-center gap-2 border-t border-(--ts-line) px-4 py-2.5">
          {naming ? (
            <form onSubmit={save} className="flex min-w-0 flex-1 items-center gap-2">
              <input
                // biome-ignore lint/a11y/noAutofocus: the name is what Save as a view asks for.
                autoFocus
                aria-label="View name"
                placeholder="Name this view"
                value={name}
                maxLength={40}
                onChange={(event) => setName(event.target.value)}
                className="h-9 min-w-0 flex-1 rounded-full border border-(--ts-line) bg-white/[0.04] px-3.5 text-[13px] text-(--ts-text) outline-none placeholder:text-(--ts-text-3) focus:border-(--ts-accent)/50"
              />
              <button
                type="submit"
                disabled={!name.trim() || createView.isPending}
                className="flex h-9 shrink-0 items-center rounded-full border border-(--ts-accent)/30 bg-gradient-to-b from-(--ts-accent)/[0.24] to-(--ts-accent)/[0.15] px-4 text-[13px] text-[#b6f5e4] outline-none transition-[opacity,transform] duration-150 focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:scale-[0.97] disabled:opacity-50"
              >
                Save
              </button>
            </form>
          ) : (
            <>
              <button
                type="button"
                disabled={!active}
                onClick={() => onChange({})}
                className="flex h-9 items-center rounded-full px-3 text-[13px] text-(--ts-text-2) outline-none transition-colors duration-150 hover:bg-white/[0.06] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.1] disabled:opacity-40 disabled:hover:bg-transparent"
              >
                Clear all
              </button>
              <button
                type="button"
                disabled={!active}
                onClick={() => setNaming(true)}
                data-save-view
                className="ml-auto flex h-9 items-center gap-2 rounded-full px-3 text-[13px] text-(--ts-text-2) outline-none transition-colors duration-150 hover:bg-white/[0.06] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.1] disabled:opacity-40 disabled:hover:bg-transparent"
              >
                <Icon icon={BookmarkAdd02Icon} size={14} />
                Save as a view
              </button>
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2" aria-label={title}>
      <h3 className="text-[12px] leading-5 text-(--ts-text-3)">{title}</h3>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </section>
  )
}

function SavedView({
  view,
  on,
  onApply,
  onDelete,
}: {
  view: View
  on: boolean
  onApply: () => void
  onDelete: () => void
}) {
  return (
    <span className="flex shrink-0 items-center" data-saved-view>
      <button
        type="button"
        aria-pressed={on}
        onClick={onApply}
        className={`${toggleChip(on)} rounded-r-none border-r-0 pr-2`}
      >
        <Icon icon={BookmarkAdd02Icon} size={14} />
        <span className="max-w-32 truncate">{view.name}</span>
      </button>
      <button
        type="button"
        aria-label={`Delete view ${view.name}`}
        onClick={onDelete}
        className={`${toggleChip(on)} w-8 justify-center rounded-l-none border-l-0 px-0`}
      >
        <Icon icon={Cancel01Icon} size={12} />
      </button>
    </span>
  )
}
