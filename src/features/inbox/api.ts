import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { request } from '@/api/client'
import { useSettings } from '@/features/settings/settingsStore'
import { DEFAULT_REACH, type InboxKind, isInboxKind, type Reach } from './kinds'

/** What an item shows, kept with it so it still reads after its meeting is gone. */
export type InboxData = {
  title?: string
  startsAt?: string
  endsAt?: string
  /** The meeting's room, to join from a reminder. */
  roomId?: string
  /** A moved meeting's start before the move. */
  was?: string
  every?: string
  /** How many meetings a cancel took. */
  count?: number
  /** Why someone declined my meeting. */
  reason?: string
  /** A task's key then ("ATL-142"). */
  key?: string
  /** A moved task's status before and after. */
  from?: string
  to?: string
  /** The start of a comment; people it names are `<@id>`. */
  excerpt?: string
  commentId?: string
}

export type InboxItem = {
  id: string
  channelId: string
  kind: InboxKind
  meetingId: string | null
  /** The task it is about. */
  itemId?: string | null
  actorId: string | null
  data: InboxData
  createdAt: string
  readAt: string | null
}

export type InboxEvent =
  | { type: 'inbox.added'; data: InboxItem }
  | { type: 'inbox.read'; data: { ids: string[] } }

type InboxPage = { items: InboxItem[]; unread: number }

export const inboxKey = ['inbox'] as const

export const inboxApi = {
  /** The newest 50 items; a kind this build does not know is left out. */
  list: async () => {
    const page = await request<InboxPage>('GET', '/me/inbox?limit=50')
    return { ...page, items: page.items.filter((item) => isInboxKind(item.kind)) }
  },
  read: (ids: string[] | 'all') =>
    request<{ ids: string[] }>('POST', '/me/inbox/read', ids === 'all' ? { all: true } : { ids }),
}

export function useInbox(enabled = true) {
  return useQuery({ queryKey: inboxKey, queryFn: inboxApi.list, enabled, staleTime: 60_000 })
}

/** Where each kind reaches me on this device. */
export function useReach(): Record<InboxKind, Reach> {
  const { inboxReach } = useSettings()
  return useMemo(() => ({ ...DEFAULT_REACH, ...inboxReach }), [inboxReach])
}

/** The items Speik shows me (the kinds I keep in Speik), and how many of them are unread. */
export function useShownInbox(enabled = true) {
  const { data, isPending, isError } = useInbox(enabled)
  const reach = useReach()
  return useMemo(() => {
    const items = (data?.items ?? []).filter((item) => reach[item.kind].speik)
    return { items, unread: items.filter((item) => !item.readAt).length, isPending, isError }
  }, [data, reach, isPending, isError])
}

function markLocally(client: QueryClient, ids: string[] | 'all', at = new Date().toISOString()) {
  client.setQueryData<InboxPage>(inboxKey, (page) =>
    page
      ? {
          unread: 0,
          items: page.items.map((item) =>
            !item.readAt && (ids === 'all' || ids.includes(item.id)) ? { ...item, readAt: at } : item,
          ),
        }
      : page,
  )
}

export function useMarkRead() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: inboxApi.read,
    onMutate: (ids) => markLocally(client, ids),
    onError: () => void client.invalidateQueries({ queryKey: inboxKey }),
  })
}

/** Realtime: a new item on top; items read in another tab. */
export function applyInboxEvent(client: QueryClient, event: InboxEvent) {
  if (event.type === 'inbox.read') return markLocally(client, event.data.ids)
  if (!isInboxKind(event.data.kind)) return
  const item = event.data
  client.setQueryData<InboxPage>(inboxKey, (page) =>
    page && !page.items.some((each) => each.id === item.id)
      ? { unread: page.unread + 1, items: [item, ...page.items] }
      : page,
  )
}
