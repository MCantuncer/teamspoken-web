import { type QueryClient, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import {
  addMessage,
  dropChannel,
  dropMember,
  dropRoom,
  keys,
  orderChannels,
  patchMessage,
  patchUser,
  setMyRole,
  setVoice,
  upsertChannel,
  upsertMember,
  upsertRoom,
} from '@/api/queries'
import type { User, WsEvent } from '@/api/types'
import { connectSocket, type SocketStatus } from './socket'
import { noteTyping, stopTyping } from './typing'
import { noteMessage } from './unread'

export type RealtimeHandlers = {
  /** I left, was kicked from, or lost a channel (it was deleted). */
  onChannelGone: (channelId: string, reason: 'kicked' | 'left' | 'deleted') => void
}

function myId(client: QueryClient) {
  return client.getQueryData<User | null>(keys.me)?.id
}

export function applyEvent(client: QueryClient, event: WsEvent, handlers: RealtimeHandlers) {
  switch (event.type) {
    case 'channel.created':
    case 'channel.updated':
      upsertChannel(client, event.data)
      break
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
      upsertMember(client, channelId, member)
      if (member.id === myId(client)) {
        setMyRole(client, channelId, member.role)
        // I joined from another tab: the dock needs the channel itself.
        if (!client.getQueryData<{ id: string }[]>(keys.channels)?.some((c) => c.id === channelId)) {
          void client.invalidateQueries({ queryKey: keys.channels })
        }
      }
      break
    }
    case 'member.left': {
      const { channelId, userId, kicked } = event.data
      if (userId === myId(client)) {
        handlers.onChannelGone(channelId, kicked ? 'kicked' : 'left')
        dropChannel(client, channelId)
      } else {
        dropMember(client, channelId, userId)
      }
      break
    }
    case 'room.created':
    case 'room.updated':
      upsertRoom(client, event.data)
      break
    case 'room.deleted':
      dropRoom(client, event.data.channelId, event.data.id)
      break
    case 'message.created':
      addMessage(client, event.data)
      stopTyping(event.data.roomId, event.data.authorId)
      if (event.data.authorId !== myId(client)) noteMessage(event.data.roomId)
      break
    case 'typing.started':
      if (event.data.userId !== myId(client)) noteTyping(event.data.roomId, event.data.userId)
      break
    case 'message.updated':
      patchMessage(client, event.data.roomId, event.data.id, event.data)
      break
    case 'message.deleted':
      patchMessage(client, event.data.roomId, event.data.id, null)
      break
    case 'voice.joined':
    case 'voice.left': {
      const { channelId, roomId, userId } = event.data
      setVoice(client, channelId, roomId, userId, event.type === 'voice.joined')
      break
    }
    case 'user.updated':
      patchUser(client, event.data.id, event.data)
      break
    case 'presence.online':
    case 'presence.offline':
      patchUser(client, event.data.userId, { online: event.type === 'presence.online' })
      break
  }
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
        applyEvent(client, event, { onChannelGone: (...args) => latest.current.onChannelGone(...args) }),
      onStatus: setStatus,
      onReconnect: () => {
        // Events were missed while the socket was down: refetch what they would have changed.
        void client.invalidateQueries({ queryKey: keys.channels })
        void client.invalidateQueries({ queryKey: ['rooms'] })
        void client.invalidateQueries({ queryKey: ['members'] })
        void client.invalidateQueries({ queryKey: ['messages'] })
      },
    })
  }, [client, enabled])
  return status
}
