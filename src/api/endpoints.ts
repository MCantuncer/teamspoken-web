import { request, upload } from './client'
import type {
  Account,
  AdminUser,
  ChannelBan,
  ChannelKind,
  CreatedInvite,
  Features,
  FileInfo,
  Invite,
  InviteCheck,
  InvitePolicy,
  Me,
  Member,
  Message,
  MessagePage,
  MyChannel,
  RemovedMessage,
  ReportedPerson,
  ReportReason,
  Role,
  Room,
  User,
  VoiceToken,
  WorkProfile,
  WorkProfileInput,
} from './types'

const code = (value: string) => encodeURIComponent(value)

export type TimeOutMinutes = 10 | 60 | 1440

export type ChannelPatch = {
  name?: string
  initials?: string | null
  color?: string
  invitePolicy?: InvitePolicy
  slowModeSeconds?: number
  calendarEnabled?: boolean
  tasksEnabled?: boolean
  kind?: ChannelKind
  funEnabled?: boolean
}

/** Every route of the API v1 the app uses, typed. */
/**
 * A message as the app expects it. A server one release behind sends no reply, mentions or
 * reactions: they read as none, so the chat still draws while the server catches up.
 */
export const wholeMessage = (message: Message): Message => ({
  ...message,
  replyTo: message.replyTo ?? null,
  mentions: message.mentions ?? [],
  reactions: message.reactions ?? [],
})

export const api = {
  // Auth and invites
  checkInvite: (invite: string) => request<InviteCheck>('GET', `/invites/${code(invite)}`),
  /** `workProfile` is required when the invite is for a Work channel. */
  join: (
    invite: string,
    body: { nickname: string; email: string; password: string; workProfile?: WorkProfileInput },
  ) => request<{ user: User; channel: MyChannel }>('POST', '/auth/join', { code: invite, ...body }),
  /** An account with no invite: it starts in no channel. */
  signUp: async (body: { nickname: string; email: string; password: string }) =>
    (await request<{ user: User }>('POST', '/auth/sign-up', body)).user,
  login: async (email: string, password: string) =>
    (await request<{ user: User }>('POST', '/auth/login', { email, password })).user,
  /** Mails a reset link if the email has an account; answers the same either way. */
  forgotPassword: (email: string) => request<{ ok: true }>('POST', '/auth/forgot-password', { email }),
  resetPassword: async (token: string, password: string) =>
    (await request<{ user: User }>('POST', '/auth/reset-password', { token, password })).user,
  verifyEmail: (token: string) => request<{ ok: true }>('POST', '/auth/verify-email', { token }),
  acceptInvite: async (invite: string) =>
    (await request<{ channel: MyChannel }>('POST', `/invites/${code(invite)}/accept`)).channel,
  /** Spends a one-time sign-in link (teamspoken-api's `pnpm sign-in-link`). */
  signIn: async (token: string) => (await request<{ user: User }>('POST', '/auth/sign-in', { token })).user,
  logout: () => request<{ ok: true }>('POST', '/auth/logout'),

  // Me
  me: async (): Promise<Me> => {
    const { user, account, workProfile, workEmailPending } = await request<{
      user: User
      account: Account
      workProfile: WorkProfile | null
      workEmailPending: string | null
    }>('GET', '/me')
    return { ...user, account, workProfile, workEmailPending }
  },
  /** What Work channels show instead of my nickname; every Work channel I am in follows. */
  setWorkProfile: async (profile: WorkProfileInput) =>
    (await request<{ workProfile: WorkProfile }>('PUT', '/me/work-profile', profile)).workProfile,
  /**
   * My work email: the confirmed sign-in email is kept at once; another address gets a code first
   * (`pending`). `sent: false`: a code went there under a minute ago.
   */
  setWorkEmail: (email: string) =>
    request<{ workProfile: WorkProfile; pending: string | null; sent: boolean }>('PUT', '/me/work-email', {
      email,
    }),
  confirmWorkEmail: async (code: string) =>
    (await request<{ workProfile: WorkProfile }>('POST', '/me/work-email/confirm', { code })).workProfile,
  removeWorkEmail: async () =>
    (await request<{ workProfile: WorkProfile }>('DELETE', '/me/work-email')).workProfile,
  /** Adds or changes my email (`currentPassword` once I have a password) and mails a confirmation. */
  setEmail: async (body: { email: string; currentPassword?: string }) =>
    (await request<{ account: Account }>('PUT', '/me/email', body)).account,
  /** Mails the confirmation link again; `sent: false` when one went out under a minute ago. */
  resendVerification: () => request<{ sent: boolean }>('POST', '/me/email/verify'),
  /** Sets the first password, or changes it (then `currentPassword` is needed). Signs out other devices. */
  setPassword: (body: { currentPassword?: string; newPassword: string }) =>
    request<{ ok: true }>('PUT', '/me/password', body),
  updateMe: async (patch: { nickname?: string; color?: string; avatarSeed?: number }) =>
    (await request<{ user: User }>('PATCH', '/me', patch)).user,
  /** My profile photo: a square image (see `squareIcon`). */
  setAvatar: async (image: Blob) =>
    (await upload<{ user: User }>('/me/avatar', image, image.type, undefined, 'PUT')).user,
  removeAvatar: async () => (await request<{ user: User }>('DELETE', '/me/avatar')).user,
  reorderChannels: async (channelIds: string[]) =>
    (await request<{ channels: MyChannel[] }>('PUT', '/me/channels/order', { channelIds })).channels,

  // Channels
  channels: async () => (await request<{ channels: MyChannel[] }>('GET', '/channels')).channels,
  createChannel: async (input: { name: string; kind: ChannelKind }) =>
    (await request<{ channel: MyChannel }>('POST', '/channels', input)).channel,
  updateChannel: async (id: string, patch: ChannelPatch) =>
    (await request<{ channel: MyChannel }>('PATCH', `/channels/${id}`, patch)).channel,
  /** A square image (the app sends a 256 px WebP) as the channel's icon. */
  setChannelIcon: async (id: string, image: Blob) =>
    (await upload<{ channel: MyChannel }>(`/channels/${id}/icon`, image, image.type, undefined, 'PUT'))
      .channel,
  removeChannelIcon: async (id: string) =>
    (await request<{ channel: MyChannel }>('DELETE', `/channels/${id}/icon`)).channel,
  deleteChannel: (id: string) => request<{ ok: true }>('DELETE', `/channels/${id}`),

  // Members
  members: async (channelId: string) =>
    (await request<{ members: Member[] }>('GET', `/channels/${channelId}/members`)).members,
  setRole: async (channelId: string, userId: string, role: Role) =>
    (await request<{ member: Member }>('PATCH', `/channels/${channelId}/members/${userId}`, { role })).member,
  /** Yourself: leave the channel. Someone else: kick them. */
  removeMember: (channelId: string, userId: string) =>
    request<{ ok: true }>('DELETE', `/channels/${channelId}/members/${userId}`),

  // Moderation (managers and up, on people ranked below them)
  muteMember: async (channelId: string, userId: string, muted: boolean) =>
    (await request<{ member: Member }>('POST', `/channels/${channelId}/members/${userId}/mute`, { muted }))
      .member,
  /** 10, 60 or 1440 minutes; null ends a time-out early. */
  timeOutMember: async (channelId: string, userId: string, minutes: TimeOutMinutes | null) =>
    (
      await request<{ member: Member }>('POST', `/channels/${channelId}/members/${userId}/time-out`, {
        minutes,
      })
    ).member,
  stopShare: (channelId: string, userId: string) =>
    request<{ ok: true }>('POST', `/channels/${channelId}/members/${userId}/stop-share`),
  moveMember: (channelId: string, userId: string, roomId: string) =>
    request<{ ok: true }>('POST', `/channels/${channelId}/members/${userId}/move`, { roomId }),
  /** Admins and up: removes them and keeps them out until the ban is lifted. */
  banMember: (channelId: string, userId: string) =>
    request<{ ok: true }>('POST', `/channels/${channelId}/members/${userId}/ban`),
  bans: async (channelId: string) =>
    (await request<{ bans: ChannelBan[] }>('GET', `/channels/${channelId}/bans`)).bans,
  unban: (channelId: string, userId: string) =>
    request<{ ok: true }>('DELETE', `/channels/${channelId}/bans/${userId}`),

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
  messages: async (roomId: string, before: string | undefined, limit: number): Promise<MessagePage> => {
    const query = new URLSearchParams({ limit: String(limit) })
    if (before) query.set('before', before)
    const page = await request<MessagePage>('GET', `/rooms/${roomId}/messages?${query}`)
    return { ...page, messages: page.messages.map(wholeMessage) }
  },
  sendMessage: async (roomId: string, message: { body: string; fileId?: string; replyToId?: string }) =>
    wholeMessage((await request<{ message: Message }>('POST', `/rooms/${roomId}/messages`, message)).message),
  editMessage: async (id: string, body: string) =>
    (await request<{ message: Message }>('PATCH', `/messages/${id}`, { body })).message,
  /** Puts my emoji on a message (`on`), or takes it off. */
  react: async (id: string, emoji: string, on: boolean) =>
    (
      await request<{ message: Message }>(
        on ? 'PUT' : 'DELETE',
        `/messages/${id}/reactions/${encodeURIComponent(emoji)}`,
      )
    ).message,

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

  deleteMessage: (id: string) => request<{ ok: true }>('DELETE', `/messages/${id}`),

  // Reports: only site admins see them.
  reportMessage: (messageId: string, reason: ReportReason) =>
    request<{ ok: true }>('POST', `/messages/${messageId}/report`, { reason }),
  reportMember: (channelId: string, userId: string, reason: ReportReason) =>
    request<{ ok: true }>('POST', `/channels/${channelId}/members/${userId}/report`, { reason }),

  // Site admin
  adminUsers: async () => (await request<{ users: AdminUser[] }>('GET', '/admin/users')).users,
  setSiteAdmin: async (userId: string, siteAdmin: boolean) =>
    (await request<{ user: AdminUser }>('PATCH', `/admin/users/${userId}`, { siteAdmin })).user,
  signInLink: (userId: string) =>
    request<{ url: string; expiresAt: string }>('POST', `/admin/users/${userId}/sign-in-link`),
  removeAccount: (userId: string) => request<{ ok: true }>('DELETE', `/admin/users/${userId}`),
  adminReports: async () => (await request<{ people: ReportedPerson[] }>('GET', '/admin/reports')).people,
  /** What managers and up removed in the last 30 days, with its text. */
  removedMessages: async () =>
    (await request<{ messages: RemovedMessage[] }>('GET', '/admin/removed-messages')).messages,
  setOnHold: async (userId: string, onHold: boolean) =>
    (await request<{ user: AdminUser }>('POST', `/admin/users/${userId}/hold`, { onHold })).user,
  /** Takes a reported photo down; they go back to their Aurora tile. */
  removeUserAvatar: async (userId: string) =>
    (await request<{ user: AdminUser }>('DELETE', `/admin/users/${userId}/avatar`)).user,
  dismissReports: (userId: string) => request<{ ok: true }>('POST', `/admin/users/${userId}/dismiss-reports`),
  /** Removes the account like `removeAccount`, and its email can never sign up again. */
  banAccount: (userId: string) => request<{ ok: true }>('POST', `/admin/users/${userId}/ban`),

  // Voice
  voiceToken: (roomId: string) => request<VoiceToken>('POST', `/rooms/${roomId}/voice-token`),
} satisfies Record<string, (...args: never[]) => Promise<unknown>>
