import {
  ArrowDown01Icon,
  Delete02Icon,
  Flag02Icon,
  Layers01Icon,
  PencilEdit02Icon,
  PlusSignIcon,
  WorkflowSquare03Icon,
} from '@hugeicons/core-free-icons'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { canManage, useMe, useMemberMap, useMembers } from '@/api/queries'
import type { MyChannel } from '@/api/types'
import { ConfirmDialog } from '@/components/Dialog'
import { Icon } from '@/components/Icon'
import { createConfirm, createDialogController } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import { MoreMenu } from '@/components/Menu'
import { NameDialog } from '@/components/NameDialog'
import { ToolEmpty, ToolScreen } from '@/features/channel/ToolScreen'
import { isTyping } from '@/features/shortcuts/keys'
import { useIsPhone } from '@/lib/media'
import {
  type Column,
  type Filter,
  type Item,
  type ItemPatch,
  isWork,
  type Project,
  type Sprint,
  useColumns,
  useItems,
  useProjectLinks,
  useProjects,
  useSprints,
  useTaskMutations,
} from './api'
import { BacklogView } from './BacklogView'
import { BoardView } from './BoardView'
import { ColumnsMenu } from './ColumnsMenu'
import { CreateItemDialog } from './CreateItemDialog'
import { FilterBar } from './FilterBar'
import { FinishSprintDialog } from './FinishSprintDialog'
import { epicOf, subtaskCounts, waitingOn } from './family'
import { isActive, matches } from './filter'
import { ListView } from './ListView'
import { PickMenu } from './PickMenu'
import { ProjectDialog } from './ProjectDialog'
import { QuickPeek } from './QuickPeek'
import { StartSprintDialog } from './StartSprintDialog'
import { dayOf, daysLeft, pointsOf } from './sprint'

export const VIEWS = ['board', 'list', 'backlog'] as const
export type View = (typeof VIEWS)[number]
const VIEW_NAMES: Record<View, string> = { board: 'Board', list: 'List', backlog: 'Backlog' }
const lastViewKey = (channelId: string) => `teamspoken.tasks-view.${channelId}`
const LANES_KEY = 'teamspoken.tasks-lanes'

/**
 * What the board holds: work in the running sprint (every piece with none running) and the
 * sub-tasks of that work. Epics stay off the board; they are read on their own page.
 */
function onBoard(items: Item[], byId: Map<string, Item>, sprintId: string | undefined) {
  return items.filter((item) => {
    if (item.type === 'epic') return false
    if (!sprintId) return true
    const home = item.type === 'subtask' && item.parentId ? byId.get(item.parentId) : item
    return home?.sprintId === sprintId
  })
}

const tinted =
  'flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full border border-(--ts-accent)/25 bg-linear-to-b from-(--ts-accent)/[0.24] to-(--ts-accent)/[0.15] pr-2 pl-3.5 text-[13px] font-medium text-[#b6f5e4] outline-none transition-[filter,scale] duration-150 hover:brightness-115 focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:scale-[0.97]'

/** What the list shows before the columns load, and if they never do. */
const DEFAULT_COLUMNS: Column[] = ['flow', 'priority', 'points', 'assignee']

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
  const [peekDialog] = useState(() => createDialogController())
  const [peekId, setPeekId] = useState<string | null>(null)
  const meId = useMe().data?.id ?? ''
  // The filter belongs to the project it was set on; another project starts clear.
  const [filterState, setFilterState] = useState<{ projectId: string; filter: Filter }>({
    projectId: '',
    filter: {},
  })
  const filter = filterState.projectId === project?.id ? filterState.filter : {}
  const setFilter = (next: Filter) => setFilterState({ projectId: project?.id ?? '', filter: next })
  const today = dayOf(now)
  const byId = useMemo(() => new Map(items.map((item) => [item.id, item])), [items])
  const shown = useMemo(() => {
    if (!isActive(filter)) return items
    const at = new Date(`${today}T12:00`)
    return items.filter((item) => matches(item, filter, at, (each) => epicOf(each, byId)))
  }, [items, filter, today, byId])
  const links = useProjectLinks(project?.id).data
  const waiting = useMemo(
    () => (project && links ? waitingOn(links, items, project.statuses) : new Map<string, string>()),
    [links, items, project],
  )
  const [lanes, setLanes] = useState(() => localStorage.getItem(LANES_KEY) === 'epic')
  const toggleLanes = () => {
    localStorage.setItem(LANES_KEY, lanes ? 'none' : 'epic')
    setLanes(!lanes)
  }
  const columns = useColumns(project?.id).data?.columns ?? DEFAULT_COLUMNS
  const sorted = useMemo(() => (project ? sortItems(shown, project) : []), [shown, project])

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
  const boardItems = onBoard(shown, byId, active?.id)
  const boardEpics = items
    .filter((item) => item.type === 'epic' && boardItems.some((each) => epicOf(each, byId) === item.id))
    .sort((a, b) => a.rank - b.rank)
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
      {project && view === 'board' && !isPhone && (
        <button
          type="button"
          aria-pressed={lanes}
          onClick={toggleLanes}
          title="Lanes by epic"
          className={`mr-1 flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-4 text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.08] ${
            lanes
              ? 'border-[#c4b5fd]/30 bg-[#c4b5fd]/[0.1] text-[#e4dcff]'
              : 'border-(--ts-line) text-(--ts-text-2) hover:bg-white/[0.05] hover:text-(--ts-text)'
          }`}
        >
          <Icon icon={Layers01Icon} size={14} />
          Lanes by epic
        </button>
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
            {
              label: 'Workflow',
              icon: WorkflowSquare03Icon,
              onSelect: () => navigate(`/c/${channel.id}/tasks/projects/${project.id}/flow`),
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
            <kbd className="ts-nums grid h-6 place-items-center rounded-md border border-(--ts-accent)/30 px-2 text-[11px] text-[#b6f5e4]/80">
              C
            </kbd>
          )}
        </button>
      )}
    </div>
  )

  const open = (item: Item) => navigate(`/c/${channel.id}/tasks/${item.key}`)
  const save = (item: Item, patch: ItemPatch) =>
    updateItem.mutate({ item, patch }, { onError: failed(`${item.key} not saved`) })

  // Quick peek: Space on an item in any view; J and K walk the view's own order.
  const peekOrder =
    view === 'list'
      ? sorted
      : view === 'board' && project
        ? [...boardItems].sort(
            (a, b) =>
              project.statuses.findIndex((s) => s.id === a.statusId) -
                project.statuses.findIndex((s) => s.id === b.statusId) || a.rank - b.rank,
          )
        : sorted
  const peeked = items.find((item) => item.id === peekId) ?? null
  const peekAt = (item: Item) => {
    setPeekId(item.id)
    void peekDialog.open().then(() => setPeekId(null))
  }
  const stepPeek = (by: 1 | -1) => {
    const at = peekOrder.findIndex((item) => item.id === peekId)
    const next = peekOrder[Math.min(peekOrder.length - 1, Math.max(0, at + by))]
    if (next) setPeekId(next.id)
  }
  useEffect(() => {
    if (view === 'list' || isPhone) return
    // Board and backlog: Space on a focused card peeks it.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== ' ' || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      const key = target?.closest<HTMLElement>('[data-card], [data-backlog] [data-item]')
      const keyOf = key?.dataset.card ?? key?.dataset.item
      const item = keyOf ? items.find((each) => each.key === keyOf) : undefined
      if (!item) return
      event.preventDefault()
      setPeekId(item.id)
      void peekDialog.open().then(() => setPeekId(null))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [view, isPhone, items, peekDialog])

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
      ) : null}
      {project && !itemsPending && (items.length > 0 || view === 'backlog') && (
        <FilterBar
          epics={items.filter((item) => item.type === 'epic').sort((a, b) => a.rank - b.rank)}
          projectId={project.id}
          filter={filter}
          onChange={setFilter}
          members={members}
          meId={meId}
          phone={isPhone}
          shown={
            view === 'board'
              ? boardItems.length
              : view === 'backlog'
                ? shown.filter((item) => isWork(item.type)).length
                : shown.length
          }
          total={
            view === 'board'
              ? onBoard(items, byId, active?.id).length
              : view === 'backlog'
                ? items.filter((item) => isWork(item.type)).length
                : items.length
          }
        />
      )}
      {isPending || !project ? null : itemsPending ? null : !items.length && view !== 'backlog' ? (
        <ToolEmpty title="No items yet" body="Press C, or New item, to add the first one in a line." />
      ) : view === 'board' ? (
        <BoardView
          items={boardItems}
          project={project}
          members={memberMap}
          now={now}
          admin={admin}
          phone={isPhone}
          epics={lanes ? boardEpics : null}
          laneOf={(item) => epicOf(item, byId)}
          subtasks={subtaskCounts(items, project.statuses)}
          waiting={waiting}
          parentKey={(item) =>
            item.type === 'subtask' && item.parentId ? byId.get(item.parentId)?.key : undefined
          }
          onOpen={open}
          onMove={(item, statusId, rank, epicId) =>
            updateItem.mutate(
              {
                item,
                patch: {
                  ...(statusId !== item.statusId ? { statusId } : {}),
                  ...(epicId !== undefined ? { parentId: epicId } : {}),
                  rank,
                },
              },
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
          items={shown.filter((item) => isWork(item.type))}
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
        <ListView
          waiting={waiting}
          key={project.id}
          items={sorted}
          allItems={items}
          project={project}
          members={members}
          memberMap={memberMap}
          sprints={sprints}
          now={now}
          phone={isPhone}
          onOpen={open}
          onPeek={peekAt}
          onSave={save}
          columns={columns}
          text={filter.text}
          columnsMenu={
            <ColumnsMenu
              projectId={project.id}
              meId={meId}
              meName={memberMap.get(meId)?.nickname ?? 'You'}
              admin={admin}
            />
          }
          onBulk={(picked, patch) =>
            mutations.bulkUpdate.mutate(
              { projectId: project.id, items: picked, patch },
              {
                onSuccess: (changed) =>
                  toast.success(`${changed.length} ${changed.length === 1 ? 'item' : 'items'} changed`),
                onError: failed('Items not changed'),
              },
            )
          }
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
      {project && (
        <QuickPeek
          controller={peekDialog}
          item={peeked}
          project={project}
          members={members}
          now={now}
          onSave={save}
          onOpen={(item) => {
            peekDialog.close()
            open(item)
          }}
          onStep={stepPeek}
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
