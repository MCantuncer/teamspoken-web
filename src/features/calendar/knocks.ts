import { useSyncExternalStore } from 'react'
import type { MeetingKnock } from './api'

/**
 * Knocks on meeting rooms' doors, kept for this tab: those waiting for my answer (I own the
 * meeting, or I am an admin in its call), and where my own knocks stand.
 */
type MyKnock = 'waiting' | 'notNow'
type State = { waiting: MeetingKnock[]; mine: Record<string, MyKnock> }

let state: State = { waiting: [], mine: {} }
const listeners = new Set<() => void>()
const set = (next: State) => {
  state = next
  for (const listener of listeners) listener()
}
const same = (a: MeetingKnock, b: { meetingId: string; userId: string }) =>
  a.meetingId === b.meetingId && a.userId === b.userId

export const knocks = {
  /** Someone asks me to let them in: newest last, one card per person and meeting. */
  heard(knock: MeetingKnock) {
    set({ ...state, waiting: [...state.waiting.filter((each) => !same(each, knock)), knock] })
  },
  /** Answered, here or by someone else who heard it: the card goes. */
  closed(knock: { meetingId: string; userId: string }) {
    set({ ...state, waiting: state.waiting.filter((each) => !same(each, knock)) })
  },
  /** My own knock on a meeting: waiting for an answer, or turned away for now. */
  mine(meetingId: string, status: MyKnock | null) {
    const mine = { ...state.mine }
    if (status) mine[meetingId] = status
    else delete mine[meetingId]
    set({ ...state, mine })
  },
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
}

export function useKnocks() {
  return useSyncExternalStore(knocks.subscribe, () => state)
}
