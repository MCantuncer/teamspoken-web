import { useSyncExternalStore } from 'react'

/** The chat's column beside a stage: how wide it is and whether it is hidden. Kept on this device. */
export type ChatColumn = { width: number; hidden: boolean }

const KEY = 'teamspoken.chatColumn'
export const CHAT_WIDTH = { default: 320, min: 280, max: 560 }
/** The stage never gets narrower than this when the chat is widened. */
const STAGE_MIN = 480
/** Dock, rooms, gaps and the page's own padding: what the window holds besides stage and chat. */
const FIXED = 64 + 240 + 3 * 12 + 12
/** What the window keeps for everything but the chat (the CSS twin of clampChatWidth). */
export const CHAT_RESERVE = FIXED + STAGE_MIN

const listeners = new Set<() => void>()
let column = read()

function read(): ChatColumn {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<ChatColumn> | null
    const width = typeof parsed?.width === 'number' ? parsed.width : CHAT_WIDTH.default
    return { width: clampChatWidth(width), hidden: parsed?.hidden === true }
  } catch {
    return { width: CHAT_WIDTH.default, hidden: false }
  }
}

/** Between the chat's own bounds, and never so wide that the stage is squeezed under its minimum. */
export function clampChatWidth(
  width: number,
  windowWidth = typeof window === 'undefined' ? 1440 : window.innerWidth,
) {
  const roomLeft = Math.max(CHAT_WIDTH.min, windowWidth - FIXED - STAGE_MIN)
  return Math.round(Math.min(Math.max(width, CHAT_WIDTH.min), CHAT_WIDTH.max, roomLeft))
}

export function setChatColumn(patch: Partial<ChatColumn>) {
  column = { ...column, ...patch }
  try {
    localStorage.setItem(KEY, JSON.stringify(column))
  } catch {}
  for (const listener of listeners) listener()
}

export function useChatColumn(): ChatColumn {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => column,
  )
}
