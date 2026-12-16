import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { request } from '@/api/client'

export const ITEM_TYPES = ['story', 'task', 'bug'] as const
export type ItemType = (typeof ITEM_TYPES)[number]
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
}

export type ItemPatch = Partial<ItemInput> & { rank?: number }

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
  createItem: async (projectId: string, input: Partial<ItemInput> & { title: string }) =>
    (await request<{ item: Item }>('POST', `/projects/${id(projectId)}/items`, input)).item,
  updateItem: async (itemId: string, patch: ItemPatch) =>
    (await request<{ item: Item }>('PATCH', `/items/${id(itemId)}`, patch)).item,
  deleteItem: async (itemId: string) => {
    await request('DELETE', `/items/${id(itemId)}`)
  },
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
  setLimit: async (statusId: string, wipLimit: number | null) =>
    (await request<{ project: Project }>('PATCH', `/statuses/${id(statusId)}`, { wipLimit })).project,
}

export const taskKeys = {
  projects: (channelId: string) => ['projects', channelId] as const,
  items: (projectId: string) => ['items', projectId] as const,
  item: (channelId: string, key: string) => ['item', channelId, key.toUpperCase()] as const,
  sprints: (projectId: string) => ['sprints', projectId] as const,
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
      mutationFn: (args: { projectId: string; input: Partial<ItemInput> & { title: string } }) =>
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
    deleteItem: useMutation({
      mutationFn: (item: Item) => tasksApi.deleteItem(item.id),
      onSuccess: (_, item) => placeItem(client, null, item),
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
  }
}
