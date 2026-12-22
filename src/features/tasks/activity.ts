import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { request, upload } from '@/api/client'

/** An image on a comment; its bytes are at `/api/task-files/:id`. */
export type TaskFile = { id: string; mime: string; size: number; width: number | null; height: number | null }

export type Comment = {
  id: string
  itemId: string
  authorId: string | null
  /** The comment it replies to; replies go one level deep. */
  parentId: string | null
  /** People it names are `<@id>`. Empty once removed. */
  body: string
  mentions: string[]
  files: TaskFile[]
  createdAt: string
  editedAt: string | null
  removed: boolean
}

/** A comment asked someone for their input. */
export type Ask = {
  id: string
  itemId: string
  commentId: string
  askerId: string | null
  userId: string
  answerId: string | null
  answeredAt: string | null
  createdAt: string
}

export type HistoryField =
  | 'created'
  | 'status'
  | 'assignee'
  | 'priority'
  | 'type'
  | 'title'
  | 'due'
  | 'points'
  | 'sprint'
  | 'parent'
  | 'link'

export type HistoryEntry = {
  id: string
  itemId: string
  actorId: string | null
  field: HistoryField
  before: string | null
  after: string | null
  at: string
}

export type Activity = { comments: Comment[]; asks: Ask[]; history: HistoryEntry[]; followers: string[] }

export type ActivityEvent = { type: 'item.activity'; data: { itemId: string; channelId: string } }

export type NewComment = { body: string; parentId?: string | null; ask?: boolean; fileIds?: string[] }

const id = encodeURIComponent

export const activityApi = {
  get: (itemId: string) => request<Activity>('GET', `/items/${id(itemId)}/activity`),
  comment: async (itemId: string, input: NewComment) =>
    (await request<{ comment: Comment }>('POST', `/items/${id(itemId)}/comments`, input)).comment,
  edit: async (commentId: string, body: string) =>
    (await request<{ comment: Comment }>('PATCH', `/comments/${id(commentId)}`, { body })).comment,
  remove: async (commentId: string) => {
    await request('DELETE', `/comments/${id(commentId)}`)
  },
  closeAsk: async (askId: string) => (await request<{ ask: Ask }>('POST', `/asks/${id(askId)}/close`)).ask,
  follow: async (itemId: string, on: boolean) =>
    (await request<{ followers: string[] }>(on ? 'PUT' : 'DELETE', `/items/${id(itemId)}/follow`)).followers,
  upload: async (itemId: string, blob: Blob, type: string, size: { width: number; height: number }) =>
    (
      await upload<{ file: TaskFile }>(
        `/items/${id(itemId)}/files?width=${Math.round(size.width)}&height=${Math.round(size.height)}`,
        blob,
        type,
      )
    ).file,
}

export const activityKey = (itemId: string) => ['item-activity', itemId] as const

export function useActivity(itemId: string | undefined) {
  return useQuery({
    queryKey: activityKey(itemId ?? ''),
    queryFn: () => activityApi.get(itemId ?? ''),
    enabled: !!itemId,
    staleTime: 30_000,
  })
}

/** Someone changed an item's comments, asks, followers or history: read them again if open. */
export function applyActivityEvent(client: QueryClient, event: ActivityEvent) {
  void client.invalidateQueries({ queryKey: activityKey(event.data.itemId) })
}

export function useActivityMutations(itemId: string) {
  const client = useQueryClient()
  const refresh = () => client.invalidateQueries({ queryKey: activityKey(itemId) })
  return {
    comment: useMutation({
      mutationFn: (input: NewComment) => activityApi.comment(itemId, input),
      onSuccess: refresh,
    }),
    edit: useMutation({
      mutationFn: ({ commentId, body }: { commentId: string; body: string }) =>
        activityApi.edit(commentId, body),
      onSuccess: refresh,
    }),
    remove: useMutation({ mutationFn: activityApi.remove, onSuccess: refresh }),
    closeAsk: useMutation({ mutationFn: activityApi.closeAsk, onSuccess: refresh }),
    follow: useMutation({
      mutationFn: (on: boolean) => activityApi.follow(itemId, on),
      onSuccess: (followers) =>
        client.setQueryData<Activity>(activityKey(itemId), (now) => (now ? { ...now, followers } : now)),
    }),
  }
}
