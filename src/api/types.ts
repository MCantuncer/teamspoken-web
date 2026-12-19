import type { MeetingEvent } from '@/features/calendar/api'
import type { InboxEvent } from '@/features/inbox/api'
import type { ActivityEvent } from '@/features/tasks/activity'
import type { TaskEvent } from '@/features/tasks/api'

/**
 * Shapes of the TeamSpoken API v1, as documented in teamspoken-api/docs/ARCHITECTURE.md
 * ("Payload details"). Times are ISO 8601 strings, colours `#rrggbb`.
 */

/** Channel roles, highest first: each moderates only the roles below it. */
export type Role = 'owner' | 'admin' | 'manager' | 'member'

export type User = {
  id: string
  nickname: string
  color: string
  /** Their photo; null shows their Aurora tile. Changes with every upload. Hidden while on hold. */
  avatarUrl: string | null
  /** Picks their Aurora tile's light: 0 is the one drawn from their id, others a "Shuffle". */
  avatarSeed: number
  createdAt: string
}

/** My login. Accounts made before emails have no email nor password until they add them. */
export type Account = {
  email: string | null
  emailVerified: boolean
  hasPassword: boolean
  /** Runs the whole site: the Admin page. */
  siteAdmin: boolean
  /** On hold while a site admin reviews reports: I can read and listen, not write or speak. */
  onHold: boolean
}

/** The signed-in user; `account` is unknown (left out) right after a login, until `/me` is read again. */
/**
 * How a person appears in Work channels: their real name, and their role and time zone when
 * they gave them. Friends channels never see it.
 */
export type WorkProfile = {
  firstName: string
  lastName: string
  role: string | null
  /** An IANA zone such as `Europe/Istanbul`. */
  timeZone: string | null
  /** Confirmed: the sign-in email, or another one whose code was typed back. */
  email: string | null
}

/** What the person fills in; the email is set on its own, through a code. */
export type WorkProfileInput = Omit<WorkProfile, 'email'>

/** `workProfile`: null until I fill it in (on my first Work join). */
export type Me = User & {
  account?: Account
  workProfile?: WorkProfile | null
  /** A work email whose code is still waiting to be typed back. */
  workEmailPending?: string | null
}

export type Channel = {
  id: string
  name: string
  /** 1 to 3 letters or digits, always set (derived from the name unless `customInitials`). */
  initials: string
  customInitials: boolean
  color: string
  /** The channel's own icon; null shows its colour tile. Changes with every upload. */
  iconUrl: string | null
  /** Who may make invite links: admins and the owner, or every member. */
  invitePolicy: InvitePolicy
  /** Seconds a member waits between messages in a room; 0 is off. Managers and up never wait. */
  slowModeSeconds: number
  /** The channel shows Calendar. Off until an admin turns it on; a server one release behind sends none. */
  calendarEnabled?: boolean
  /** The channel shows Tasks. Off until an admin turns it on; a server one release behind sends none. */
  tasksEnabled?: boolean
  /** What the channel is for; a server one release behind sends none (Friends). */
  kind?: ChannelKind
  /** Special-day themes and big emoji-only messages; a server one release behind sends none (on). */
  funEnabled?: boolean
  createdAt: string
}

export type ChannelKind = 'work' | 'friends'

export type InvitePolicy = 'admins' | 'everyone'

/** A channel I am in, with my role there. */
export type MyChannel = Channel & { role: Role }

/**
 * `voiceMuted`: a manager closed their mic in the channel's calls. `timedOutUntil`: they may only
 * read and listen until then; null when no time-out is running.
 */
export type Member = User & {
  role: Role
  joinedAt: string
  online: boolean
  voiceMuted: boolean
  timedOutUntil: string | null
  /** In a Work channel only, once they filled it in. */
  work?: WorkProfile
}

/** An account as the Admin page lists it. */
export type AdminUser = User & {
  email: string | null
  emailVerified: boolean
  siteAdmin: boolean
  onHold: boolean
  channels: number
  online: boolean
}

export type ReportReason =
  | 'harassment'
  | 'hate'
  | 'threat'
  | 'sexual'
  | 'child_safety'
  | 'underage'
  | 'spam'
  | 'other'

/** One open report, as site admins see it. `messageBody` is the reported message as it was. */
export type Report = {
  id: string
  reporter: { id: string; nickname: string }
  channel: { id: string; name: string } | null
  messageId: string | null
  messageBody: string | null
  reason: ReportReason
  createdAt: string
}

/** Someone with open reports, and those reports, newest first. */
export type ReportedPerson = {
  /** `avatarUrl` is shown to site admins even while the account is on hold. */
  user: User & { email: string | null; heldAt: string | null }
  reports: Report[]
}

export type Room = {
  id: string
  channelId: string
  name: string
  position: number
  chatEnabled: boolean
  /** False: a chat-only room, with no call. */
  voiceEnabled: boolean
  createdAt: string
  /** User ids of the people in this room's voice call right now. */
  voice: string[]
  /** Set on a meeting's one-time room: the meeting behind it. */
  meeting?: RoomMeeting | null
}

/** The meeting behind a one-time room, as everyone in the channel sees it. */
export type RoomMeeting = {
  id: string
  title: string
  ownerId: string
  startsAt: string
  endsAt: string
  /** The owner first, then the invited people: who may enter. */
  guests: string[]
  /** What the invited answered (missing: not yet; older servers send none). */
  answers?: Record<string, 'going' | 'maybe' | 'declined'>
}

export type Message = {
  /** ULID: sortable, newer ids are greater. */
  id: string
  roomId: string
  authorId: string
  body: string
  createdAt: string
  editedAt: string | null
  /** An image or a voice message sent with it; the body may then be empty. */
  file: FileInfo | null
  /** The message this one answers; null when it is not a reply or that message was deleted. */
  replyTo: ReplyPreview | null
  /** Ids of the channel members the body names as `<@id>`. */
  mentions: string[]
  /** In the order each emoji was first used. */
  reactions: Reaction[]
  /**
   * When a manager or above removed it; null while it stands. A removed message keeps its place
   * and author, with no text, file, mentions or reactions.
   */
  removedAt: string | null
}

/** The message a reply answers: the start of its text, and what it carried besides text. */
export type ReplyPreview = {
  id: string
  authorId: string
  body: string
  fileKind: FileInfo['kind'] | null
  /** A moderator removed it: no text. */
  removed: boolean
}

/** Someone kept out of a channel: no invite lets them back in until an admin lifts the ban. */
export type ChannelBan = {
  user: Pick<User, 'id' | 'nickname' | 'avatarUrl' | 'avatarSeed'>
  bannedBy: { id: string; nickname: string } | null
  bannedAt: string
}

/** A message managers and up removed, as Speik's admins see it (kept 30 days). */
export type RemovedMessage = {
  messageId: string
  channel: { id: string; name: string } | null
  roomName: string
  author: Pick<User, 'id' | 'nickname' | 'avatarUrl' | 'avatarSeed'>
  removedBy: { id: string; nickname: string } | null
  body: string
  fileKind: FileInfo['kind'] | null
  sentAt: string
  removedAt: string
}

/** One emoji on a message and who put it there, in the order they did. */
export type Reaction = { emoji: string; userIds: string[] }

/** An image or a voice message, served at `/api/files/:id` to the room's members. */
export type FileInfo = {
  id: string
  kind: 'image' | 'audio'
  mime: string
  size: number
  /** Images: their size in pixels, when the sender's browser read it. */
  width: number | null
  height: number | null
  /** Voice messages: their length, when known. */
  durationMs: number | null
}

/** What this server has switched on. */
export type Features = { files: boolean; maxBytes: { image: number; audio: number } }

/** One page of `GET /api/rooms/:id/messages`, newest first. */
export type MessagePage = { messages: Message[]; hasMore: boolean }

export type InviteCheck =
  | {
      valid: true
      channel: Pick<Channel, 'name' | 'initials' | 'color' | 'iconUrl'> & { id?: string; kind?: ChannelKind }
    }
  | { valid: false; channel: null }

export type Invite = {
  code: string
  channelId: string
  createdBy: string | null
  maxUses: number
  uses: number
  expiresAt: string
  createdAt: string
  url: string
}

export type CreatedInvite = { code: string; url: string }
export type VoiceToken = { token: string; url: string }

type VoiceEvent = { channelId: string; roomId: string; userId: string }

/** Every server → client WebSocket event (`{ type, data }`). */
export type WsEvent =
  | { type: 'channel.created'; data: MyChannel }
  | { type: 'channel.updated'; data: Channel }
  | { type: 'channel.deleted'; data: { id: string } }
  | { type: 'dock.updated'; data: { channelIds: string[] } }
  | { type: 'member.joined'; data: { channelId: string; member: Member } }
  | { type: 'member.updated'; data: { channelId: string; member: Member } }
  | { type: 'member.left'; data: { channelId: string; userId: string; kicked: boolean; banned?: boolean } }
  /** Calendar: a meeting in one of my channels was made, changed or cancelled. */
  | MeetingEvent
  | InboxEvent
  | TaskEvent
  | ActivityEvent
  | { type: 'room.created'; data: Room }
  | { type: 'room.updated'; data: Room }
  | { type: 'room.deleted'; data: { id: string; channelId: string } }
  | { type: 'message.created'; data: Message }
  | { type: 'message.updated'; data: Message }
  | { type: 'message.deleted'; data: { id: string; roomId: string } }
  | { type: 'typing.started'; data: { roomId: string; userId: string } }
  | { type: 'voice.joined'; data: VoiceEvent }
  | { type: 'voice.left'; data: VoiceEvent }
  /** To me only: a manager moved me to another room's call. */
  | { type: 'voice.moved'; data: { channelId: string; roomId: string; by: string } }
  /** To me only: a manager stopped my screen share. */
  | { type: 'share.stopped'; data: { channelId: string; roomId: string; by: string } }
  | { type: 'user.updated'; data: User }
  /** To me only: I became a site admin or stopped being one, or my account went on hold or came off it. */
  | { type: 'account.updated'; data: { siteAdmin: boolean } | { onHold: boolean } }
  /** To site admins: the number of people with open reports changed. */
  | { type: 'reports.updated'; data: { open: number } }
  | { type: 'presence.online'; data: { userId: string } }
  | { type: 'presence.offline'; data: { userId: string } }
