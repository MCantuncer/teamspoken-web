import {
  Add01Icon,
  ArrowDown01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Cancel01Icon,
  Delete02Icon,
  DragDropVerticalIcon,
  HierarchySquare01Icon,
  InformationCircleIcon,
  LeftToRightListBulletIcon,
} from '@hugeicons/core-free-icons'
import { type DragEvent, type KeyboardEvent, type ReactNode, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { canManage } from '@/api/queries'
import type { MyChannel } from '@/api/types'
import { fieldClass } from '@/components/Dialog'
import { Icon } from '@/components/Icon'
import { toast } from '@/components/liquid-glass/glass-toast'
import { Panel } from '@/components/Panel'
import { ToolEmpty, ToolScreen } from '@/features/channel/ToolScreen'
import { useIsPhone } from '@/lib/media'
import {
  type Category,
  type FlowDraft,
  type FlowStatus,
  type Project,
  STATUS_ICONS,
  useItems,
  useProjects,
  useTaskMutations,
} from './api'
import { type Arrow, FlowGraph } from './FlowGraph'
import { StatusRing } from './fields'
import { changesOf, draftFrom, freshName, MAX_STATUSES, ordered, problemOf, removeStatus } from './flow'
import { StatusIcon } from './marks'
import { PickMenu } from './PickMenu'

const CATEGORY_NAMES: Record<Category, string> = { todo: 'To do', doing: 'In progress', done: 'Done' }
const CATEGORY_NOTES: Record<Category, string> = {
  todo: 'Not started',
  doing: 'Counts as started on the board and in reports',
  done: 'Closes the item',
}
const LIMITS = ['none', '1', '2', '3', '4', '5', '6', '8', '10'] as const

const tinted =
  'flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full border border-(--ts-accent)/30 bg-linear-to-b from-(--ts-accent)/[0.24] to-(--ts-accent)/[0.15] px-4 text-[13px] font-medium text-[#b6f5e4] outline-none transition-[filter,scale] duration-150 hover:brightness-115 focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:scale-[0.97] disabled:cursor-default disabled:opacity-50 disabled:hover:brightness-100'
const quiet =
  'flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full px-4 text-[13px] text-(--ts-text-2) outline-none transition-colors hover:bg-white/[0.05] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.08]'
const roundButton =
  'grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-(--ts-text-2) outline-none hover:bg-white/[0.07] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.1]'
const picker =
  'flex h-10 w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border border-(--ts-line) bg-white/[0.02] px-3 text-left text-[13px] text-(--ts-text) outline-none transition-colors hover:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.08] data-[popup-open]:bg-white/[0.05] disabled:cursor-default disabled:opacity-60'

/** A status's name as a small chip in its part's tint. */
export function Chip({
  status,
  size = 'md',
}: {
  status: Pick<FlowStatus, 'name' | 'category' | 'icon'>
  size?: 'sm' | 'md'
}) {
  const tone =
    status.category === 'todo'
      ? 'border-white/10 bg-white/[0.05] text-(--ts-text)'
      : status.category === 'doing'
        ? 'border-(--ts-accent)/25 bg-(--ts-accent)/[0.1] text-[#b6f5e4]'
        : 'border-(--ts-accent)/40 bg-(--ts-accent)/[0.18] text-[#d4fbef]'
  return (
    <span
      className={`flex min-w-0 shrink-0 items-center gap-1.5 rounded-lg border px-2 ${tone} ${
        size === 'sm' ? 'h-7 text-[12px]' : 'h-8 text-[13px]'
      }`}
    >
      <span className="grid shrink-0 opacity-80">
        <StatusIcon icon={status.icon} size={size === 'sm' ? 12 : 13} />
      </span>
      <span className="truncate">{status.name}</span>
    </span>
  )
}

const draftKey = (projectId: string) => `teamspoken.flow-draft.${projectId}`

/**
 * A project's draft, kept on this device until it is published or thrown away. A draft made on
 * an older flow (someone published since) is dropped.
 */
function useDraft(project: Project | undefined) {
  const [state, setState] = useState<{ base: string; draft: FlowDraft } | null>(null)
  useEffect(() => {
    if (!project) return
    try {
      const saved = JSON.parse(localStorage.getItem(draftKey(project.id)) ?? 'null')
      if (saved?.base === project.updatedAt && saved.draft) {
        setState(saved)
        return
      }
    } catch {
      // A broken draft is no draft.
    }
    setState({ base: project.updatedAt, draft: draftFrom(project) })
  }, [project])
  const set = (draft: FlowDraft) => {
    if (!project) return
    const next = { base: project.updatedAt, draft: { ...draft, statuses: ordered(draft.statuses) } }
    setState(next)
    localStorage.setItem(draftKey(project.id), JSON.stringify(next))
  }
  const discard = () => {
    if (!project) return
    localStorage.removeItem(draftKey(project.id))
    setState({ base: project.updatedAt, draft: draftFrom(project) })
  }
  return { draft: state?.base === project?.updatedAt ? state?.draft : undefined, set, discard }
}

/**
 * A project's own flow at /c/:channelId/tasks/projects/:projectId/flow: its statuses in their three
 * parts, where items may move from each, limits and marks. Changes gather in a draft that the
 * channel's admins publish in one go; everyone else reads it.
 */
export function FlowScreen({ channel }: { channel: MyChannel }) {
  const { projectId = '' } = useParams()
  const navigate = useNavigate()
  const isPhone = useIsPhone()
  const projects = useProjects(channel.id)
  const project = projects.data?.find((each) => each.id === projectId)
  const items = useItems(project?.id).data ?? []
  const { saveFlow } = useTaskMutations()
  const { draft, set, discard } = useDraft(project)
  const [selected, setSelectedRef] = useState<string | null>(null)
  const [arrow, setArrow] = useState<Arrow | null>(null)
  const [params, setParams] = useSearchParams()
  const graph = params.get('view') === 'graph'
  const setSelected = (ref: string | null) => {
    setSelectedRef(ref)
    setArrow(null)
  }
  const admin = canManage(channel.role)
  const back = () => navigate(`/c/${channel.id}/tasks?project=${projectId}`)
  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const item of items) map.set(item.statusId, (map.get(item.statusId) ?? 0) + 1)
    return map
  }, [items])

  // Escape goes back to the project.
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return
      const target = event.target as HTMLElement
      if (target.closest('input, textarea') || document.querySelector('[role=dialog],[role=menu]')) return
      back()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (projects.isPending) return null
  if (!project || !draft)
    return (
      <ToolScreen channel={channel} name="tasks" title="Workflow" subtitle="Tasks">
        <ToolEmpty title="No such project" body="It may have been deleted." />
      </ToolScreen>
    )

  const current = draft.statuses.find((each) => each.ref === selected) ?? draft.statuses[0]
  const changes = changesOf(project, draft)
  const problem = problemOf(draft)
  const update = (ref: string, patch: Partial<FlowStatus>) =>
    set({
      ...draft,
      statuses: draft.statuses.map((each) => (each.ref === ref ? { ...each, ...patch } : each)),
    })
  const add = () => {
    const ref = `new-${Date.now().toString(36)}`
    const status: FlowStatus = {
      ref,
      name: freshName(draft.statuses),
      category: 'doing',
      icon: 'pulse',
      wipLimit: null,
      moves: [],
    }
    set({ ...draft, statuses: [...draft.statuses, status] })
    setSelected(ref)
  }
  const publish = () =>
    saveFlow.mutate(
      { projectId: project.id, draft },
      {
        onSuccess: ({ moved }) => {
          localStorage.removeItem(draftKey(project.id))
          toast.success('Workflow published', {
            description: moved
              ? `${moved} ${moved === 1 ? 'item' : 'items'} moved to their new status.`
              : undefined,
          })
        },
        onError: (error) => toast.error('Not published', { description: error.message }),
      },
    )

  const connect = ({ from, to }: Arrow) => {
    const status = draft.statuses.find((each) => each.ref === from)
    if (!status) return
    if (!status.moves.includes(to)) update(from, { moves: [...status.moves, to] })
    setSelectedRef(from)
    setArrow({ from, to })
  }
  const shownArrow =
    arrow && draft.statuses.some((each) => each.ref === arrow.from && each.moves.includes(arrow.to))
      ? arrow
      : null
  const editor = shownArrow ? (
    <ArrowEditor
      arrow={shownArrow}
      draft={draft}
      admin={admin}
      onRemove={() => {
        const status = draft.statuses.find((each) => each.ref === shownArrow.from)
        if (status) update(status.ref, { moves: status.moves.filter((to) => to !== shownArrow.to) })
        setSelected(shownArrow.from)
      }}
      onOpen={setSelected}
    />
  ) : (
    current && (
      <StatusEditor
        key={current.ref}
        status={current}
        draft={draft}
        count={counts.get(current.ref) ?? 0}
        known={project.statuses.some((each) => each.id === current.ref)}
        admin={admin}
        onChange={(patch) => update(current.ref, patch)}
        onRemove={(itemsTo) => {
          set(removeStatus(draft, current.ref, itemsTo))
          setSelected(null)
        }}
      />
    )
  )

  return (
    <ToolScreen
      channel={channel}
      name="tasks"
      oneLine
      title="Workflow"
      subtitle={`${project.name} / Settings`}
      actions={
        <>
          <fieldset
            className="m-0 flex items-center gap-0.5 rounded-full border border-(--ts-line) p-1"
            aria-label="Show as"
          >
            {(
              [
                ['list', 'List', LeftToRightListBulletIcon],
                ['graph', 'Graph', HierarchySquare01Icon],
              ] as const
            ).map(([value, label, icon]) => {
              const on = (value === 'graph') === graph
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={on}
                  aria-label={isPhone ? label : undefined}
                  onClick={() =>
                    setParams(
                      (prev) => {
                        const next = new URLSearchParams(prev)
                        if (value === 'graph') next.set('view', 'graph')
                        else next.delete('view')
                        return next
                      },
                      { replace: true },
                    )
                  }
                  className={`flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.12] ${
                    on
                      ? 'bg-white/[0.09] text-(--ts-text)'
                      : 'text-(--ts-text-2) hover:bg-white/[0.04] hover:text-(--ts-text)'
                  }`}
                  data-flow-view={value}
                >
                  <Icon icon={icon} size={14} />
                  {!isPhone && label}
                </button>
              )
            })}
          </fieldset>
          <button
            type="button"
            aria-label="Back to the project"
            title="Back (Esc)"
            onClick={back}
            className={roundButton}
          >
            <Icon icon={isPhone ? ArrowLeft01Icon : Cancel01Icon} />
          </button>
        </>
      }
      aside={
        <Panel
          as="aside"
          name="flow-status"
          label={shownArrow ? 'Arrow' : 'Status'}
          className="col-[4] overflow-y-auto"
        >
          {editor}
        </Panel>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-2 pt-5 pb-2" data-flow-builder>
        {graph ? (
          <FlowGraph
            draft={draft}
            counts={counts}
            selected={current?.ref}
            arrow={shownArrow}
            admin={admin}
            onSelect={setSelected}
            onSelectArrow={(next) => {
              setSelectedRef(next.from)
              setArrow(next)
            }}
            onConnect={connect}
            onAdd={add}
          />
        ) : (
          <>
            <FlowPath draft={draft} selected={current?.ref} onSelect={setSelected} />
            {(['todo', 'doing', 'done'] as const).map((category) => (
              <FlowPart
                key={category}
                category={category}
                draft={draft}
                counts={counts}
                selected={current?.ref}
                admin={admin}
                onSelect={setSelected}
                onReorder={(statuses) => set({ ...draft, statuses })}
              />
            ))}
            {admin && draft.statuses.length < MAX_STATUSES && (
              <button type="button" onClick={add} className={`${quiet} -mt-3 self-start pl-3`} data-flow-add>
                <Icon icon={Add01Icon} size={16} />
                Add status
              </button>
            )}
          </>
        )}
        {isPhone && current && <div className="border-t border-(--ts-line) pt-5">{editor}</div>}
      </div>
      {admin ? (
        changes.length > 0 && (
          <div
            className="mx-2 mb-2 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 rounded-[16px] border border-(--ts-line) bg-(--ts-raised) py-2 pr-2 pl-4"
            data-flow-draft
            aria-live="polite"
          >
            <span className="flex min-w-0 flex-1 basis-60 items-center gap-2.5 text-[13px] leading-5">
              <span aria-hidden className="size-2 shrink-0 rounded-full bg-[#f5c26b]" />
              {problem ? (
                <span className="min-w-0 text-[#f5c26b]">{problem}</span>
              ) : (
                <span className="line-clamp-2 min-w-0 text-(--ts-text-2)">
                  <span className="font-medium text-(--ts-text)">Draft</span> · {changes.join(', ')}
                </span>
              )}
            </span>
            <span className="ml-auto flex items-center gap-1">
              <button type="button" onClick={discard} className={quiet}>
                Discard
              </button>
              <button
                type="button"
                onClick={publish}
                disabled={!!problem || saveFlow.isPending}
                className={tinted}
              >
                Publish workflow
              </button>
            </span>
          </div>
        )
      ) : (
        <p className="mx-2 mb-2 flex shrink-0 items-center gap-2 px-2 text-[13px] leading-5 text-(--ts-text-3)">
          <Icon icon={InformationCircleIcon} size={14} />
          Only the channel's admins change the workflow.
        </p>
      )}
    </ToolScreen>
  )
}

/** The flow in one line, start to finish: each status a chip, in order. */
function FlowPath({
  draft,
  selected,
  onSelect,
}: {
  draft: FlowDraft
  selected: string | undefined
  onSelect: (ref: string) => void
}) {
  return (
    <nav
      aria-label="Path"
      className="rounded-[16px] border border-(--ts-line) bg-white/[0.015] p-2"
      data-flow-path
    >
      <ol className="flex flex-wrap items-center gap-1">
        {draft.statuses.map((status, index) => (
          <li key={status.ref} className="flex items-center gap-1">
            {index > 0 && (
              <span aria-hidden className="grid text-(--ts-text-3)">
                <Icon icon={ArrowRight01Icon} size={12} />
              </span>
            )}
            <button
              type="button"
              onClick={() => onSelect(status.ref)}
              aria-current={selected === status.ref || undefined}
              className={`rounded-[10px] p-0.5 outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-(--ts-accent) ${
                selected === status.ref ? 'ring-1 ring-(--ts-accent)/60' : ''
              }`}
            >
              <Chip status={status} size="sm" />
            </button>
          </li>
        ))}
      </ol>
    </nav>
  )
}

/** One part of the flow (To do, In progress, Done) and its statuses as rows. */
function FlowPart({
  category,
  draft,
  counts,
  selected,
  admin,
  onSelect,
  onReorder,
}: {
  category: Category
  draft: FlowDraft
  counts: Map<string, number>
  selected: string | undefined
  admin: boolean
  onSelect: (ref: string) => void
  onReorder: (statuses: FlowStatus[]) => void
}) {
  const [dragging, setDragging] = useState<string | null>(null)
  const rows = draft.statuses.filter((each) => each.category === category)
  const byRef = new Map(draft.statuses.map((each) => [each.ref, each]))
  // Moves a status before another of its part, or one place up or down.
  const place = (ref: string, to: number) => {
    const part = rows.filter((each) => each.ref !== ref)
    const moving = byRef.get(ref)
    if (!moving) return
    part.splice(Math.max(0, Math.min(part.length, to)), 0, moving)
    onReorder(draft.statuses.filter((each) => each.category !== category).concat(part))
  }
  return (
    <section aria-label={CATEGORY_NAMES[category]} className="flex flex-col gap-1" data-flow-part={category}>
      <header className="flex items-center gap-2.5 px-2 text-[13px] leading-5">
        <span
          aria-hidden
          className={`size-2 rounded-full ${
            category === 'todo'
              ? 'bg-white/40'
              : category === 'doing'
                ? 'bg-(--ts-accent)/70'
                : 'bg-(--ts-accent)'
          }`}
        />
        <span className="shrink-0 whitespace-nowrap text-(--ts-text)">{CATEGORY_NAMES[category]}</span>
        <span className="ml-auto truncate text-(--ts-text-3) max-md:hidden">{CATEGORY_NOTES[category]}</span>
      </header>
      <ul className="flex flex-col">
        {rows.map((status, index) => {
          const count = counts.get(status.ref) ?? 0
          return (
            <li
              key={status.ref}
              data-flow-row={status.name}
              onDragOver={(event: DragEvent) => {
                if (!dragging || !rows.some((each) => each.ref === dragging)) return
                event.preventDefault()
              }}
              onDrop={(event) => {
                event.preventDefault()
                if (dragging) place(dragging, index)
                setDragging(null)
              }}
              className={`@container flex min-h-14 items-center gap-2 rounded-[14px] border px-1 transition-colors ${
                selected === status.ref
                  ? 'border-(--ts-accent)/35 bg-(--ts-accent)/[0.04]'
                  : 'border-transparent hover:bg-white/[0.02]'
              } ${dragging === status.ref ? 'opacity-50' : ''}`}
            >
              {admin ? (
                <button
                  type="button"
                  draggable
                  aria-label={`Move ${status.name}: drag, or use the arrow keys`}
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = 'move'
                    event.dataTransfer.setData('text/plain', status.ref)
                    setDragging(status.ref)
                  }}
                  onDragEnd={() => setDragging(null)}
                  onKeyDown={(event: KeyboardEvent) => {
                    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
                    event.preventDefault()
                    place(status.ref, index + (event.key === 'ArrowUp' ? -1 : 1))
                  }}
                  className="grid size-8 shrink-0 cursor-grab place-items-center rounded-lg text-(--ts-text-3) outline-none hover:bg-white/[0.06] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:cursor-grabbing"
                >
                  <Icon icon={DragDropVerticalIcon} size={14} />
                </button>
              ) : (
                <span className="w-2 shrink-0" />
              )}
              <button
                type="button"
                onClick={() => onSelect(status.ref)}
                aria-pressed={selected === status.ref}
                className="flex min-h-12 min-w-0 flex-1 items-center gap-4 rounded-[10px] px-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset"
              >
                <span className="flex w-[168px] min-w-0 shrink-0">
                  <Chip status={status} />
                </span>
                <span className="hidden min-w-0 flex-1 items-center gap-1.5 text-[13px] @[520px]:flex">
                  <span className="shrink-0 text-(--ts-text-3)">Moves to</span>
                  {status.moves.length ? (
                    status.moves.map((ref) => {
                      const to = byRef.get(ref)
                      return to ? <Chip key={ref} status={to} size="sm" /> : null
                    })
                  ) : (
                    <span className="text-(--ts-text-2)">Any status</span>
                  )}
                </span>
                <span className="ml-auto hidden w-[64px] shrink-0 text-[12px] text-(--ts-text-3) tabular-nums @[420px]:block">
                  {status.wipLimit !== null ? `Limit ${status.wipLimit}` : ''}
                </span>
                <span
                  className="w-8 shrink-0 text-right text-[13px] text-(--ts-text-2) tabular-nums"
                  title={`${count} ${count === 1 ? 'item' : 'items'} here now`}
                >
                  {count}
                </span>
              </button>
            </li>
          )
        })}
        {!rows.length && (
          <li className="flex min-h-12 items-center px-4 text-[13px] text-(--ts-text-3)">
            No status here yet
          </li>
        )}
      </ul>
    </section>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[13px] leading-5 text-(--ts-text-3)">{label}</span>
      {children}
    </div>
  )
}

/** The picked status: its name, part, mark, where items may go next, its limit, taking it out. */
function StatusEditor({
  status,
  draft,
  count,
  known,
  admin,
  onChange,
  onRemove,
}: {
  status: FlowStatus
  draft: FlowDraft
  count: number
  known: boolean
  admin: boolean
  onChange: (patch: Partial<FlowStatus>) => void
  onRemove: (itemsTo: string | null) => void
}) {
  const others = draft.statuses.filter((each) => each.ref !== status.ref)
  const addable = others.filter((each) => !status.moves.includes(each.ref))
  const byRef = new Map(draft.statuses.map((each) => [each.ref, each]))
  return (
    <div className="flex flex-col gap-5 pt-1" data-flow-editor>
      <h2 className="text-[17px] leading-6 font-semibold">Status</h2>
      <label className="flex flex-col gap-1.5">
        <span className="text-[13px] leading-5 text-(--ts-text-3)">Name</span>
        <input
          value={status.name}
          onChange={(event) => onChange({ name: event.target.value })}
          maxLength={30}
          disabled={!admin}
          className={`${fieldClass} max-md:text-base`}
        />
      </label>
      <Field label="Part of the flow">
        <fieldset
          className="m-0 grid grid-cols-3 gap-1 rounded-full border border-(--ts-line) p-1"
          aria-label="Part of the flow"
          disabled={!admin}
        >
          {(['todo', 'doing', 'done'] as const).map((category) => (
            <label
              key={category}
              className={`grid h-8 cursor-pointer place-items-center rounded-full px-2 text-[13px] transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-(--ts-accent) ${
                status.category === category
                  ? 'bg-white/[0.09] text-(--ts-text)'
                  : 'text-(--ts-text-2) hover:bg-white/[0.04]'
              }`}
            >
              <input
                type="radio"
                name="category"
                className="sr-only"
                checked={status.category === category}
                onChange={() => onChange({ category })}
              />
              {CATEGORY_NAMES[category]}
            </label>
          ))}
        </fieldset>
      </Field>
      <Field label="Mark">
        <fieldset className="m-0 flex flex-wrap gap-1.5 border-0 p-0" aria-label="Mark" disabled={!admin}>
          {STATUS_ICONS.map((icon) => (
            <label
              key={icon}
              title={icon}
              className={`grid size-10 cursor-pointer place-items-center rounded-xl border transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-(--ts-accent) ${
                status.icon === icon
                  ? 'border-(--ts-accent)/50 bg-(--ts-accent)/[0.12] text-[#b6f5e4]'
                  : 'border-(--ts-line) text-(--ts-text-2) hover:bg-white/[0.04]'
              }`}
            >
              <input
                type="radio"
                name="icon"
                className="sr-only"
                aria-label={icon}
                checked={status.icon === icon}
                onChange={() => onChange({ icon })}
              />
              <StatusIcon icon={icon} size={16} />
            </label>
          ))}
        </fieldset>
      </Field>
      <Field label="Can move to">
        <div className="flex flex-wrap items-center gap-1.5" data-flow-moves>
          {status.moves.length === 0 && (
            <span className="flex h-8 items-center pr-1 text-[13px] text-(--ts-text-2)">Any status</span>
          )}
          {status.moves.map((ref) => {
            const to = byRef.get(ref)
            if (!to) return null
            return (
              <span key={ref} className="flex items-center gap-0.5">
                <Chip status={to} size="sm" />
                {admin && (
                  <button
                    type="button"
                    aria-label={`Stop moves to ${to.name}`}
                    onClick={() => onChange({ moves: status.moves.filter((each) => each !== ref) })}
                    className="grid size-8 cursor-pointer place-items-center rounded-full text-(--ts-text-3) outline-none hover:bg-white/[0.07] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.1]"
                  >
                    <Icon icon={Cancel01Icon} size={12} />
                  </button>
                )}
              </span>
            )
          })}
          {admin && addable.length > 0 && (
            <PickMenu
              label="Add a status it can move to"
              value={null}
              options={addable.map((each) => ({
                value: each.ref,
                label: each.name,
                mark: <StatusRing icon={each.icon} />,
              }))}
              onPick={(ref) => onChange({ moves: [...status.moves, ref] })}
              className="flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-dashed border-white/20 px-3 text-[13px] text-(--ts-text-2) outline-none transition-colors hover:bg-white/[0.05] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.08] data-[popup-open]:bg-white/[0.05]"
            >
              <Icon icon={Add01Icon} size={12} />
              Add
            </PickMenu>
          )}
        </div>
        <span className="text-[12px] leading-4 text-(--ts-text-3)">
          {status.moves.length ? 'Items here move only to these.' : 'With none picked, items move anywhere.'}
        </span>
      </Field>
      {status.category !== 'done' && (
        <Field label="Limit">
          <PickMenu
            label={`Limit: ${status.wipLimit ?? 'none'}`}
            value={status.wipLimit === null ? 'none' : (String(status.wipLimit) as (typeof LIMITS)[number])}
            options={LIMITS.map((value) => ({
              value,
              label: value === 'none' ? 'No limit' : `At most ${value}`,
            }))}
            onPick={(value) => onChange({ wipLimit: value === 'none' ? null : Number(value) })}
            className={picker}
          >
            <span className={`truncate ${status.wipLimit === null ? 'text-(--ts-text-2)' : ''}`}>
              {status.wipLimit === null ? 'No limit' : `At most ${status.wipLimit} at once`}
            </span>
            <span className="ml-auto grid text-(--ts-text-3)">
              <Icon icon={ArrowDown01Icon} size={14} />
            </span>
          </PickMenu>
        </Field>
      )}
      {admin &&
        others.length > 0 &&
        (count > 0 ? (
          <PickMenu
            label={`Take out ${status.name}`}
            heading={`Move its ${count} ${count === 1 ? 'item' : 'items'} to`}
            value={null}
            options={others.map((each) => ({
              value: each.ref,
              label: each.name,
              mark: <StatusRing icon={each.icon} />,
            }))}
            onPick={(ref) => onRemove(ref)}
            className={`${quiet} self-start pl-3 text-[#ff8a73] hover:text-[#ffb3a3]`}
          >
            <Icon icon={Delete02Icon} size={14} />
            Take out status
          </PickMenu>
        ) : (
          <button
            type="button"
            onClick={() => onRemove(null)}
            className={`${quiet} self-start pl-3 text-[#ff8a73] hover:text-[#ffb3a3]`}
          >
            <Icon icon={Delete02Icon} size={14} />
            Take out status
          </button>
        ))}
      <p className="flex items-start gap-2 border-t border-(--ts-line) pt-4 text-[13px] leading-5 text-(--ts-text-3)">
        <span className="mt-0.5 grid shrink-0">
          <Icon icon={InformationCircleIcon} size={14} />
        </span>
        {known
          ? `${count} ${count === 1 ? 'item is' : 'items are'} here now. Renaming keeps them.`
          : 'New. It is made when the workflow is published.'}
      </p>
    </div>
  )
}

/** A picked arrow: which way it goes, and taking it away. */
function ArrowEditor({
  arrow,
  draft,
  admin,
  onRemove,
  onOpen,
}: {
  arrow: Arrow
  draft: FlowDraft
  admin: boolean
  onRemove: () => void
  onOpen: (ref: string) => void
}) {
  const from = draft.statuses.find((each) => each.ref === arrow.from)
  const to = draft.statuses.find((each) => each.ref === arrow.to)
  if (!from || !to) return null
  const others = from.moves.length - 1
  return (
    <div className="flex flex-col gap-5 pt-1" data-flow-arrow-editor>
      <h2 className="text-[17px] leading-6 font-semibold">Arrow</h2>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onOpen(from.ref)}
          className="cursor-pointer rounded-[10px] outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent)"
        >
          <Chip status={from} />
        </button>
        <span aria-hidden className="grid text-(--ts-text-3)">
          <Icon icon={ArrowRight01Icon} size={14} />
        </span>
        <button
          type="button"
          onClick={() => onOpen(to.ref)}
          className="cursor-pointer rounded-[10px] outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent)"
        >
          <Chip status={to} />
        </button>
      </div>
      <p className="text-[13px] leading-5 text-(--ts-text-2)">
        Items in {from.name} can move to {to.name}
        {others > 0
          ? `, and to ${others} other ${others === 1 ? 'status' : 'statuses'}.`
          : ', and only there.'}
      </p>
      {admin && (
        <button
          type="button"
          onClick={onRemove}
          className={`${quiet} self-start pl-3 text-[#ff8a73] hover:text-[#ffb3a3]`}
        >
          <Icon icon={Delete02Icon} size={14} />
          Remove arrow
        </button>
      )}
      <p className="flex items-start gap-2 border-t border-(--ts-line) pt-4 text-[13px] leading-5 text-(--ts-text-3)">
        <span className="mt-0.5 grid shrink-0">
          <Icon icon={InformationCircleIcon} size={14} />
        </span>
        {others > 0
          ? `Without it, ${from.name} still moves to the others.`
          : `Without it, ${from.name} moves to any status again.`}
      </p>
    </div>
  )
}
