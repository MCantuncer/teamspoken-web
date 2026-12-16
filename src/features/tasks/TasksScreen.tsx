import {
  ArrowDown01Icon,
  Delete02Icon,
  Flag02Icon,
  PencilEdit02Icon,
  PlusSignIcon,
} from '@hugeicons/core-free-icons'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { canManage, useMemberMap, useMembers } from '@/api/queries'
import type { Member, MyChannel } from '@/api/types'
import { ConfirmDialog } from '@/components/Dialog'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { createConfirm, createDialogController } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import { MoreMenu } from '@/components/Menu'
import { NameDialog } from '@/components/NameDialog'
import { ToolEmpty, ToolScreen } from '@/features/channel/ToolScreen'
import { isTyping } from '@/features/shortcuts/keys'
import { useIsPhone } from '@/lib/media'
import {
  type Item,
  type Project,
  type Sprint,
  useItems,
  useProjects,
  useSprints,
  useTaskMutations,
} from './api'
import { BacklogView } from './BacklogView'
import { BoardView } from './BoardView'
import { CreateItemDialog } from './CreateItemDialog'
import { FinishSprintDialog } from './FinishSprintDialog'
import { FlowMark, PRIORITY_NAMES, PriorityMark, TypeGlyph } from './marks'
import { PickMenu } from './PickMenu'
import { ProjectDialog } from './ProjectDialog'
import { StartSprintDialog } from './StartSprintDialog'
import { dayOf, daysLeft, pointsOf } from './sprint'

export const VIEWS = ['board', 'list', 'backlog'] as const
export type View = (typeof VIEWS)[number]
const VIEW_NAMES: Record<View, string> = { board: 'Board', list: 'List', backlog: 'Backlog' }
const lastViewKey = (channelId: string) => `teamspoken.tasks-view.${channelId}`

const tinted =
  'flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full border border-(--ts-accent)/25 bg-linear-to-b from-(--ts-accent)/[0.24] to-(--ts-accent)/[0.15] pr-2 pl-3.5 text-[13px] font-medium text-[#b6f5e4] outline-none transition-[filter,scale] duration-150 hover:brightness-115 focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:scale-[0.97]'

const lastProjectKey = (channelId: string) => `teamspoken.project.${channelId}`

/** Ticks once a minute, for "In progress 2h". */
export function useMinute() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

/** C: a new item, from anywhere on Tasks but a field or an open popup. */
export function useCreateKey(open: () => void, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'c' || event.metaKey || event.ctrlKey || event.altKey) return
      if (isTyping(event.target) || document.querySelector('[role=dialog],[role=alertdialog],[role=menu]'))
        return
      event.preventDefault()
      open()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, enabled])
}

/** Open items first, in their flow's order (furthest along first), newest first; done at the end. */
export function sortItems(items: Item[], project: Project) {
  const place = new Map(project.statuses.map((status, index) => [status.id, index]))
  const done = new Set(project.statuses.filter((s) => s.category === 'done').map((s) => s.id))
  return [...items].sort((a, b) => {
    const aDone = done.has(a.statusId)
    const bDone = done.has(b.statusId)
    if (aDone !== bDone) return aDone ? 1 : -1
    if (aDone) return Date.parse(b.statusAt) - Date.parse(a.statusAt)
    return (place.get(b.statusId) ?? 0) - (place.get(a.statusId) ?? 0) || b.number - a.number
  })
}

/**
 * A channel's Tasks: its projects (one at a time, picked in the title) and the picked project's
 * items as a list. New item (C) for anyone; New project, Rename and Delete for the channel's admins.
 */
export function TasksScreen({ channel }: { channel: MyChannel }) {
  const isPhone = useIsPhone()
  const navigate = useNavigate()
  const now = useMinute()
  const admin = canManage(channel.role)
  const { data: projects = [], isPending } = useProjects(channel.id)
  const [search, setSearch] = useSearchParams()
  const wanted = search.get('project') ?? localStorage.getItem(lastProjectKey(channel.id))
  const project = projects.find((p) => p.id === wanted) ?? projects[0]
  const { data: items = [], isPending: itemsPending } = useItems(project?.id)
  const members = useMembers(channel.id).data ?? []
  const memberMap = useMemberMap(channel.id)
  const { data: sprintData } = useSprints(project?.id)
  const sprints = sprintData?.sprints ?? []
  const active = sprints.find((sprint) => sprint.state === 'active')
  const view: View = (() => {
    const wantedView = search.get('view') ?? localStorage.getItem(lastViewKey(channel.id))
    return VIEWS.includes(wantedView as View) ? (wantedView as View) : 'board'
  })()
  const mutations = useTaskMutations()
  const { createProject, updateProject, deleteProject, createItem, updateItem } = mutations
  const [startDialog] = useState(() => createDialogController())
  const [finishDialog] = useState(() => createDialogController())
  const [renameSprint] = useState(() => createDialogController())
  const [confirmSprint] = useState(() => createConfirm())
  const [starting, setStarting] = useState<Sprint | null>(null)
  const [renaming, setRenaming] = useState<Sprint | null>(null)
  const [deleting, setDeleting] = useState<Sprint | null>(null)
  const [projectDialog] = useState(() => createDialogController())
  const [createDialog] = useState(() => createDialogController())
  const [confirmDelete] = useState(() => createConfirm())
  const [editing, setEditing] = useState<Project | null>(null)
  const sorted = useMemo(() => (project ? sortItems(items, project) : []), [items, project])

  useEffect(() => {
    if (project) localStorage.setItem(lastProjectKey(channel.id), project.id)
  }, [project, channel.id])
  useEffect(() => {
    localStorage.setItem(lastViewKey(channel.id), view)
  }, [view, channel.id])
  useCreateKey(() => void createDialog.open(), !!project)

  const pick = (id: string) => setSearch({ project: id, view }, { replace: true })
  const show = (next: View) =>
    setSearch({ ...(project ? { project: project.id } : {}), view: next }, { replace: true })
  const failed = (what: string) => (error: Error) => toast.error(what, { description: error.message })
  // The board shows the running sprint; with none running, every item.
  const boardItems = active ? items.filter((item) => item.sprintId === active.id) : items
  const doneIds = new Set(project?.statuses.filter((s) => s.category === 'done').map((s) => s.id))
  const activeItems = active ? items.filter((item) => item.sprintId === active.id) : []
  const activeDone = activeItems.filter((item) => doneIds.has(item.statusId))
  const openNewProject = () => {
    setEditing(null)
    void projectDialog.open()
  }

  const title = project ? (
    projects.length > 1 || admin ? (
      <PickMenu
        label={`Project: ${project.name}`}
        value={project.id}
        options={[
          ...projects.map((p) => ({ value: p.id, label: p.name, hint: p.key })),
          ...(admin ? [{ value: '__new', label: 'New project…' }] : []),
        ]}
        onPick={(id) => (id === '__new' ? openNewProject() : pick(id))}
        className="relative -left-2 flex max-w-full cursor-pointer items-center gap-2 rounded-xl px-2 outline-none hover:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-(--ts-accent)"
      >
        <span className="truncate">{project.name}</span>
        <span className="grid text-(--ts-text-3)">
          <Icon icon={ArrowDown01Icon} size={18} />
        </span>
      </PickMenu>
    ) : (
      project.name
    )
  ) : (
    'Tasks'
  )

  const actions = (
    <div className="flex flex-wrap items-center gap-1">
      {project && (
        <div
          role="radiogroup"
          aria-label="View"
          className="mr-2 flex items-center gap-0.5 rounded-full border border-(--ts-line) p-1"
          data-views
        >
          {VIEWS.map((each) => (
            <button
              key={each}
              type="button"
              aria-pressed={view === each}
              onClick={() => show(each)}
              className={`h-8 cursor-pointer rounded-full px-3.5 text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-(--ts-accent) ${
                view === each
                  ? 'bg-white/[0.09] text-(--ts-text)'
                  : 'text-(--ts-text-2) hover:bg-white/[0.04] hover:text-(--ts-text)'
              }`}
            >
              {VIEW_NAMES[each]}
            </button>
          ))}
        </div>
      )}
      {project && admin && active && (
        <button
          type="button"
          onClick={() => void finishDialog.open()}
          className="flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full border border-(--ts-line) px-4 text-[13px] font-medium outline-none transition-colors hover:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-(--ts-accent)"
        >
          <Icon icon={Flag02Icon} size={14} />
          Finish sprint
        </button>
      )}
      {project && admin && (
        <MoreMenu
          label="Project options"
          actions={[
            {
              label: 'Rename project',
              icon: PencilEdit02Icon,
              onSelect: () => {
                setEditing(project)
                void projectDialog.open()
              },
            },
            { label: 'New project', icon: PlusSignIcon, onSelect: openNewProject },
            null,
            {
              label: 'Delete project',
              icon: Delete02Icon,
              onSelect: async () => {
                if (!(await confirmDelete())) return
                deleteProject.mutate(project, {
                  onSuccess: () => toast.success(`${project.name} deleted`),
                  onError: (error) => toast.error('Project not deleted', { description: error.message }),
                })
              },
            },
          ]}
        />
      )}
      {project && (
        <button
          type="button"
          onClick={() => void createDialog.open()}
          aria-keyshortcuts="C"
          className={`ml-2 ${tinted}`}
        >
          <Icon icon={PlusSignIcon} size={14} />
          New item
          {!isPhone && (
            <kbd className="ts-mono grid h-6 place-items-center rounded-md border border-(--ts-accent)/30 px-2 text-[11px] text-[#b6f5e4]/80">
              C
            </kbd>
          )}
        </button>
      )}
    </div>
  )

  const open = (item: Item) => navigate(`/c/${channel.id}/tasks/${item.key}`)

  return (
    <ToolScreen
      channel={channel}
      name="tasks"
      title={title}
      subtitle={
        !project
          ? channel.name
          : active
            ? sprintLine(project, active, pointsOf(activeDone), pointsOf(activeItems), now)
            : `${project.key} · ${items.length} ${items.length === 1 ? 'item' : 'items'}`
      }
      actions={actions}
    >
      {isPending ? null : !project ? (
        <div className="grid flex-1 place-items-center p-4">
          <div className="flex max-w-[420px] flex-col items-center gap-4 text-center">
            <div>
              <p className="text-[15px] leading-5 font-medium">No projects yet</p>
              <p className="mt-1 text-[13px] leading-5 text-pretty text-(--ts-text-2)">
                {admin
                  ? 'A project holds stories, tasks and bugs, each with a key like ATL-1.'
                  : `An admin of ${channel.name} can make the first project.`}
              </p>
            </div>
            {admin && (
              <button type="button" onClick={openNewProject} className={`${tinted} pr-4`}>
                <Icon icon={PlusSignIcon} size={14} />
                New project
              </button>
            )}
          </div>
        </div>
      ) : itemsPending ? null : !items.length && view !== 'backlog' ? (
        <ToolEmpty title="No items yet" body="Press C, or New item, to add the first one in a line." />
      ) : view === 'board' ? (
        <BoardView
          items={boardItems}
          project={project}
          members={memberMap}
          now={now}
          admin={admin}
          phone={isPhone}
          onOpen={open}
          onMove={(item, statusId, rank) =>
            updateItem.mutate(
              { item, patch: { ...(statusId !== item.statusId ? { statusId } : {}), rank } },
              { onError: failed(`${item.key} not moved`) },
            )
          }
          onLimit={(status, wipLimit) =>
            mutations.setLimit.mutate(
              { statusId: status.id, wipLimit },
              { onError: failed('Limit not saved') },
            )
          }
        />
      ) : view === 'backlog' ? (
        <BacklogView
          items={items}
          sprints={sprints}
          project={project}
          members={memberMap}
          now={now}
          admin={admin}
          phone={isPhone}
          onOpen={open}
          onPlace={(item, sprintId, rank) =>
            updateItem.mutate(
              { item, patch: { sprintId, rank } },
              { onError: failed(`${item.key} not moved`) },
            )
          }
          onStart={(sprint) => {
            setStarting(sprint)
            void startDialog.open()
          }}
          onNewSprint={() =>
            mutations.createSprint.mutate(project.id, { onError: failed('Sprint not made') })
          }
          onRename={(sprint) => {
            setRenaming(sprint)
            void renameSprint.open()
          }}
          onDelete={async (sprint) => {
            setDeleting(sprint)
            if (!(await confirmSprint())) return
            mutations.deleteSprint.mutate(sprint, { onError: failed('Sprint not deleted') })
          }}
        />
      ) : (
        <ItemList
          items={sorted}
          project={project}
          members={memberMap}
          now={now}
          onOpen={open}
          phone={isPhone}
        />
      )}
      <ProjectDialog
        controller={projectDialog}
        project={editing}
        onSubmit={(input) => {
          if (editing)
            updateProject.mutate(
              { id: editing.id, ...input },
              { onError: (error) => toast.error('Project not saved', { description: error.message }) },
            )
          else
            createProject.mutate(
              { channelId: channel.id, ...input },
              {
                onSuccess: (made) => pick(made.id),
                onError: (error) => toast.error('Project not created', { description: error.message }),
              },
            )
        }}
      />
      {project && (
        <CreateItemDialog
          controller={createDialog}
          project={project}
          members={members}
          onCreate={(input) =>
            createItem
              .mutateAsync({
                projectId: project.id,
                input: view === 'board' && active ? { ...input, sprintId: active.id } : input,
              })
              .then((item) => toast.success(`${item.key} created`, { description: item.title }))
              .catch((error: Error) => {
                toast.error('Item not created', { description: error.message })
                throw error
              })
          }
        />
      )}
      <StartSprintDialog
        controller={startDialog}
        sprint={starting}
        items={starting ? items.filter((item) => item.sprintId === starting.id) : []}
        members={memberMap}
        usual={sprintData?.usual ?? {}}
        onStart={(input) => {
          if (!starting) return
          mutations.startSprint.mutate(
            { sprint: starting, ...input },
            {
              onSuccess: (sprint) => {
                toast.success(`${sprint.name} started`, { description: sprint.goal || undefined })
                show('board')
              },
              onError: failed('Sprint not started'),
            },
          )
        }}
      />
      <FinishSprintDialog
        controller={finishDialog}
        sprint={active ?? null}
        done={activeDone.length}
        open={activeItems.length - activeDone.length}
        next={sprints.filter((sprint) => sprint.state === 'planned')}
        onFinish={(moveTo) => {
          if (!active) return
          mutations.finishSprint.mutate(
            { sprint: active, moveTo },
            {
              onSuccess: (sprint) => toast.success(`${sprint.name} finished`),
              onError: failed('Sprint not finished'),
            },
          )
        }}
      />
      <NameDialog
        controller={renameSprint}
        title="Rename sprint"
        description="Its items stay where they are."
        label="Sprint name"
        submitLabel="Save"
        initial={renaming?.name ?? ''}
        maxLength={60}
        onSubmit={(name) => {
          if (renaming)
            mutations.updateSprint.mutate(
              { sprint: renaming, patch: { name } },
              { onError: failed('Sprint not renamed') },
            )
        }}
      />
      <ConfirmDialog
        controller={confirmSprint.controller}
        title={`Delete ${deleting?.name ?? 'this sprint'}?`}
        description="Its items go back to the backlog."
        confirmLabel="Delete sprint"
      />
      <ConfirmDialog
        controller={confirmDelete.controller}
        title={`Delete ${project?.name ?? 'this project'}?`}
        description="Its items go with it, for everyone. This can’t be undone."
        confirmLabel="Delete project"
      />
    </ToolScreen>
  )
}

const shortDay = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })

/** Under the title while a sprint runs: its name, points done and days left. */
function sprintLine(project: Project, sprint: Sprint, done: number, total: number, now: Date) {
  const left = sprint.endsOn ? daysLeft(sprint.endsOn, dayOf(now)) : null
  const days =
    left === null
      ? ''
      : left > 1
        ? ` · ${left} days left`
        : left === 1
          ? ' · ends tomorrow'
          : left === 0
            ? ' · last day'
            : ` · ended ${sprint.endsOn ? shortDay.format(new Date(`${sprint.endsOn}T12:00`)) : ''}`
  return `${project.key} · ${sprint.name} · ${done} of ${total} pts done${days}`
}

const columns = 'grid grid-cols-[minmax(0,1fr)_220px_112px_32px] items-center gap-4'

/** The project's items: type, title and key; where in the flow; priority; who has it. */
function ItemList({
  items,
  project,
  members,
  now,
  onOpen,
  phone,
}: {
  items: Item[]
  project: Project
  members: Map<string, Member>
  now: Date
  onOpen: (item: Item) => void
  phone: boolean
}) {
  return (
    <div className="-mx-2 mt-4 flex min-h-0 flex-1 flex-col overflow-y-auto" data-item-list>
      {!phone && (
        <div
          className={`${columns} h-9 shrink-0 border-b border-(--ts-line) px-4 text-[13px] text-(--ts-text-3)`}
          aria-hidden
        >
          <span>Item</span>
          <span>Where in the flow</span>
          <span>Priority</span>
          <span />
        </div>
      )}
      <ul className="flex flex-col pb-2">
        {items.map((item) => {
          const assignee = item.assigneeId ? members.get(item.assigneeId) : undefined
          const done = project.statuses.find((s) => s.id === item.statusId)?.category === 'done'
          return (
            <li key={item.id} className="border-b border-(--ts-line)">
              <button
                type="button"
                data-item={item.key}
                onClick={() => onOpen(item)}
                className={`w-full cursor-pointer rounded-lg px-4 text-left outline-none transition-colors hover:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset ${
                  phone ? 'flex flex-col gap-1.5 py-3' : `${columns} min-h-14`
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <TypeGlyph type={item.type} />
                  <span
                    className={`${phone ? 'line-clamp-2' : 'truncate'} text-[15px] leading-5 ${done ? 'text-(--ts-text-2)' : 'text-(--ts-text)'}`}
                  >
                    {item.title}
                  </span>
                  <span className="shrink-0 text-[13px] tabular-nums leading-5 text-(--ts-text-3)">
                    {item.key}
                  </span>
                </span>
                {phone ? (
                  <span className="flex items-center gap-3 pl-[26px]">
                    <FlowMark item={item} project={project} now={now} />
                    <span className="ml-auto flex items-center gap-2">
                      <PriorityMark priority={item.priority} />
                      {assignee && <Face userId={assignee.id} name={assignee.nickname} size={22} />}
                    </span>
                  </span>
                ) : (
                  <>
                    <FlowMark item={item} project={project} now={now} />
                    <span
                      className={`flex items-center gap-2 text-[13px] ${done ? 'text-(--ts-text-3)' : 'text-(--ts-text-2)'}`}
                    >
                      <PriorityMark priority={item.priority} />
                      {PRIORITY_NAMES[item.priority]}
                    </span>
                    <span className="flex justify-end">
                      {assignee ? (
                        <Face userId={assignee.id} name={assignee.nickname} size={24} />
                      ) : (
                        <span className="sr-only">No one has it</span>
                      )}
                    </span>
                  </>
                )}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
