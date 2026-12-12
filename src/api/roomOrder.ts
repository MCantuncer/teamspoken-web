/** The fields of a room that decide where it sits in the room list. */
type Ordered = { position: number; voiceEnabled?: boolean | null }

/**
 * Rooms with a call come first and chat-only rooms after them; each group keeps the channel's own
 * order. Used everywhere a channel's rooms are listed, so the sidebar, the phone sheet and the
 * quick switcher agree.
 */
export const byRoomOrder = (a: Ordered, b: Ordered) =>
  Number(a.voiceEnabled === false) - Number(b.voiceEnabled === false) || a.position - b.position
