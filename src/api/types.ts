/** Shapes of the TeamSpoken API v1 (see teamspoken-api/docs/ARCHITECTURE.md). */

export type Role = 'owner' | 'member'

export type User = {
  id: string
  nickname: string
  /** Avatar colour, a CSS colour such as `#7c5cff`. */
  color: string
  role: Role
  createdAt: string
  /** Present on `GET /api/users` when the API reports presence. */
  online?: boolean
}

export type Room = {
  id: string
  name: string
  position: number
  createdAt: string
  /** User ids of the people in this room's voice call right now. */
  voice: string[]
}

export type Message = {
  /** ULID: sortable, newer ids are greater. */
  id: string
  roomId: string
  authorId: string
  body: string
  createdAt: string
  editedAt: string | null
}

/** One page of `GET /api/rooms/:id/messages`, newest first. */
export type MessagePage = { messages: Message[]; hasMore: boolean }

export type InviteCheck = { valid: boolean; groupName?: string }
export type CreatedInvite = { code: string; url: string }
export type VoiceToken = { token: string; url: string }

export type WsEvent =
  | { type: 'message.created'; data: Message }
  | { type: 'message.updated'; data: Message }
  | { type: 'message.deleted'; data: { id: string; roomId: string } }
  | { type: 'room.created'; data: Room }
  | { type: 'room.updated'; data: Room }
  | { type: 'room.deleted'; data: { id: string } }
  | { type: 'voice.joined'; data: { roomId: string; userId: string } }
  | { type: 'voice.left'; data: { roomId: string; userId: string } }
  | { type: 'user.updated'; data: User }
  | { type: 'presence.online'; data: { userId: string } }
  | { type: 'presence.offline'; data: { userId: string } }
