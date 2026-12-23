import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { request } from '@/api/client'

export const ITEM_TYPES = ['epic', 'story', 'task', 'bug', 'subtask'] as const
export type ItemType = (typeof ITEM_TYPES)[number]
/** The everyday work: on the board and in the backlog, under an epic or on its own. */
export const WORK_TYPES = ['story', 'task', 'bug'] as const satisfies readonly ItemType[]

export const isWork = (type: ItemType) => (WORK_TYPES as readonly ItemType[]).includes(type)
export const PRIORITIES = ['low', 'medium', 'high', 'highest'] as const
export type Priority = (typeof PRIORITIES)[number]
export type Category = 'todo' | 'doing' | 'done'

export type Status = {
  id: string
  name: string
  category: Category
  icon: string
  /** Most items in it at once. */
  wipLimit: number | null
  /** The statuses items may move to from here; none for any status. */
  moves: string[]
}

/** The marks a status may wear. */
export const STATUS_ICONS = [
  'target',
  'pulse',
  'eye',
  'check',
  'flask',
  'inbox',
  'user',
  'rocket',
  'pause',
  'cross',
] as const

/** A flow as the builder holds it: `ref` is a status's id, or a new one's own name for it. */
export type FlowStatus = Omit<Status, 'id'> & { ref: string }
export type FlowDraft = { statuses: FlowStatus[]; moveItems: Record<string, string> }

/** Whether an item may go from one status straight to another. */
export const canMove = (project: Project, fromId: string, toId: string) => {
  if (fromId === toId) return true
  const moves = project.statuses.find((each) => each.id === fromId)?.moves ?? []
  return !moves.length || moves.includes(toId)
}

export type Sprint = {
  id: string
  projectId: string
  channelId: string
  number: number
  name: string
  goal: string
  /** YYYY-MM-DD. */
  startsOn: string | null
  endsOn: string | null
  state: 'planned' | 'active' | 'done'
  startedAt: string | null
  finishedAt: string | null
  createdAt: string
}

/** A project's sprints (active, planned, the last few done) and each person's usual points. */
export type Sprints = { sprints: Sprint[]; usual: Record<string, number> }

export type Project = {
  id: string
  channelId: string
  key: string
  name: string
  statuses: Status[]
  createdBy: string | null
  createdAt: string
  updatedAt: string
}

export type Item = {
  id: string
  projectId: string
  channelId: string
  key: string
  number: number
  type: ItemType
  title: string
  description: string
  statusId: string
  priority: Priority
  assigneeId: string | null
  reporterId: string | null
  /** YYYY-MM-DD. */
  dueOn: string | null
  statusAt: string
  points: number | null
  /** None = the backlog. */
  sprintId: string | null
  /** Lower comes first. */
  rank: number
  /** The message it was made from, and that message's room. */
  sourceMessageId: string | null
  sourceRoomId: string | null
  /** The meeting it was made in, or put on. */
  meetingId: string | null
  /** An epic for work; a story, task or bug for a sub-task; none for an epic. */
  parentId: string | null
  createdAt: string
  updatedAt: string
}

export type ItemInput = {
  type: ItemType
  title: string
  description: string
  statusId: string
  priority: Priority
  assigneeId: string | null
  dueOn: string | null
  points: number | null
  sprintId: string | null
  meetingId: string | null
  parentId: string | null
}

/** A new item; it may be made from a message. */
export type NewItem = Partial<ItemInput> & { title: string; sourceMessageId?: string }

export type ItemPatch = Partial<ItemInput> & { rank?: number }

/** What bulk edit changes on every picked item at once. */
export type BulkPatch = Partial<
  Pick<ItemInput, 'statusId' | 'priority' | 'assigneeId' | 'sprintId' | 'points' | 'parentId'>
>

/** A filter on a project's items; every part is optional and they all must match. */
export type Filter = {
  text?: string
  /** Assignee ids; 'none' for items no one has. */
  people?: string[]
  priorities?: Priority[]
  types?: ItemType[]
  /** Epic ids; 'none' for work on no epic. */
  epics?: string[]
  due?: 'overdue' | 'today' | 'week' | 'none'
}

/** One person's named filter on a project. */
export type View = { id: string; projectId: string; name: string; filter: Filter; createdAt: string }

/** The list's columns besides Item, which is always first. */
export const COLUMNS = [
  'flow',
  'priority',
  'points',
  'assignee',
  'due',
  'sprint',
  'reporter',
  'updated',
] as const
export type Column = (typeof COLUMNS)[number]
/** The columns someone sees, whether they are their own, and the project's default. */
export type Layout = { columns: Column[]; own: boolean; projectDefault: Column[] }

export type TaskEvent =
  | { type: 'project.created'; data: Project }
  | { type: 'project.updated'; data: Project }
  | { type: 'project.deleted'; data: { id: string; channelId: string } }
  | { type: 'item.created'; data: Item }
  | { type: 'item.updated'; data: Item }
  | { type: 'item.deleted'; data: { id: string; channelId: string; projectId: string } }
  | { type: 'sprint.created'; data: Sprint }
  | { type: 'sprint.updated'; data: Sprint }
  | { type: 'sprint.deleted'; data: { id: string; channelId: string; projectId: string } }
  | { type: 'link.created'; data: Link & { channelId: string } }
  | { type: 'link.deleted'; data: Link & { channelId: string } }

/** "CUP-2 blocks CUP-5": read from `fromId` to `toId`. */
export type Link = {
  id: string
  fromId: string
  toId: string
  kind: 'blocks' | 'relates' | 'duplicates'
  createdBy: string | null
  createdAt: string
}

/** How a link reads from one of its items. */
export const LINK_WAYS = ['blocked_by', 'blocks', 'relates', 'duplicates', 'duplicated_by'] as const
export type LinkWay = (typeof LINK_WAYS)[number]

export function wayOf(link: Link, itemId: string): LinkWay {
  if (link.kind === 'relates') return 'relates'
  const forward = link.fromId === itemId
  if (link.kind === 'blocks') return forward ? 'blocks' : 'blocked_by'
  return forward ? 'duplicates' : 'duplicated_by'
}

const id = encodeURIComponent

export const tasksApi = {
  projects: async (channelId: string) =>
    (await request<{ projects: Project[] }>('GET', `/channels/${id(channelId)}/projects`)).projects,
  createProject: async (channelId: string, input: { key: string; name: string }) =>
    (await request<{ project: Project }>('POST', `/channels/${id(channelId)}/projects`, input)).project,
  updateProject: async (projectId: string, patch: { key?: string; name?: string }) =>
    (await request<{ project: Project }>('PATCH', `/projects/${id(projectId)}`, patch)).project,
  deleteProject: async (projectId: string) => {
    await request('DELETE', `/projects/${id(projectId)}`)
  },
  items: async (projectId: string) =>
    (await request<{ items: Item[] }>('GET', `/projects/${id(projectId)}/items`)).items,
  item: async (channelId: string, key: string) =>
    (await request<{ item: Item }>('GET', `/channels/${id(channelId)}/items/${id(key)}`)).item,
  createItem: async (projectId: string, input: NewItem) =>
    (await request<{ item: Item }>('POST', `/projects/${id(projectId)}/items`, input)).item,
  updateItem: async (itemId: string, patch: ItemPatch) =>
    (await request<{ item: Item }>('PATCH', `/items/${id(itemId)}`, patch)).item,
  bulkUpdate: async (projectId: string, ids: string[], patch: BulkPatch) =>
    (await request<{ items: Item[] }>('POST', `/projects/${id(projectId)}/items/bulk`, { ids, patch })).items,
  deleteItem: async (itemId: string) => {
    await request('DELETE', `/items/${id(itemId)}`)
  },
  views: async (projectId: string) =>
    (await request<{ views: View[] }>('GET', `/projects/${id(projectId)}/views`)).views,
  createView: async (projectId: string, input: { name: string; filter: Filter }) =>
    (await request<{ view: View }>('POST', `/projects/${id(projectId)}/views`, input)).view,
  deleteView: async (viewId: string) => {
    await request('DELETE', `/views/${id(viewId)}`)
  },
  columns: (projectId: string) => request<Layout>('GET', `/projects/${id(projectId)}/columns`),
  saveColumns: (projectId: string, columns: Column[]) =>
    request<Layout>('PUT', `/projects/${id(projectId)}/columns`, { columns }),
  resetColumns: (projectId: string) => request<Layout>('DELETE', `/projects/${id(projectId)}/columns`),
  saveDefaultColumns: (projectId: string, columns: Column[]) =>
    request<Layout>('PUT', `/projects/${id(projectId)}/columns/default`, { columns }),
  sprints: (projectId: string) => request<Sprints>('GET', `/projects/${id(projectId)}/sprints`),
  createSprint: async (projectId: string) =>
    (await request<{ sprint: Sprint }>('POST', `/projects/${id(projectId)}/sprints`)).sprint,
  updateSprint: async (
    sprintId: string,
    patch: { name?: string; goal?: string; startsOn?: string | null; endsOn?: string | null },
  ) => (await request<{ sprint: Sprint }>('PATCH', `/sprints/${id(sprintId)}`, patch)).sprint,
  startSprint: async (sprintId: string, input: { goal: string; startsOn: string; endsOn: string }) =>
    (await request<{ sprint: Sprint }>('POST', `/sprints/${id(sprintId)}/start`, input)).sprint,
  finishSprint: async (sprintId: string, moveTo: string | null) =>
    (await request<{ sprint: Sprint }>('POST', `/sprints/${id(sprintId)}/finish`, { moveTo })).sprint,
  deleteSprint: async (sprintId: string) => {
    await request('DELETE', `/sprints/${id(sprintId)}`)
  },
  itemLinks: async (itemId: string) =>
    await request<{ links: Link[]; items: Item[] }>('GET', `/items/${id(itemId)}/links`),
  projectLinks: async (projectId: string) =>
    (await request<{ links: Link[] }>('GET', `/projects/${id(projectId)}/links`)).links,
  addLink: async (itemId: string, way: LinkWay, otherId: string) =>
    await request<{ link: Link; item: Item }>('POST', `/items/${id(itemId)}/links`, { way, itemId: otherId }),
  removeLink: async (linkId: string) => {
    await request('DELETE', `/links/${id(linkId)}`)
  },
  roomTasks: async (roomId: string) =>
    (await request<{ items: Item[] }>('GET', `/rooms/${id(roomId)}/tasks`)).items,
  meetingTasks: async (meetingId: string) =>
    (await request<{ items: Item[] }>('GET', `/meetings/${id(meetingId)}/tasks`)).items,
  myDue: async (from: string, to: string) =>
    (await request<{ items: Item[] }>('GET', `/me/items/due?from=${from}&to=${to}`)).items,
  channelDue: async (channelId: string, from: string, to: string) =>
    (await request<{ items: Item[] }>('GET', `/channels/${id(channelId)}/items/due?from=${from}&to=${to}`))
      .items,
  setLimit: async (statusId: string, wipLimit: number | null) =>
    (await request<{ project: Project }>('PATCH', `/statuses/${id(statusId)}`, { wipLimit })).project,
  saveFlow: async (projectId: string, draft: FlowDraft) =>
    await request<{ project: Project; moved: number }>('PUT', `/projects/${id(projectId)}/flow`, {
      statuses: draft.statuses.map(({ ref, name, category, icon, wipLimit, moves }) => ({
        ref,
        name,
        category,
        icon,
        wipLimit,
        moves,
      })),
      moveItems: draft.moveItems,
    }),
}

export const taskKeys = {
  projects: (channelId: string) => ['projects', channelId] as const,
  items: (projectId: string) => ['items', projectId] as const,
  item: (channelId: string, key: string) => ['item', channelId, key.toUpperCase()] as const,
  sprints: (projectId: string) => ['sprints', projectId] as const,
  roomTasks: (roomId: string) => ['room-tasks', roomId] as const,
  meetingTasks: (meetingId: string) => ['meeting-tasks', meetingId] as const,
  /** Due items: mine (`me`) or a channel's, for a range of days. */
  due: (scope: string, from: string, to: string) => ['due-items', scope, from, to] as const,
  views: (projectId: string) => ['task-views', projectId] as const,
  columns: (projectId: string) => ['task-columns', projectId] as const,
  itemLinks: (itemId: string) => ['item-links', itemId] as const,
  projectLinks: (projectId: string) => ['project-links', projectId] as const,
}

/** An item's links, with the items at their other ends. */
export function useItemLinks(itemId: string | undefined) {
  return useQuery({
    queryKey: taskKeys.itemLinks(itemId ?? ''),
    queryFn: () => tasksApi.itemLinks(itemId ?? ''),
    enabled: !!itemId,
    staleTime: 60_000,
  })
}

/** Every link touching a project's items: what waits on what, for rows and cards. */
export function useProjectLinks(projectId: string | undefined) {
  return useQuery({
    queryKey: taskKeys.projectLinks(projectId ?? ''),
    queryFn: () => tasksApi.projectLinks(projectId ?? ''),
    enabled: !!projectId,
    staleTime: 60_000,
  })
}

/** Links change rarely: read them again wherever they show. */
function linksChanged(client: QueryClient) {
  void client.invalidateQueries({ queryKey: ['item-links'] })
  void client.invalidateQueries({ queryKey: ['project-links'] })
}

export function useLinkMutations() {
  const client = useQueryClient()
  return {
    addLink: useMutation({
      mutationFn: (args: { item: Item; way: LinkWay; other: Item }) =>
        tasksApi.addLink(args.item.id, args.way, args.other.id),
      onSuccess: () => linksChanged(client),
    }),
    removeLink: useMutation({
      mutationFn: (link: Link) => tasksApi.removeLink(link.id),
      onSuccess: () => linksChanged(client),
    }),
  }
}

/** Items made from messages in a room, kept live by item events. */
export function useRoomTasks(roomId: string, enabled: boolean) {
  return useQuery({
    queryKey: taskKeys.roomTasks(roomId),
    queryFn: () => tasksApi.roomTasks(roomId),
    enabled,
    staleTime: 60_000,
  })
}

export function useMeetingTasks(meetingId: string, enabled: boolean) {
  return useQuery({
    queryKey: taskKeys.meetingTasks(meetingId),
    queryFn: () => tasksApi.meetingTasks(meetingId),
    enabled,
    staleTime: 60_000,
  })
}

/** Items due between two days (YYYY-MM-DD): mine across channels, or one channel's. */
export function useDueItems(channelId: string | 'me', from: string, to: string, enabled = true) {
  return useQuery({
    queryKey: taskKeys.due(channelId, from, to),
    queryFn: () => (channelId === 'me' ? tasksApi.myDue(from, to) : tasksApi.channelDue(channelId, from, to)),
    enabled,
    staleTime: 60_000,
  })
}

/** My saved views on a project. */
export function useViews(projectId: string | undefined) {
  return useQuery({
    queryKey: taskKeys.views(projectId ?? ''),
    queryFn: () => tasksApi.views(projectId ?? ''),
    enabled: !!projectId,
    staleTime: 5 * 60_000,
  })
}

/** The list's columns as I see them on a project. */
export function useColumns(projectId: string | undefined) {
  return useQuery({
    queryKey: taskKeys.columns(projectId ?? ''),
    queryFn: () => tasksApi.columns(projectId ?? ''),
    enabled: !!projectId,
    staleTime: 5 * 60_000,
  })
}

/** Saving and removing saved views; saving my columns, resetting them, the project's default. */
export function useViewMutations(projectId: string) {
  const client = useQueryClient()
  const setViews = (change: (views: View[]) => View[]) =>
    client.setQueryData<View[]>(taskKeys.views(projectId), (views) => change(views ?? []))
  const setLayout = (layout: Layout) => client.setQueryData(taskKeys.columns(projectId), layout)
  return {
    createView: useMutation({
      mutationFn: (input: { name: string; filter: Filter }) => tasksApi.createView(projectId, input),
      onSuccess: (view) => setViews((views) => [...views, view]),
    }),
    deleteView: useMutation({
      mutationFn: (view: View) => tasksApi.deleteView(view.id),
      onSuccess: (_, view) => setViews((views) => views.filter((each) => each.id !== view.id)),
    }),
    saveColumns: useMutation({
      mutationFn: (columns: Column[]) => tasksApi.saveColumns(projectId, columns),
      onMutate: (columns) => {
        const before = client.getQueryData<Layout>(taskKeys.columns(projectId))
        if (before) setLayout({ ...before, columns, own: true })
        return before
      },
      onSuccess: setLayout,
      onError: (_, __, before) => before && setLayout(before),
    }),
    resetColumns: useMutation({
      mutationFn: () => tasksApi.resetColumns(projectId),
      onSuccess: setLayout,
    }),
    saveDefaultColumns: useMutation({
      mutationFn: (columns: Column[]) => tasksApi.saveDefaultColumns(projectId, columns),
      onSuccess: setLayout,
    }),
  }
}

export function useSprints(projectId: string | undefined) {
  return useQuery({
    queryKey: taskKeys.sprints(projectId ?? ''),
    queryFn: () => tasksApi.sprints(projectId ?? ''),
    enabled: !!projectId,
    staleTime: 60_000,
  })
}

function placeSprint(client: QueryClient, sprint: Sprint | null, gone?: { id: string; projectId: string }) {
  const projectId = sprint?.projectId ?? gone?.projectId ?? ''
  client.setQueryData<Sprints>(taskKeys.sprints(projectId), (data) => {
    if (!data) return data
    const rest = data.sprints.filter((each) => each.id !== (sprint?.id ?? gone?.id))
    // A sprint that is done changes everyone's usual points: read them again.
    if (sprint?.state === 'done') void client.invalidateQueries({ queryKey: taskKeys.sprints(projectId) })
    return { ...data, sprints: sprint ? [...rest, sprint] : rest }
  })
}

export function useProjects(channelId: string) {
  return useQuery({
    queryKey: taskKeys.projects(channelId),
    queryFn: () => tasksApi.projects(channelId),
    staleTime: 60_000,
  })
}

export function useItems(projectId: string | undefined) {
  return useQuery({
    queryKey: taskKeys.items(projectId ?? ''),
    queryFn: () => tasksApi.items(projectId ?? ''),
    enabled: !!projectId,
    staleTime: 60_000,
  })
}

/** One item by its key, seeded from its project's list when that is loaded. */
export function useItem(channelId: string, key: string) {
  const client = useQueryClient()
  return useQuery({
    queryKey: taskKeys.item(channelId, key),
    queryFn: () => tasksApi.item(channelId, key),
    staleTime: 30_000,
    initialData: () => {
      for (const [, list] of client.getQueriesData<Item[]>({ queryKey: ['items'] }))
        for (const item of list ?? [])
          if (item.channelId === channelId && item.key === key.toUpperCase()) return item
      return undefined
    },
  })
}

function placeProject(client: QueryClient, project: Project) {
  client.setQueryData<Project[]>(taskKeys.projects(project.channelId), (list) =>
    list
      ? list.some((p) => p.id === project.id)
        ? list.map((p) => (p.id === project.id ? project : p))
        : [...list, project]
      : list,
  )
}

/** Puts an item in its project's list and its own entry, or takes it out. */
function placeItem(client: QueryClient, item: Item | null, gone?: { id: string; projectId: string }) {
  const projectId = item?.projectId ?? gone?.projectId ?? ''
  const itemId = item?.id ?? gone?.id
  client.setQueryData<Item[]>(taskKeys.items(projectId), (list) => {
    if (!list) return list
    const rest = list.filter((each) => each.id !== itemId)
    if (!item) return rest
    const had = list.some((each) => each.id === item.id)
    return had ? list.map((each) => (each.id === item.id ? item : each)) : [...rest, item]
  })
  for (const [key, cached] of client.getQueriesData<Item>({ queryKey: ['item'] })) {
    if (!cached || cached.id !== itemId) continue
    // Its key changed with its project's: the old address reads it again (and finds it gone).
    if (item && cached.key === item.key) client.setQueryData(key, item)
    else void client.invalidateQueries({ queryKey: key })
  }
  if (item) client.setQueryData(taskKeys.item(item.channelId, item.key), item)
  // The lists that hold items by where they came from, or by when they are due.
  const swap = (list: Item[] | undefined, keep: boolean) => {
    if (!list) return list
    const rest = list.filter((each) => each.id !== itemId)
    return item && keep
      ? list.some((each) => each.id === item.id)
        ? list.map((each) => (each.id === item.id ? item : each))
        : [...rest, item]
      : rest
  }
  for (const [key] of client.getQueriesData<Item[]>({ queryKey: ['room-tasks'] }))
    client.setQueryData<Item[]>(key, (list) => swap(list, !!item && item.sourceRoomId === key[1]))
  for (const [key] of client.getQueriesData<Item[]>({ queryKey: ['meeting-tasks'] }))
    client.setQueryData<Item[]>(key, (list) => swap(list, !!item && item.meetingId === key[1]))
  void client.invalidateQueries({ queryKey: ['due-items'] })
}

export function applyTaskEvent(client: QueryClient, event: TaskEvent) {
  switch (event.type) {
    case 'project.created':
    case 'project.updated':
      placeProject(client, event.data)
      break
    case 'project.deleted':
      client.setQueryData<Project[]>(taskKeys.projects(event.data.channelId), (list) =>
        list?.filter((p) => p.id !== event.data.id),
      )
      client.removeQueries({ queryKey: taskKeys.items(event.data.id) })
      break
    case 'item.created':
    case 'item.updated':
      placeItem(client, event.data)
      break
    case 'item.deleted':
      placeItem(client, null, event.data)
      // Its links went with it.
      linksChanged(client)
      break
    case 'link.created':
    case 'link.deleted':
      linksChanged(client)
      break
    case 'sprint.created':
    case 'sprint.updated':
      placeSprint(client, event.data)
      break
    case 'sprint.deleted':
      placeSprint(client, null, event.data)
      break
  }
}

export function useTaskMutations() {
  const client = useQueryClient()
  return {
    createProject: useMutation({
      mutationFn: (args: { channelId: string; key: string; name: string }) =>
        tasksApi.createProject(args.channelId, { key: args.key, name: args.name }),
      onSuccess: (project) => placeProject(client, project),
    }),
    updateProject: useMutation({
      mutationFn: (args: { id: string; key?: string; name?: string }) =>
        tasksApi.updateProject(args.id, { key: args.key, name: args.name }),
      onSuccess: (project) => {
        placeProject(client, project)
        void client.invalidateQueries({ queryKey: taskKeys.items(project.id) })
      },
    }),
    deleteProject: useMutation({
      mutationFn: (project: Project) => tasksApi.deleteProject(project.id),
      onSuccess: (_, project) =>
        applyTaskEvent(client, {
          type: 'project.deleted',
          data: { id: project.id, channelId: project.channelId },
        }),
    }),
    createItem: useMutation({
      mutationFn: (args: { projectId: string; input: NewItem }) =>
        tasksApi.createItem(args.projectId, args.input),
      onSuccess: (item) => placeItem(client, item),
    }),
    updateItem: useMutation({
      mutationFn: (args: { item: Item; patch: ItemPatch }) => tasksApi.updateItem(args.item.id, args.patch),
      // The change shows at once; the server's answer (or the list read again) settles it.
      onMutate: ({ item, patch }) => {
        const moved = patch.statusId !== undefined && patch.statusId !== item.statusId
        placeItem(client, { ...item, ...patch, ...(moved ? { statusAt: new Date().toISOString() } : {}) })
      },
      onSuccess: (item) => placeItem(client, item),
      onError: (_, { item }) => placeItem(client, item),
    }),
    bulkUpdate: useMutation({
      mutationFn: (args: { projectId: string; items: Item[]; patch: BulkPatch }) =>
        tasksApi.bulkUpdate(
          args.projectId,
          args.items.map((item) => item.id),
          args.patch,
        ),
      onMutate: ({ items, patch }) => {
        const at = new Date().toISOString()
        for (const item of items) {
          const moved = patch.statusId !== undefined && patch.statusId !== item.statusId
          placeItem(client, { ...item, ...patch, ...(moved ? { statusAt: at } : {}) })
        }
      },
      onSuccess: (items) => {
        for (const item of items) placeItem(client, item)
      },
      onError: (_, { items }) => {
        for (const item of items) placeItem(client, item)
      },
    }),
    deleteItem: useMutation({
      mutationFn: (item: Item) => tasksApi.deleteItem(item.id),
      onSuccess: (_, item) => {
        placeItem(client, null, item)
        // Its sub-tasks went with it, and an epic's work was freed: read the list again.
        if (item.type !== 'subtask')
          void client.invalidateQueries({ queryKey: taskKeys.items(item.projectId) })
      },
    }),
    createSprint: useMutation({
      mutationFn: (projectId: string) => tasksApi.createSprint(projectId),
      onSuccess: (sprint) => placeSprint(client, sprint),
    }),
    updateSprint: useMutation({
      mutationFn: (args: { sprint: Sprint; patch: { name?: string; goal?: string } }) =>
        tasksApi.updateSprint(args.sprint.id, args.patch),
      onSuccess: (sprint) => placeSprint(client, sprint),
    }),
    startSprint: useMutation({
      mutationFn: (args: { sprint: Sprint; goal: string; startsOn: string; endsOn: string }) =>
        tasksApi.startSprint(args.sprint.id, {
          goal: args.goal,
          startsOn: args.startsOn,
          endsOn: args.endsOn,
        }),
      onSuccess: (sprint) => placeSprint(client, sprint),
    }),
    finishSprint: useMutation({
      mutationFn: (args: { sprint: Sprint; moveTo: string | null }) =>
        tasksApi.finishSprint(args.sprint.id, args.moveTo),
      onSuccess: (sprint) => {
        placeSprint(client, sprint)
        void client.invalidateQueries({ queryKey: taskKeys.items(sprint.projectId) })
      },
    }),
    deleteSprint: useMutation({
      mutationFn: (sprint: Sprint) => tasksApi.deleteSprint(sprint.id),
      onSuccess: (_, sprint) => {
        placeSprint(client, null, sprint)
        void client.invalidateQueries({ queryKey: taskKeys.items(sprint.projectId) })
      },
    }),
    setLimit: useMutation({
      mutationFn: (args: { statusId: string; wipLimit: number | null }) =>
        tasksApi.setLimit(args.statusId, args.wipLimit),
      onSuccess: (project) => placeProject(client, project),
    }),
    saveFlow: useMutation({
      mutationFn: (args: { projectId: string; draft: FlowDraft }) =>
        tasksApi.saveFlow(args.projectId, args.draft),
      onSuccess: ({ project, moved }) => {
        placeProject(client, project)
        if (moved) void client.invalidateQueries({ queryKey: taskKeys.items(project.id) })
      },
    }),
  }
}
