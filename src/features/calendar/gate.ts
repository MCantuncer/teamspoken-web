import type { Room, RoomMeeting } from '@/api/types'

/** A meeting's call opens this long before its start (the API's rule too). */
export const OPENS_BEFORE_MS = 5 * 60_000

/**
 * Where I stand with a room's meeting: `none` for a room that is no meeting's, `locked` when I am
 * not its owner or invited, `soon` before its call opens, `open` once it has.
 */
export type MeetingGate =
  | { kind: 'none' }
  | { kind: 'locked'; meeting: RoomMeeting }
  | { kind: 'soon'; meeting: RoomMeeting; opensAt: Date }
  | { kind: 'open'; meeting: RoomMeeting }

export function meetingGate(room: Room, meId: string | undefined, now: Date): MeetingGate {
  const meeting = room.meeting
  if (!meeting) return { kind: 'none' }
  if (!meId || !meeting.guests.includes(meId)) return { kind: 'locked', meeting }
  const opensAt = new Date(new Date(meeting.startsAt).getTime() - OPENS_BEFORE_MS)
  return opensAt > now ? { kind: 'soon', meeting, opensAt } : { kind: 'open', meeting }
}

/**
 * What a meeting room's row says on its right: "in 12 min" before the start, "Live" once it has
 * started. Both are short enough for the narrowest sidebar.
 */
export function meetingTag(meeting: RoomMeeting, now: Date) {
  const start = new Date(meeting.startsAt).getTime()
  const minutes = Math.round((start - now.getTime()) / 60_000)
  if (minutes > 0) return { live: false, soon: minutes <= 5, text: `in ${minutes} min` }
  // The sidebar is narrow: the title keeps the room; how long it has run shows on the stage.
  return { live: true, soon: false, text: 'Live' }
}
