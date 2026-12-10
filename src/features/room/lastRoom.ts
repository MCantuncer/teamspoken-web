/** Where I was: the last open room of each channel, and the last channel, on this device. */

const KEY = 'teamspoken.lastRooms'

type Stored = { channelId?: string; rooms: Record<string, string> }

function read(): Stored {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    if (!parsed || typeof parsed !== 'object') return { rooms: {} }
    const { channelId, rooms } = parsed as Partial<Stored>
    return {
      channelId: typeof channelId === 'string' ? channelId : undefined,
      rooms: rooms && typeof rooms === 'object' ? rooms : {},
    }
  } catch {
    return { rooms: {} }
  }
}

export function rememberRoom(channelId: string, roomId: string) {
  const stored = read()
  localStorage.setItem(KEY, JSON.stringify({ channelId, rooms: { ...stored.rooms, [channelId]: roomId } }))
}

export const lastChannelId = () => read().channelId
export const lastRoomId = (channelId: string) => read().rooms[channelId]
