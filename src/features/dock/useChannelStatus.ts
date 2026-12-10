import { useMemo } from 'react'
import { useChannels, useRoomChannelIndex } from '@/api/queries'
import { useUnreadRooms } from '@/realtime/unread'

/** Channels with an unread room, and the unread rooms themselves. */
export function useUnreadChannels() {
  const { data: channels } = useChannels()
  const index = useRoomChannelIndex(channels)
  const rooms = useUnreadRooms()
  const unreadChannels = useMemo(() => {
    const set = new Set<string>()
    for (const roomId of rooms) {
      const channelId = index.get(roomId)
      if (channelId) set.add(channelId)
    }
    return set
  }, [rooms, index])
  return { unreadChannels, unreadRooms: rooms }
}
