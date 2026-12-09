import { type QueryClient, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { addMessage, keys, patchMessage, setRooms } from '@/api/queries'
import type { User, WsEvent } from '@/api/types'
import { connectSocket, type SocketStatus } from './socket'

function setPresence(client: QueryClient, userId: string, online: boolean) {
  client.setQueryData<Set<string>>(keys.presence, (current) => {
    const next = new Set(current)
    if (online) next.add(userId)
    else next.delete(userId)
    return next
  })
  client.setQueryData<User[]>(keys.users, (users) =>
    users?.map((u) => (u.id === userId ? { ...u, online } : u)),
  )
}

function setVoice(client: QueryClient, roomId: string, userId: string, joined: boolean) {
  setRooms(client, (rooms) =>
    rooms.map((room) => {
      // One voice call at a time: joining one room leaves any other.
      const without = room.voice.filter((id) => id !== userId)
      return { ...room, voice: joined && room.id === roomId ? [...without, userId] : without }
    }),
  )
}

export function applyEvent(client: QueryClient, event: WsEvent) {
  switch (event.type) {
    case 'message.created':
      addMessage(client, event.data)
      break
    case 'message.updated':
      patchMessage(client, event.data.roomId, event.data.id, event.data)
      break
    case 'message.deleted':
      patchMessage(client, event.data.roomId, event.data.id, null)
      break
    case 'room.created':
    case 'room.updated': {
      const room = { ...event.data, voice: event.data.voice ?? [] }
      setRooms(client, (rooms) => {
        const existing = rooms.find((r) => r.id === room.id)
        const next = existing ? { ...room, voice: existing.voice } : room
        return [...rooms.filter((r) => r.id !== room.id), next]
      })
      break
    }
    case 'room.deleted':
      setRooms(client, (rooms) => rooms.filter((r) => r.id !== event.data.id))
      client.removeQueries({ queryKey: keys.messages(event.data.id) })
      break
    case 'voice.joined':
      setVoice(client, event.data.roomId, event.data.userId, true)
      break
    case 'voice.left':
      setVoice(client, event.data.roomId, event.data.userId, false)
      break
    case 'user.updated': {
      const user = event.data
      client.setQueryData<User[]>(keys.users, (users) => {
        if (!users) return users
        const found = users.some((u) => u.id === user.id)
        return found ? users.map((u) => (u.id === user.id ? { ...u, ...user } : u)) : [...users, user]
      })
      client.setQueryData(keys.me, (me: { user: User; groupName: string } | null | undefined) =>
        me && me.user.id === user.id ? { ...me, user: { ...me.user, ...user } } : me,
      )
      break
    }
    case 'presence.online':
      setPresence(client, event.data.userId, true)
      // A newcomer may not be in the cached list yet.
      if (!client.getQueryData<User[]>(keys.users)?.some((u) => u.id === event.data.userId)) {
        void client.invalidateQueries({ queryKey: keys.users })
      }
      break
    case 'presence.offline':
      setPresence(client, event.data.userId, false)
      break
  }
}

/** Opens the app's WebSocket while signed in and feeds its events into the query cache. */
export function useRealtime(enabled: boolean) {
  const client = useQueryClient()
  const [status, setStatus] = useState<SocketStatus>('connecting')
  useEffect(() => {
    if (!enabled) return
    return connectSocket({
      onEvent: (event) => applyEvent(client, event),
      onStatus: setStatus,
      onReconnect: () => {
        // Events were missed while the socket was down: refetch what they would have changed.
        void client.invalidateQueries({ queryKey: keys.rooms })
        void client.invalidateQueries({ queryKey: keys.users })
        void client.invalidateQueries({ queryKey: ['messages'] })
      },
    })
  }, [client, enabled])
  return status
}
