import { Add01Icon, ArrowRight01Icon } from '@hugeicons/core-free-icons'
import { type FormEvent, type ReactNode, useState } from 'react'
import { Link } from 'react-router'
import type { Member } from '@/api/types'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { toast } from '@/components/liquid-glass/glass-toast'
import { type Item, type ItemType, isWork, type Project, useTaskMutations } from './api'
import { childrenOf, progressOf, subtaskCounts } from './family'
import { FlowMark, PRIORITY_NAMES, PriorityMark, TYPE_NAMES, TypeGlyph } from './marks'

const itemPath = (item: Item) => `/c/${encodeURIComponent(item.channelId)}/tasks/${item.key}`
const percent = new Intl.NumberFormat('en-GB', { style: 'percent', maximumFractionDigits: 0 })

/**
 * Where an item sits: "In epic Onboarding" for work, "Sub-task of ATL-121 Welcome screen" for a
 * sub-task. Both link up the tree.
 */
export function ParentLine({ item, items }: { item: Item; items: Item[] }) {
  const parent = item.parentId ? items.find((each) => each.id === item.parentId) : undefined
  if (!parent) return null
  return (
    <Link
      to={itemPath(parent)}
      data-item-parent
      className="-mx-2 flex min-h-8 w-fit max-w-full items-center gap-2 rounded-lg px-2 focus-visible:ring-inset text-[13px] leading-5 text-(--ts-text-2) outline-none transition-colors hover:bg-white/[0.05] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.08]"
    >
      <span className="shrink-0 text-(--ts-text-3)">
        {item.type === 'subtask' ? 'Sub-task of' : 'In epic'}
      </span>
      <TypeGlyph type={parent.type} size={14} />
      <span className="min-w-0 truncate text-(--ts-text)">{parent.title}</span>
      <span className="ts-nums shrink-0 text-[12px] text-(--ts-text-3)">{parent.key}</span>
    </Link>
  )
}

/**
 * The top of an epic's page: how much of its points are done, big, and a bar with one segment per
 * status of the flow, lit where work sits, with the count under each.
 */
export function EpicProgress({ epic, project, items }: { epic: Item; project: Project; items: Item[] }) {
  const progress = progressOf(epic.id, items, project.statuses)
  const byPoints = progress.points > 0
  return (
    <section aria-label="Progress" className="flex flex-col gap-3" data-epic-progress>
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-[40px] leading-[44px] tabular-nums font-semibold tracking-[-0.02em] text-(--ts-text)">
          {percent.format(progress.share)}
        </span>
        <span className="text-[14px] leading-5 text-(--ts-text-2)">
          {!progress.count
            ? 'Nothing in this epic yet'
            : byPoints
              ? `of ${progress.points} ${progress.points === 1 ? 'point' : 'points'} done`
              : `of ${progress.count} ${progress.count === 1 ? 'item' : 'items'} done`}
        </span>
      </p>
      <ol className="grid auto-cols-fr grid-flow-col gap-1.5">
        {progress.byStatus.map(({ status, count }) => {
          const done = status.category === 'done'
          return (
            <li key={status.id} className="flex min-w-0 flex-col gap-2">
              <span
                aria-hidden
                className={`h-[3px] rounded-full ${
                  !count ? 'bg-white/[0.08]' : done ? 'bg-(--ts-accent)' : 'bg-(--ts-accent)/55'
                }`}
              />
              <span className="flex min-w-0 items-baseline gap-1.5 text-[12px] leading-4">
                <span className={`ts-nums ${count ? 'text-(--ts-text)' : 'text-(--ts-text-3)'}`}>
                  {count}
                </span>
                <span className="truncate text-(--ts-text-3)">{status.name}</span>
              </span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

/**
 * An epic's work as a tree: each story, task and bug with where it is in the flow, its priority
 * and who has it; its sub-tasks open under it. A line at the end adds work to the epic.
 */
export function EpicTree({
  epic,
  project,
  items,
  members,
  now,
}: {
  epic: Item
  project: Project
  items: Item[]
  members: Map<string, Member>
  now: Date
}) {
  const work = childrenOf(items, epic.id).filter((each) => each.type !== 'subtask')
  const counts = subtaskCounts(items, project.statuses)
  const [open, setOpen] = useState<Set<string>>(() => new Set())
  const toggle = (id: string) =>
    setOpen((before) => {
      const next = new Set(before)
      if (!next.delete(id)) next.add(id)
      return next
    })
  return (
    <section
      aria-label="In this epic"
      className="@container rounded-[16px] border border-(--ts-line)"
      data-epic-tree
    >
      <ul className="flex flex-col">
        {work.map((item) => {
          const count = counts.get(item.id)
          const expanded = open.has(item.id)
          return (
            <li key={item.id} className="border-b border-(--ts-line)">
              <FamilyRow
                item={item}
                project={project}
                member={item.assigneeId ? members.get(item.assigneeId) : undefined}
                now={now}
                lead={
                  count ? (
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-label={`${expanded ? 'Hide' : 'Show'} sub-tasks of ${item.key}`}
                      onClick={() => toggle(item.id)}
                      className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-(--ts-text-3) outline-none hover:bg-white/[0.07] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.1]"
                    >
                      <span className={`grid transition-transform ${expanded ? 'rotate-90' : ''}`}>
                        <Icon icon={ArrowRight01Icon} size={14} />
                      </span>
                    </button>
                  ) : (
                    <span className="w-8 shrink-0" />
                  )
                }
                note={count ? `${count.done} of ${count.all} sub-tasks` : undefined}
              />
              {expanded && (
                <ul className="flex flex-col pb-1">
                  {childrenOf(items, item.id).map((sub) => (
                    <li key={sub.id} className="relative pl-8">
                      <span aria-hidden className="absolute top-0 bottom-0 left-[23px] w-px bg-white/[0.1]" />
                      <FamilyRow
                        item={sub}
                        project={project}
                        member={sub.assigneeId ? members.get(sub.assigneeId) : undefined}
                        now={now}
                        quiet
                      />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          )
        })}
      </ul>
      <AddLine parent={epic} type="task" placeholder="Add a task to this epic" />
    </section>
  )
}

/** An item's sub-tasks on its page, done of all, with a line to add one. */
export function SubTasks({
  item,
  project,
  items,
  members,
  now,
}: {
  item: Item
  project: Project
  items: Item[]
  members: Map<string, Member>
  now: Date
}) {
  if (!isWork(item.type)) return null
  const subs = childrenOf(items, item.id)
  const done = subs.filter(
    (each) => project.statuses.find((status) => status.id === each.statusId)?.category === 'done',
  ).length
  return (
    <section aria-labelledby="subtasks-title" className="flex flex-col gap-2" data-subtasks>
      <h2 id="subtasks-title" className="flex items-baseline gap-2 text-[13px] leading-5 text-(--ts-text-3)">
        Sub-tasks
        {subs.length > 0 && (
          <span className="ts-nums">
            {done} of {subs.length} done
          </span>
        )}
      </h2>
      <div className="@container rounded-[16px] border border-(--ts-line)">
        {subs.length > 0 && (
          <ul className="flex flex-col border-b border-(--ts-line) py-1">
            {subs.map((sub) => (
              <li key={sub.id}>
                <FamilyRow
                  item={sub}
                  project={project}
                  member={sub.assigneeId ? members.get(sub.assigneeId) : undefined}
                  now={now}
                  quiet
                />
              </li>
            ))}
          </ul>
        )}
        <AddLine parent={item} type="subtask" placeholder="Add a sub-task" />
      </div>
    </section>
  )
}

/** One row of the tree: the title links to the item; the flow, priority and face sit on the right. */
function FamilyRow({
  item,
  project,
  member,
  now,
  lead,
  note,
  quiet,
}: {
  item: Item
  project: Project
  member: Member | undefined
  now: Date
  lead?: ReactNode
  note?: string
  quiet?: boolean
}) {
  return (
    <div data-family-row={item.key} className="flex items-center gap-1 pl-2">
      {lead}
      <Link
        to={itemPath(item)}
        className={`flex min-w-0 flex-1 items-center gap-3 rounded-[12px] px-2 outline-none transition-colors hover:bg-white/[0.03] focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset active:bg-white/[0.05] ${
          quiet ? 'min-h-12' : 'min-h-14'
        }`}
      >
        <TypeGlyph type={item.type} size={16} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex min-w-0 items-baseline gap-2">
            <span
              className={`min-w-0 truncate text-[14px] leading-5 ${quiet ? 'text-(--ts-text-2)' : 'text-(--ts-text)'}`}
            >
              {item.title}
            </span>
            {/* On a narrow page the key gives its room to the title. */}
            <span className="ts-nums hidden shrink-0 text-[12px] leading-5 text-(--ts-text-3) @[420px]:inline">
              {item.key}
            </span>
          </span>
          {note && <span className="ts-nums text-[12px] leading-4 text-(--ts-text-3)">{note}</span>}
        </span>
        <span className="hidden w-[208px] shrink-0 @[560px]:flex">
          <FlowMark item={item} project={project} now={now} />
        </span>
        <span className="hidden w-[96px] shrink-0 items-center gap-2 text-[13px] text-(--ts-text-2) @[720px]:flex">
          <PriorityMark priority={item.priority} size={16} />
          {PRIORITY_NAMES[item.priority]}
        </span>
        <span className="grid w-6 shrink-0 place-items-center">
          {member ? (
            <Face userId={member.id} name={member.nickname} size={22} />
          ) : (
            <span className="sr-only">No one has it</span>
          )}
        </span>
      </Link>
    </div>
  )
}

/** A line at the end of a list that adds a child in one go: type, Enter, and it is there. */
function AddLine({ parent, type, placeholder }: { parent: Item; type: ItemType; placeholder: string }) {
  const { createItem } = useTaskMutations()
  const [title, setTitle] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const clean = title.trim()
    if (!clean || createItem.isPending) return
    createItem.mutate(
      { projectId: parent.projectId, input: { type, title: clean, parentId: parent.id } },
      {
        onSuccess: () => setTitle(''),
        onError: (error) => toast.error(`${TYPE_NAMES[type]} not added`, { description: error.message }),
      },
    )
  }
  return (
    <form
      onSubmit={submit}
      className="flex min-h-12 items-center gap-3 pr-3 pl-4 has-[:focus-visible]:bg-white/[0.02]"
    >
      <span aria-hidden className="grid shrink-0 text-(--ts-text-3)">
        <Icon icon={Add01Icon} size={16} />
      </span>
      <input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        aria-label={placeholder}
        placeholder={placeholder}
        maxLength={200}
        className="h-10 min-w-0 flex-1 bg-transparent px-2 text-[14px] text-(--ts-text) outline-none placeholder:text-(--ts-text-3)"
      />
      {title.trim() && <span className="shrink-0 text-[12px] text-(--ts-text-3)">Enter to add</span>}
    </form>
  )
}
