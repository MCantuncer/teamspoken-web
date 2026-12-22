import { type QueryClient, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { wholeMessage } from '@/api/endpoints'
import {
  addMessage,
  dropChannel,
  dropMember,
  dropRoom,
  keys,
  orderChannels,
  patchMessage,
  patchUser,
  reportsChanged,
  setMyOnHold,
  setMyRole,
  setMySiteAdmin,
  setVoice,
  upsertChannel,
  upsertMember,
  upsertRoom,
} from '@/api/queries'
import type { Member, Message, MyChannel, Room, User, WsEvent } from '@/api/types'
import { toast } from '@/components/liquid-glass/glass-toast'
import { messageArrived, voiceChanged } from '@/features/alerts/alerts'
import { applyMeetingEvent } from '@/features/calendar/api'
import { knocks } from '@/features/calendar/knocks'
import { inboxArrived } from '@/features/inbox/alerts'
import { applyInboxEvent } from '@/features/inbox/api'
import { applyActivityEvent } from '@/features/tasks/activity'
import { applyTaskEvent } from '@/features/tasks/api'
import { connectSocket, type SocketStatus } from './socket'
import { noteTyping, stopTyping } from './typing'
import { noteMessage } from './unread'

export type RealtimeHandlers = {
  /** I left, was kicked from, or lost a channel (it was deleted). */
  onChannelGone: (channelId: string, reason: 'kicked' | 'banned' | 'left' | 'deleted') => void
  /** A manager muted me, timed me out, or let me go (`before` is unknown on a first read). */
  onModerated?: (channelId: string, before: Member | undefined, after: Member) => void
  /** A manager moved me to another room's call (`by` is their user id). */
  onMoved?: (channelId: string, roomId: string, by: string) => void
  /** A manager stopped my screen share. */
  onShareStopped?: (channelId: string, by: string) => void
  /** A notification was pressed: show its room. */
  onOpenRoom?: (channelId: string, roomId: string) => void
  /** An Inbox alert was pressed: go where it points. */
  onOpen?: (path: string) => void
}

function myId(client: QueryClient) {
  return client.getQueryData<User | null>(keys.me)?.id
}

export function applyEvent(client: QueryClient, event: WsEvent, handlers: RealtimeHandlers) {
  switch (event.type) {
    case 'channel.created':
    case 'channel.updated': {
      const before = client.getQueryData<MyChannel[]>(keys.channels)?.find((c) => c.id === event.data.id)
      upsertChannel(client, event.data)
      // Work and Friends channels show people under different names.
      if (before && before.kind !== event.data.kind)
        void client.invalidateQueries({ queryKey: keys.members(event.data.id) })
      // Calendar may have been switched on or off there.
      void client.invalidateQueries({ queryKey: ['my-meetings'] })
      break
    }
    case 'channel.deleted':
      // The handler still reads the channel's name from the cache.
      handlers.onChannelGone(event.data.id, 'deleted')
      dropChannel(client, event.data.id)
      break
    case 'dock.updated':
      orderChannels(client, event.data.channelIds)
      break
    case 'member.joined':
    case 'member.updated': {
      const { channelId, member } = event.data
      const before = client
        .getQueryData<Member[]>(keys.members(channelId))
        ?.find((each) => each.id === member.id)
      upsertMember(client, channelId, member)
      if (member.id === myId(client)) {
        if (
          event.type === 'member.updated' &&
          (before?.voiceMuted !== member.voiceMuted || before?.timedOutUntil !== member.timedOutUntil)
        ) {
          handlers.onModerated?.(channelId, before, member)
        }
        setMyRole(client, channelId, member.role)
        // I joined from another tab: the dock needs the channel itself.
        if (!client.getQueryData<{ id: string }[]>(keys.channels)?.some((c) => c.id === channelId)) {
          void client.invalidateQueries({ queryKey: keys.channels })
        }
      }
      break
    }
    case 'member.left': {
      const { channelId, userId, kicked, banned } = event.data
      if (userId === myId(client)) {
        handlers.onChannelGone(channelId, banned ? 'banned' : kicked ? 'kicked' : 'left')
        dropChannel(client, channelId)
      } else {
        dropMember(client, channelId, userId)
      }
      break
    }
    case 'meeting.created':
    case 'meeting.updated':
    case 'meeting.deleted':
      applyMeetingEvent(client, event)
      break
    case 'meeting.knocked':
      knocks.heard(event.data)
      break
    case 'meeting.knockAnswered':
      if (event.data.userId === myId(client)) {
        knocks.mine(event.data.meetingId, event.data.letIn ? null : 'notNow')
        if (event.data.letIn) toast.success('You’re in', { description: 'Join voice when you’re ready.' })
      } else knocks.closed(event.data)
      break
    case 'inbox.added':
      applyInboxEvent(client, event)
      inboxArrived(client, event.data, (path) => handlers.onOpen?.(path))
      break
    case 'inbox.read':
      applyInboxEvent(client, event)
      break
    case 'project.created':
    case 'project.updated':
    case 'project.deleted':
    case 'item.created':
    case 'item.updated':
    case 'item.deleted':
    case 'sprint.created':
    case 'sprint.updated':
    case 'sprint.deleted':
    case 'link.created':
    case 'link.deleted':
      applyTaskEvent(client, event)
      break
    case 'item.activity':
      applyActivityEvent(client, event)
      break
    case 'room.created':
    case 'room.updated':
      upsertRoom(client, event.data)
      break
    case 'room.deleted':
      dropRoom(client, event.data.channelId, event.data.id)
      break
    case 'message.created':
      addMessage(client, wholeMessage(event.data))
      stopTyping(event.data.roomId, event.data.authorId)
      if (event.data.authorId !== myId(client)) {
        const message = wholeMessage(event.data)
        announce(client, message, noteMessage(message.roomId), handlers)
      }
      break
    case 'typing.started':
      if (event.data.userId !== myId(client)) noteTyping(event.data.roomId, event.data.userId)
      break
    case 'message.updated':
      patchMessage(client, event.data.roomId, event.data.id, wholeMessage(event.data))
      break
    case 'message.deleted':
      patchMessage(client, event.data.roomId, event.data.id, null)
      break
    case 'voice.joined':
    case 'voice.left': {
      const { channelId, roomId, userId } = event.data
      setVoice(client, channelId, roomId, userId, event.type === 'voice.joined')
      voiceChanged(roomId, userId, myId(client), event.type === 'voice.joined')
      break
    }
    case 'voice.moved':
      handlers.onMoved?.(event.data.channelId, event.data.roomId, event.data.by)
      break
    case 'share.stopped':
      handlers.onShareStopped?.(event.data.channelId, event.data.by)
      break
    case 'account.updated':
      if ('siteAdmin' in event.data) setMySiteAdmin(client, event.data.siteAdmin)
      else setMyOnHold(client, event.data.onHold)
      break
    case 'reports.updated':
      reportsChanged(client)
      break
    case 'user.updated':
      patchUser(client, event.data.id, event.data)
      break
    case 'presence.online':
    case 'presence.offline':
      patchUser(client, event.data.userId, { online: event.type === 'presence.online' })
      break
  }
}

/** Sounds and notifies for a message from someone else (alerts.ts decides which, if any). */
function announce(
  client: QueryClient,
  message: Message,
  seen: { unseen: boolean; firstUnread: boolean },
  handlers: RealtimeHandlers,
) {
  const meId = myId(client)
  if (!meId || !seen.unseen) return
  const room = client
    .getQueriesData<Room[]>({ queryKey: ['rooms'] })
    .flatMap(([, rooms]) => rooms ?? [])
    .find((each) => each.id === message.roomId)
  if (!room) return
  const channel = client.getQueryData<MyChannel[]>(keys.channels)?.find((each) => each.id === room.channelId)
  const members = new Map(
    (client.getQueryData<Member[]>(keys.members(room.channelId)) ?? []).map((member) => [member.id, member]),
  )
  messageArrived({
    message,
    meId,
    ...seen,
    author: members.get(message.authorId),
    members,
    place: channel ? `${channel.name} · ${room.name}` : room.name,
    open: () => handlers.onOpenRoom?.(room.channelId, room.id),
  })
}

/** Opens the app's WebSocket while signed in and feeds its events into the query cache. */
export function useRealtime(enabled: boolean, handlers: RealtimeHandlers) {
  const client = useQueryClient()
  const [status, setStatus] = useState<SocketStatus>('connecting')
  // The socket outlives renders; it always calls the latest handlers.
  const latest = useRef(handlers)
  latest.current = handlers
  useEffect(() => {
    if (!enabled) return
    return connectSocket({
      onEvent: (event) =>
        applyEvent(client, event, {
          onChannelGone: (...args) => latest.current.onChannelGone(...args),
          onModerated: (...args) => latest.current.onModerated?.(...args),
          onMoved: (...args) => latest.current.onMoved?.(...args),
          onShareStopped: (...args) => latest.current.onShareStopped?.(...args),
          onOpenRoom: (...args) => latest.current.onOpenRoom?.(...args),
          onOpen: (...args) => latest.current.onOpen?.(...args),
        }),
      onStatus: setStatus,
      onReconnect: () => {
        // Events were missed while the socket was down: refetch what they would have changed.
        void client.invalidateQueries({ queryKey: keys.channels })
        void client.invalidateQueries({ queryKey: ['rooms'] })
        void client.invalidateQueries({ queryKey: ['members'] })
        void client.invalidateQueries({ queryKey: ['messages'] })
        void client.invalidateQueries({ queryKey: ['inbox'] })
        void client.invalidateQueries({ queryKey: ['my-meetings'] })
        void client.invalidateQueries({ queryKey: ['projects'] })
        void client.invalidateQueries({ queryKey: ['items'] })
        void client.invalidateQueries({ queryKey: ['item'] })
        void client.invalidateQueries({ queryKey: ['sprints'] })
      },
    })
  }, [client, enabled])
  return status
}
