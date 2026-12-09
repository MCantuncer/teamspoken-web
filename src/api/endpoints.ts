import { request, unwrap } from './client'
import type { CreatedInvite, InviteCheck, Message, MessagePage, Room, User, VoiceToken } from './types'

/** The API may list voice members as ids or as `{ userId }` objects; the app uses ids. */
function voiceIds(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((entry: unknown) => {
    if (typeof entry === 'string') return [entry]
    if (entry && typeof entry === 'object') {
      const record = entry as Record<string, unknown>
      const id = record.userId ?? record.id
      if (typeof id === 'string') return [id]
    }
    return []
  })
}

export function normalizeRoom(raw: unknown): Room {
  const room = raw as Room & { voice?: unknown }
  return { ...room, voice: voiceIds(room.voice) }
}

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])

export const api = {
  checkInvite: async (code: string) =>
    (await request('GET', `/invites/${encodeURIComponent(code)}`)) as InviteCheck,

  join: async (code: string, nickname: string) =>
    unwrap(await request('POST', '/auth/join', { code, nickname }), 'user') as User,

  logout: () => request('POST', '/auth/logout', {}),

  me: async () => {
    const body = await request('GET', '/me')
    const groupName = (body as { groupName?: unknown } | null)?.groupName
    return {
      user: unwrap(body, 'user') as User,
      groupName: typeof groupName === 'string' ? groupName : undefined,
    }
  },

  updateMe: async (patch: { nickname?: string; color?: string }) =>
    unwrap(await request('PATCH', '/me', patch), 'user') as User,

  users: async () => asArray(unwrap(await request('GET', '/users'), 'users')) as User[],

  createInvite: async (options: { maxUses?: number; expiresInHours?: number } = {}) =>
    (await request('POST', '/invites', options)) as CreatedInvite,

  rooms: async () => asArray(unwrap(await request('GET', '/rooms'), 'rooms')).map(normalizeRoom),

  createRoom: async (name: string) =>
    normalizeRoom(unwrap(await request('POST', '/rooms', { name }), 'room')),

  renameRoom: async (id: string, name: string) =>
    normalizeRoom(unwrap(await request('PATCH', `/rooms/${id}`, { name }), 'room')),

  deleteRoom: (id: string) => request('DELETE', `/rooms/${id}`, {}),

  messages: async (roomId: string, before?: string, limit = 50): Promise<MessagePage> => {
    const query = new URLSearchParams({ limit: String(limit) })
    if (before) query.set('before', before)
    const body = await request('GET', `/rooms/${roomId}/messages?${query}`)
    const messages = asArray(unwrap(body, 'messages')) as Message[]
    const hasMore = (body as { hasMore?: unknown } | null)?.hasMore
    return { messages, hasMore: typeof hasMore === 'boolean' ? hasMore : messages.length === limit }
  },

  sendMessage: async (roomId: string, body: string) =>
    unwrap(await request('POST', `/rooms/${roomId}/messages`, { body }), 'message') as Message,

  voiceToken: async (roomId: string) =>
    (await request('POST', `/rooms/${roomId}/voice-token`, {})) as VoiceToken,
}
