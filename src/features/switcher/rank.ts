/** A room the switcher can go to. */
export type Destination = {
  roomId: string
  channelId: string
  roomName: string
  channelName: string
  voice: boolean
  unread: boolean
}

/**
 * The rooms that match, best first, at most `limit`. With no query: unread rooms, then the rest in
 * the dock's order. With one: a room name that starts with it, then a word in the name that does,
 * then any part of the name, then the channel's name. Unread rooms win ties.
 */
export function rankDestinations(all: Destination[], query: string, limit = 8): Destination[] {
  const q = query.trim().toLowerCase()
  const scored = all
    .map((destination, order) => ({ destination, order, rank: rankOf(destination, q) }))
    .filter((entry) => entry.rank >= 0)
  scored.sort(
    (a, b) =>
      a.rank - b.rank || Number(b.destination.unread) - Number(a.destination.unread) || a.order - b.order,
  )
  return scored.slice(0, limit).map((entry) => entry.destination)
}

function rankOf(destination: Destination, q: string): number {
  if (!q) return 0
  const room = destination.roomName.toLowerCase()
  if (room.startsWith(q)) return 0
  if (room.split(/[\s_-]+/).some((word) => word.startsWith(q))) return 1
  if (room.includes(q)) return 2
  if (destination.channelName.toLowerCase().includes(q)) return 3
  return -1
}

/** The next item after (or before) `current` in `ids`, round the ends; the first when there is none. */
export function step(ids: string[], current: string | undefined, by: 1 | -1): string | undefined {
  if (!ids.length) return undefined
  const index = current ? ids.indexOf(current) : -1
  if (index < 0) return ids[0]
  return ids[(index + by + ids.length) % ids.length]
}
