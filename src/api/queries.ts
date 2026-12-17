import {
  type InfiniteData,
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useMemo } from 'react'
import { shownMember } from '@/features/work/workName'
import { isUnauthorized } from './client'
import { api, type ChannelPatch, type TimeOutMinutes } from './endpoints'
import { byRoomOrder } from './roomOrder'
import type {
  AdminUser,
  Channel,
  ChannelBan,
  Me,
  Member,
  Message,
  MessagePage,
  MyChannel,
  ReportedPerson,
  ReportReason,
  Role,
  Room,
  User,
} from './types'

export const PAGE_SIZE = 50

export const keys = {
  me: ['me'] as const,
  channels: ['channels'] as const,
  rooms: (channelId: string) => ['rooms', channelId] as const,
  members: (channelId: string) => ['members', channelId] as const,
  messages: (roomId: string) => ['messages', roomId] as const,
  features: ['features'] as const,
  adminUsers: ['admin', 'users'] as const,
  adminReports: ['admin', 'reports'] as const,
  adminRemoved: ['admin', 'removed'] as const,
  bans: (channelId: string) => ['bans', channelId] as const,
}

export type MessagePages = InfiniteData<MessagePage, string | undefined>

/* ------------------------------------------------------------------ reads */

/** The signed-in user, or `null` when signed out. */
export function useMe() {
  return useQuery({
    queryKey: keys.me,
    queryFn: async () => {
      try {
        return await api.me()
      } catch (error) {
        if (isUnauthorized(error)) return null
        throw error
      }
    },
    staleTime: Number.POSITIVE_INFINITY,
  })
}

/** My channels, in my dock order. */
/** What the server has switched on (images and voice messages need a storage bucket). */
export function useFeatures() {
  return useQuery({ queryKey: keys.features, queryFn: api.features, staleTime: 10 * 60_000 })
}

export function useChannels() {
  return useQuery({ queryKey: keys.channels, queryFn: api.channels, staleTime: 60_000 })
}

export function useChannel(channelId: string | undefined) {
  const { data } = useChannels()
  return data?.find((channel) => channel.id === channelId)
}

export function useRooms(channelId: string | undefined) {
  return useQuery({
    queryKey: keys.rooms(channelId ?? ''),
    queryFn: async () => (await api.rooms(channelId ?? '')).sort(byRoomOrder),
    enabled: !!channelId,
    staleTime: 60_000,
  })
}

/**
 * The rooms of every channel I am in, loaded up front: a message event names only its room, and
 * the dock needs to know which channel that room is in to show it as unread.
 */
export function useRoomChannelIndex(channels: MyChannel[] | undefined) {
  const results = useQueries({
    queries: (channels ?? []).map((channel) => ({
      queryKey: keys.rooms(channel.id),
      queryFn: async () => (await api.rooms(channel.id)).sort(byRoomOrder),
      staleTime: 60_000,
    })),
  })
  const signature = results.map((result) => result.dataUpdatedAt).join()
  // biome-ignore lint/correctness/useExhaustiveDependencies: `signature` changes whenever any room list does.
  return useMemo(() => {
    const index = new Map<string, string>()
    for (const result of results) for (const room of result.data ?? []) index.set(room.id, room.channelId)
    return index
  }, [signature])
}

export function useMembers(channelId: string | undefined) {
  return useQuery({
    queryKey: keys.members(channelId ?? ''),
    queryFn: async () => (await api.members(channelId ?? '')).map(shownMember),
    enabled: !!channelId,
    staleTime: 60_000,
  })
}

/** A channel's members by user id, for authors and voice rows. */
export function useMemberMap(channelId: string | undefined) {
  const { data } = useMembers(channelId)
  return useMemo(() => new Map((data ?? []).map((member) => [member.id, member])), [data])
}

export function useMessages(roomId: string) {
  return useInfiniteQuery({
    queryKey: keys.messages(roomId),
    queryFn: ({ pageParam }) => api.messages(roomId, pageParam, PAGE_SIZE),
    initialPageParam: undefined as string | undefined,
    // Pages are newest first: the next page starts before the oldest message of the last one.
    getNextPageParam: (last) => (last.hasMore ? last.messages.at(-1)?.id : undefined),
    staleTime: Number.POSITIVE_INFINITY,
  })
}

/* ------------------------------------------------------------------ cache writes (shared with the socket) */

export function upsertChannel(client: QueryClient, channel: Channel | MyChannel) {
  client.setQueryData<MyChannel[]>(keys.channels, (channels) => {
    if (!channels) return channels
    const existing = channels.find((c) => c.id === channel.id)
    if (existing) return channels.map((c) => (c.id === channel.id ? { ...c, ...channel } : c))
    return 'role' in channel ? [...channels, channel] : channels
  })
}

export function dropChannel(client: QueryClient, channelId: string) {
  client.setQueryData<MyChannel[]>(keys.channels, (channels) => channels?.filter((c) => c.id !== channelId))
  for (const room of client.getQueryData<Room[]>(keys.rooms(channelId)) ?? []) {
    client.removeQueries({ queryKey: keys.messages(room.id) })
  }
  client.removeQueries({ queryKey: keys.rooms(channelId) })
  client.removeQueries({ queryKey: keys.members(channelId) })
}

export function orderChannels(client: QueryClient, channelIds: string[]) {
  client.setQueryData<MyChannel[]>(keys.channels, (channels) => {
    if (!channels) return channels
    const rank = new Map(channelIds.map((id, index) => [id, index]))
    const last = channelIds.length
    return [...channels].sort((a, b) => (rank.get(a.id) ?? last) - (rank.get(b.id) ?? last))
  })
}

export function setMyRole(client: QueryClient, channelId: string, role: Role) {
  client.setQueryData<MyChannel[]>(keys.channels, (channels) =>
    channels?.map((c) => (c.id === channelId ? { ...c, role } : c)),
  )
}

export function updateRooms(client: QueryClient, channelId: string, update: (rooms: Room[]) => Room[]) {
  client.setQueryData<Room[]>(keys.rooms(channelId), (rooms) =>
    rooms ? update(rooms).sort(byRoomOrder) : rooms,
  )
}

export function upsertRoom(client: QueryClient, room: Room) {
  updateRooms(client, room.channelId, (rooms) => {
    const existing = rooms.find((r) => r.id === room.id)
    // Voice presence has its own events; a room update may not carry the latest of it.
    const next = existing ? { ...room, voice: room.voice ?? existing.voice } : room
    return [...rooms.filter((r) => r.id !== room.id), next]
  })
}

export function dropRoom(client: QueryClient, channelId: string, roomId: string) {
  updateRooms(client, channelId, (rooms) => rooms.filter((r) => r.id !== roomId))
  client.removeQueries({ queryKey: keys.messages(roomId) })
}

/** One voice call at a time per person: joining one room of a channel leaves the others. */
export function setVoice(
  client: QueryClient,
  channelId: string,
  roomId: string,
  userId: string,
  joined: boolean,
) {
  updateRooms(client, channelId, (rooms) =>
    rooms.map((room) => {
      const without = room.voice.filter((id) => id !== userId)
      return { ...room, voice: joined && room.id === roomId ? [...without, userId] : without }
    }),
  )
}

export function upsertMember(client: QueryClient, channelId: string, sent: Member) {
  const member = shownMember(sent)
  client.setQueryData<Member[]>(keys.members(channelId), (members) => {
    if (!members) return members
    const found = members.some((m) => m.id === member.id)
    return found ? members.map((m) => (m.id === member.id ? member : m)) : [...members, member]
  })
}

export function dropMember(client: QueryClient, channelId: string, userId: string) {
  client.setQueryData<Member[]>(keys.members(channelId), (members) => members?.filter((m) => m.id !== userId))
  updateRooms(client, channelId, (rooms) =>
    rooms.map((room) => ({ ...room, voice: room.voice.filter((id) => id !== userId) })),
  )
}

/** A user's profile or presence changed: every members list they appear in follows. */
export function patchUser(client: QueryClient, userId: string, patch: Partial<User> & { online?: boolean }) {
  for (const [key] of client.getQueriesData<Member[]>({ queryKey: ['members'] })) {
    client.setQueryData<Member[]>(key, (members) =>
      // A new nickname does not change the real name a Work channel shows.
      members?.map((m) =>
        m.id === userId ? { ...m, ...patch, ...(m.work ? { nickname: m.nickname } : {}) } : m,
      ),
    )
  }
  client.setQueryData<User | null>(keys.me, (me) => (me && me.id === userId ? { ...me, ...patch } : me))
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

/* ------------------------------------------------------------------ mutations */

export function useSendMessage(roomId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (message: { body: string; fileId?: string; replyToId?: string }) =>
      api.sendMessage(roomId, message),
    onSuccess: (message) => addMessage(client, message),
  })
}

export function useEditMessage(roomId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: string }) => api.editMessage(id, body),
    onSuccess: (message) => patchMessage(client, roomId, message.id, message),
  })
}

/** Puts my emoji on a message or takes it off. The chip changes at once and is put right by the answer. */
export function useReact(roomId: string, meId: string | undefined) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ message, emoji, on }: { message: Message; emoji: string; on: boolean }) =>
      api.react(message.id, emoji, on),
    onMutate: ({ message, emoji, on }) => {
      if (meId) patchMessage(client, roomId, message.id, withReaction(message, emoji, meId, on))
    },
    onSuccess: (message) => patchMessage(client, roomId, message.id, message),
    onError: (_, { message }) => patchMessage(client, roomId, message.id, message),
  })
}

/** The message with one person's emoji added or removed. */
export function withReaction(message: Message, emoji: string, userId: string, on: boolean): Message {
  const others = message.reactions.map((reaction) =>
    reaction.emoji === emoji
      ? { ...reaction, userIds: reaction.userIds.filter((id) => id !== userId) }
      : reaction,
  )
  const reactions = on
    ? others.some((reaction) => reaction.emoji === emoji)
      ? others.map((reaction) =>
          reaction.emoji === emoji ? { ...reaction, userIds: [...reaction.userIds, userId] } : reaction,
        )
      : [...others, { emoji, userIds: [userId] }]
    : others
  return { ...message, reactions: reactions.filter((reaction) => reaction.userIds.length > 0) }
}

export function useChannelMutations() {
  const client = useQueryClient()
  const create = useMutation({
    mutationFn: api.createChannel,
    onSuccess: (channel) => upsertChannel(client, channel),
  })
  const accept = useMutation({
    mutationFn: api.acceptInvite,
    onSuccess: (channel) => upsertChannel(client, channel),
  })
  const update = useMutation({
    mutationFn: ({ id, ...patch }: { id: string } & ChannelPatch) => api.updateChannel(id, patch),
    onSuccess: (channel) => upsertChannel(client, channel),
  })
  const remove = useMutation({
    mutationFn: api.deleteChannel,
    onSuccess: (_, id) => dropChannel(client, id),
  })
  const leave = useMutation({
    mutationFn: ({ channelId, userId }: { channelId: string; userId: string }) =>
      api.removeMember(channelId, userId),
    onSuccess: (_, { channelId }) => dropChannel(client, channelId),
  })
  const reorder = useMutation({
    mutationFn: api.reorderChannels,
    // The dock moves at once; the server's answer (or a refetch, on failure) settles it.
    onMutate: (channelIds) => orderChannels(client, channelIds),
    onSuccess: (channels) => client.setQueryData(keys.channels, channels),
    onError: () => void client.invalidateQueries({ queryKey: keys.channels }),
  })
  return { create, accept, update, remove, leave, reorder }
}

export function useMemberMutations(channelId: string) {
  const client = useQueryClient()
  const setRole = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: Role }) => api.setRole(channelId, userId, role),
    onSuccess: (member) => {
      upsertMember(client, channelId, member)
      // Handing ownership over makes me an admin: the members list and my role both change.
      if (member.role === 'owner') {
        void client.invalidateQueries({ queryKey: keys.members(channelId) })
        void client.invalidateQueries({ queryKey: keys.channels })
      }
    },
  })
  const kick = useMutation({
    mutationFn: (userId: string) => api.removeMember(channelId, userId),
    onSuccess: (_, userId) => dropMember(client, channelId, userId),
  })
  const mute = useMutation({
    mutationFn: ({ userId, muted }: { userId: string; muted: boolean }) =>
      api.muteMember(channelId, userId, muted),
    onSuccess: (member) => upsertMember(client, channelId, member),
  })
  const timeOut = useMutation({
    mutationFn: ({ userId, minutes }: { userId: string; minutes: TimeOutMinutes | null }) =>
      api.timeOutMember(channelId, userId, minutes),
    onSuccess: (member) => upsertMember(client, channelId, member),
  })
  const stopShare = useMutation({ mutationFn: (userId: string) => api.stopShare(channelId, userId) })
  const move = useMutation({
    mutationFn: ({ userId, roomId }: { userId: string; roomId: string }) =>
      api.moveMember(channelId, userId, roomId),
  })
  const ban = useMutation({
    mutationFn: (userId: string) => api.banMember(channelId, userId),
    onSuccess: (_, userId) => {
      dropMember(client, channelId, userId)
      void client.invalidateQueries({ queryKey: keys.bans(channelId) })
    },
  })
  return { setRole, kick, mute, timeOut, stopShare, move, ban }
}

/** The people banned from a channel, for its admins. */
export function useBans(channelId: string, enabled = true) {
  return useQuery({ queryKey: keys.bans(channelId), queryFn: () => api.bans(channelId), enabled })
}

export function useUnban(channelId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (userId: string) => api.unban(channelId, userId),
    onSuccess: (_, userId) =>
      client.setQueryData<ChannelBan[]>(keys.bans(channelId), (bans) =>
        bans?.filter((ban) => ban.user.id !== userId),
      ),
  })
}

/**
 * Deletes my own message, or (managers and up) removes someone else's: that one stays in place as
 * "Message removed" (the server's `message.updated` brings the same).
 */
export function useDeleteMessage(roomId: string, meId: string | undefined) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (message: Message) => api.deleteMessage(message.id),
    onSuccess: (_, message) =>
      patchMessage(
        client,
        roomId,
        message.id,
        message.authorId === meId
          ? null
          : {
              ...message,
              body: '',
              file: null,
              mentions: [],
              reactions: [],
              removedAt: new Date().toISOString(),
            },
      ),
  })
}

/** What managers and up removed lately, for site admins. */
export function useRemovedMessages() {
  return useQuery({ queryKey: keys.adminRemoved, queryFn: api.removedMessages })
}

/** Every account, for the Admin page (site admins only). */
export function useAdminUsers() {
  return useQuery({ queryKey: keys.adminUsers, queryFn: api.adminUsers })
}

export function useAdminMutations() {
  const client = useQueryClient()
  const put = (user: AdminUser) =>
    client.setQueryData<AdminUser[]>(keys.adminUsers, (users) =>
      users?.map((each) => (each.id === user.id ? user : each)),
    )
  const setSiteAdmin = useMutation({
    mutationFn: ({ userId, siteAdmin }: { userId: string; siteAdmin: boolean }) =>
      api.setSiteAdmin(userId, siteAdmin),
    onSuccess: (user) => {
      put(user)
      // Stepping down myself: the Admin page is no longer mine.
      if (client.getQueryData<Me | null>(keys.me)?.id === user.id) setMySiteAdmin(client, user.siteAdmin)
    },
  })
  const signInLink = useMutation({ mutationFn: api.signInLink })
  const remove = useMutation({
    mutationFn: api.removeAccount,
    onSuccess: (_, userId) =>
      client.setQueryData<AdminUser[]>(keys.adminUsers, (users) =>
        users?.filter((each) => each.id !== userId),
      ),
  })
  const patchUser = (user: AdminUser) =>
    client.setQueryData<AdminUser[]>(keys.adminUsers, (users) =>
      users?.map((each) => (each.id === user.id ? user : each)),
    )
  const dropUser = (userId: string) => {
    client.setQueryData<AdminUser[]>(keys.adminUsers, (users) => users?.filter((each) => each.id !== userId))
    client.setQueryData<ReportedPerson[]>(keys.adminReports, (people) =>
      people?.filter((each) => each.user.id !== userId),
    )
  }
  const hold = useMutation({
    mutationFn: ({ userId, onHold }: { userId: string; onHold: boolean }) => api.setOnHold(userId, onHold),
    onSuccess: (user) => {
      patchUser(user)
      void client.invalidateQueries({ queryKey: keys.adminReports })
    },
  })
  const dismiss = useMutation({
    mutationFn: api.dismissReports,
    onSuccess: (_, userId) => {
      client.setQueryData<ReportedPerson[]>(keys.adminReports, (people) =>
        people?.filter((each) => each.user.id !== userId),
      )
      void client.invalidateQueries({ queryKey: keys.adminUsers })
    },
  })
  const ban = useMutation({ mutationFn: api.banAccount, onSuccess: (_, userId) => dropUser(userId) })
  const removePhoto = useMutation({
    mutationFn: api.removeUserAvatar,
    onSuccess: (user) => {
      patchUser(user)
      client.setQueryData<ReportedPerson[]>(keys.adminReports, (people) =>
        people?.map((each) =>
          each.user.id === user.id ? { ...each, user: { ...each.user, avatarUrl: null } } : each,
        ),
      )
    },
  })
  return { setSiteAdmin, signInLink, remove, hold, dismiss, ban, removePhoto }
}

/** Open reports, for site admins. Kept fresh by the `reports.updated` event. */
export function useAdminReports(enabled = true) {
  return useQuery({ queryKey: keys.adminReports, queryFn: api.adminReports, enabled })
}

export function useReport() {
  const report = useMutation({
    mutationFn: (
      input: { reason: ReportReason } & ({ messageId: string } | { channelId: string; userId: string }),
    ) =>
      'messageId' in input
        ? api.reportMessage(input.messageId, input.reason)
        : api.reportMember(input.channelId, input.userId, input.reason),
  })
  return report
}

/** My account went on hold or came off it. */
export function setMyOnHold(client: QueryClient, onHold: boolean) {
  client.setQueryData<Me | null>(keys.me, (me) =>
    me?.account ? { ...me, account: { ...me.account, onHold } } : me,
  )
}

/** The Admin page's reports changed somewhere: read them again when shown. */
export function reportsChanged(client: QueryClient) {
  void client.invalidateQueries({ queryKey: keys.adminReports })
}

/** A site admin made me one, or took it away. */
export function setMySiteAdmin(client: QueryClient, siteAdmin: boolean) {
  client.setQueryData<Me | null>(keys.me, (me) =>
    me?.account ? { ...me, account: { ...me.account, siteAdmin } } : me,
  )
}

export function useRoomMutations(channelId: string) {
  const client = useQueryClient()
  const create = useMutation({
    mutationFn: (room: { name: string; voiceEnabled: boolean }) => api.createRoom(channelId, room),
    onSuccess: (room) => upsertRoom(client, room),
  })
  const update = useMutation({
    mutationFn: ({
      id,
      ...patch
    }: {
      id: string
      name?: string
      chatEnabled?: boolean
      voiceEnabled?: boolean
    }) => api.updateRoom(id, patch),
    onSuccess: (room) => upsertRoom(client, room),
  })
  const remove = useMutation({
    mutationFn: api.deleteRoom,
    onSuccess: (_, id) => dropRoom(client, channelId, id),
  })
  return { create, update, remove }
}

export function useUpdateMe() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: api.updateMe,
    onSuccess: (user) => patchUser(client, user.id, user),
  })
}

/** Owner and admin can manage rooms, invites and the channel's name. */
export const canManage = (role: Role | undefined) => role === 'owner' || role === 'admin'

/** A room with a call. Rooms from an API older than chat-only rooms have no flag, and all have voice. */
export const hasVoice = (room: Room) => room.voiceEnabled !== false
