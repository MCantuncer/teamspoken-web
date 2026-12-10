import { useCallback, useEffect, useState } from 'react'
import type { VoiceScreen } from '@/features/voice/session'

/**
 * A stream arriving on a stage that had none. That changes the whole stage (the room's people
 * give way to the picture), so it is a page turn like joining: the action button's ring uncovers
 * it. Until the ring has left, the stream is `waiting` and the stage stays as it was.
 *
 * Who turns the page is the action button's business (CallControls): Share screen for my own
 * stream, and for someone else's the same button, which takes their name and goes by itself.
 * `letIn` is what either calls inside the turn.
 *
 * Nothing waits on a stage that is not `settled` (before the call, and while Join voice turns
 * the page itself), nor on one that already shows a stream: a second stream joins the first.
 */
export function useArrival(screens: VoiceScreen[], settled: boolean) {
  const any = screens.length > 0
  const [open, setOpen] = useState(any)
  // Unsettled, or with no stream, there is nothing to hold: the stage follows what is live.
  const follows = !settled || !any
  if (follows && open !== any) setOpen(any)
  const waiting = !follows && !open ? (screens[0] ?? null) : null

  // Whoever turns the page lets the stream in. Should no one (a turn cut short, a button busy
  // with something else), the stage must not stay behind: it lets go by itself.
  // Counted from when the stream began to wait: the session rebuilds its list on every change in
  // the call, so the stream is known here by whose it is.
  const held = waiting?.identity
  useEffect(() => {
    if (held === undefined) return
    const id = setTimeout(() => setOpen(true), WAIT_LIMIT_MS)
    return () => clearTimeout(id)
  }, [held])

  const letIn = useCallback(() => setOpen(true), [])
  return {
    /** The stream the stage is holding back for its turn. */
    waiting,
    /** A stream that starts now would be the stage's first: the one that turns the page. */
    first: settled && !any,
    letIn,
  }
}

export type Arrival = ReturnType<typeof useArrival>

/** Longer than the turn itself: the button's lean, then its ring. */
const WAIT_LIMIT_MS = 6000
