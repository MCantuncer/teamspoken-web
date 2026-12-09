import {
  type InfiniteData,
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { isUnauthorized } from './client'
import { api } from './endpoints'
import type { Message, MessagePage, Room, User } from './types'

export const PAGE_SIZE = 50

export const keys = {
  me: ['me'] as const,
  users: ['users'] as const,
  rooms: ['rooms'] as const,
  presence: ['presence'] as const,
  messages: (roomId: string) => ['messages', roomId] as const,
}

export type MessagePages = InfiniteData<MessagePage, string | undefined>

const GROUP_NAME_KEY = 'teamspoken.groupName'

export function rememberGroupName(name: string) {
  localStorage.setItem(GROUP_NAME_KEY, name)
}

export function useMe() {
  return useQuery({
    queryKey: keys.me,
    queryFn: async () => {
      try {
        const me = await api.me()
        if (me.groupName) rememberGroupName(me.groupName)
        return {
          user: me.user,
          groupName: me.groupName ?? localStorage.getItem(GROUP_NAME_KEY) ?? 'TeamSpoken',
        }
      } catch (error) {
        if (isUnauthorized(error)) return null
        throw error
      }
    },
    staleTime: Number.POSITIVE_INFINITY,
  })
}

export function useUsers() {
  return useQuery({ queryKey: keys.users, queryFn: api.users, staleTime: 60_000 })
}

/** Users by id, for looking up authors and voice members. */
export function useUserMap() {
  const { data } = useUsers()
  const map = new Map<string, User>()
  for (const user of data ?? []) map.set(user.id, user)
  return map
}

export function useRooms() {
  return useQuery({
    queryKey: keys.rooms,
    queryFn: async () => (await api.rooms()).sort((a, b) => a.position - b.position),
    staleTime: 30_000,
  })
}

/** Ids of the users the WebSocket says are online. Seeded from `GET /api/users` when it reports it. */
export function usePresence() {
  const users = useUsers().data
  const { data } = useQuery({
    queryKey: keys.presence,
    queryFn: () => new Set<string>(),
    initialData: () => new Set<string>(),
    staleTime: Number.POSITIVE_INFINITY,
  })
  const online = new Set(data)
  for (const user of users ?? []) if (user.online) online.add(user.id)
  return online
}

export function useMessages(roomId: string) {
  return useInfiniteQuery({
    queryKey: keys.messages(roomId),
    queryFn: ({ pageParam }) => api.messages(roomId, pageParam, PAGE_SIZE),
    initialPageParam: undefined as string | undefined,
    // Pages are newest first: the next page starts before the oldest message of the last one.
    getNextPageParam: (last) => (last.hasMore ? last.messages[last.messages.length - 1]?.id : undefined),
    staleTime: Number.POSITIVE_INFINITY,
  })
}

/** Puts a message at the front of a room's newest page, once. */
export function addMessage(client: QueryClient, message: Message) {
  client.setQueryData<MessagePages>(keys.messages(message.roomId), (data) => {
    if (!data) return data
    if (data.pages.some((page) => page.messages.some((m) => m.id === message.id))) return data
    const [first = { messages: [], hasMore: false }, ...rest] = data.pages
    return { ...data, pages: [{ ...first, messages: [message, ...first.messages] }, ...rest] }
  })
}

export function patchMessage(client: QueryClient, roomId: string, id: string, next: Message | null) {
  client.setQueryData<MessagePages>(keys.messages(roomId), (data) => {
    if (!data) return data
    return {
      ...data,
      pages: data.pages.map((page) => ({
        ...page,
        messages: next
          ? page.messages.map((m) => (m.id === id ? next : m))
          : page.messages.filter((m) => m.id !== id),
      })),
    }
  })
}

export function setRooms(client: QueryClient, update: (rooms: Room[]) => Room[]) {
  client.setQueryData<Room[]>(keys.rooms, (rooms) =>
    rooms ? update(rooms).sort((a, b) => a.position - b.position) : rooms,
  )
}

export function useSendMessage(roomId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: string) => api.sendMessage(roomId, body),
    onSuccess: (message) => addMessage(client, message),
  })
}

export function useRoomMutations() {
  const client = useQueryClient()
  const create = useMutation({
    mutationFn: api.createRoom,
    onSuccess: (room) => setRooms(client, (rooms) => [...rooms.filter((r) => r.id !== room.id), room]),
  })
  const rename = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => api.renameRoom(id, name),
    onSuccess: (room) =>
      setRooms(client, (rooms) => rooms.map((r) => (r.id === room.id ? { ...room, voice: r.voice } : r))),
  })
  const remove = useMutation({
    mutationFn: api.deleteRoom,
    onSuccess: (_, id) => setRooms(client, (rooms) => rooms.filter((r) => r.id !== id)),
  })
  return { create, rename, remove }
}

export function useUpdateMe() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: api.updateMe,
    onSuccess: (user) => {
      client.setQueryData(keys.me, (me: { user: User; groupName: string } | null | undefined) =>
        me ? { ...me, user } : me,
      )
      client.setQueryData<User[]>(keys.users, (users) => users?.map((u) => (u.id === user.id ? user : u)))
    },
  })
}
