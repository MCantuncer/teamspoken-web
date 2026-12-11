import { request, upload } from './client'
import type {
  CreatedInvite,
  Features,
  FileInfo,
  Invite,
  InviteCheck,
  Member,
  Message,
  MessagePage,
  MyChannel,
  Role,
  Room,
  User,
  VoiceToken,
} from './types'

const code = (value: string) => encodeURIComponent(value)

/** Every route of the API v1 the app uses, typed. */
export const api = {
  // Auth and invites
  checkInvite: (invite: string) => request<InviteCheck>('GET', `/invites/${code(invite)}`),
  join: (invite: string, nickname: string) =>
    request<{ user: User; channel: MyChannel }>('POST', '/auth/join', { code: invite, nickname }),
  acceptInvite: async (invite: string) =>
    (await request<{ channel: MyChannel }>('POST', `/invites/${code(invite)}/accept`)).channel,
  /** Spends a one-time sign-in link (teamspoken-api's `pnpm sign-in-link`). */
  signIn: async (token: string) => (await request<{ user: User }>('POST', '/auth/sign-in', { token })).user,
  logout: () => request<{ ok: true }>('POST', '/auth/logout'),

  // Me
  me: async () => (await request<{ user: User }>('GET', '/me')).user,
  updateMe: async (patch: { nickname?: string; color?: string }) =>
    (await request<{ user: User }>('PATCH', '/me', patch)).user,
  reorderChannels: async (channelIds: string[]) =>
    (await request<{ channels: MyChannel[] }>('PUT', '/me/channels/order', { channelIds })).channels,

  // Channels
  channels: async () => (await request<{ channels: MyChannel[] }>('GET', '/channels')).channels,
  createChannel: async (name: string) =>
    (await request<{ channel: MyChannel }>('POST', '/channels', { name })).channel,
  updateChannel: async (id: string, patch: { name?: string; initials?: string | null }) =>
    (await request<{ channel: MyChannel }>('PATCH', `/channels/${id}`, patch)).channel,
  deleteChannel: (id: string) => request<{ ok: true }>('DELETE', `/channels/${id}`),

  // Members
  members: async (channelId: string) =>
    (await request<{ members: Member[] }>('GET', `/channels/${channelId}/members`)).members,
  setRole: async (channelId: string, userId: string, role: Role) =>
    (await request<{ member: Member }>('PATCH', `/channels/${channelId}/members/${userId}`, { role })).member,
  /** Yourself: leave the channel. Someone else: kick them. */
  removeMember: (channelId: string, userId: string) =>
    request<{ ok: true }>('DELETE', `/channels/${channelId}/members/${userId}`),

  // Invites
  createInvite: (channelId: string, options: { maxUses?: number; expiresInHours?: number } = {}) =>
    request<CreatedInvite>('POST', `/channels/${channelId}/invites`, options),
  invites: async (channelId: string) =>
    (await request<{ invites: Invite[] }>('GET', `/channels/${channelId}/invites`)).invites,

  // Rooms
  rooms: async (channelId: string) =>
    (await request<{ rooms: Room[] }>('GET', `/channels/${channelId}/rooms`)).rooms,
  createRoom: async (channelId: string, room: { name: string; voiceEnabled: boolean }) =>
    (await request<{ room: Room }>('POST', `/channels/${channelId}/rooms`, room)).room,
  updateRoom: async (
    id: string,
    patch: { name?: string; chatEnabled?: boolean; voiceEnabled?: boolean; position?: number },
  ) => (await request<{ room: Room }>('PATCH', `/rooms/${id}`, patch)).room,
  deleteRoom: (id: string) => request<{ ok: true }>('DELETE', `/rooms/${id}`),

  // Messages
  messages: (roomId: string, before: string | undefined, limit: number) => {
    const query = new URLSearchParams({ limit: String(limit) })
    if (before) query.set('before', before)
    return request<MessagePage>('GET', `/rooms/${roomId}/messages?${query}`)
  },
  sendMessage: async (roomId: string, message: { body: string; fileId?: string }) =>
    (await request<{ message: Message }>('POST', `/rooms/${roomId}/messages`, message)).message,

  // Images and voice messages
  features: () => request<Features>('GET', '/features'),
  /** Uploads one file to a room; it shows up for the others once a message carries it. */
  uploadFile: async (
    roomId: string,
    blob: Blob,
    type: string,
    size: { width?: number; height?: number; durationMs?: number },
    signal?: AbortSignal,
  ) => {
    const query = new URLSearchParams()
    for (const [key, value] of Object.entries(size)) if (value) query.set(key, String(Math.round(value)))
    const suffix = query.size ? `?${query}` : ''
    return (await upload<{ file: FileInfo }>(`/rooms/${roomId}/files${suffix}`, blob, type, signal)).file
  },
  /** "Is typing" for the others in the channel. */
  typing: (roomId: string) => request<null>('POST', `/rooms/${roomId}/typing`),

  // Voice
  voiceToken: (roomId: string) => request<VoiceToken>('POST', `/rooms/${roomId}/voice-token`),
} satisfies Record<string, (...args: never[]) => Promise<unknown>>
