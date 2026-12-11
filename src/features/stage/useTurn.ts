import { useEffect, useMemo, useState } from 'react'

/**
 * A turn of the stage behind the action button's ring. Joining changes the whole stage (the
 * room's people give way to the call), and the ring is what uncovers the change: the page leans
 * in towards the button while the call connects, then the ring opens from it and the call is
 * behind it. So from the press (`begin`) until the ring leaves (`land`, which the button calls
 * inside its page turn, or at once where no ring can play), the stage stays as it was, whatever
 * the call has reached by then.
 */
export function useTurn() {
  const [turning, setTurning] = useState(false)
  // The button always lands or fails. Should a turn ever be cut off between the two (the tab
  // put away mid-ring), the stage must not stay behind: it lets go by itself.
  useEffect(() => {
    if (!turning) return
    const id = setTimeout(() => setTurning(false), TURN_LIMIT_MS)
    return () => clearTimeout(id)
  }, [turning])
  return useMemo(() => ({ turning, begin: () => setTurning(true), land: () => setTurning(false) }), [turning])
}

export type Turn = ReturnType<typeof useTurn>

/** Longer than any join that still succeeds (the voice server gives up sooner). */
const TURN_LIMIT_MS = 20_000

/** The ring's colours, the one accent from deep to pale: the back of its wake to its front. */
export const RING = ['#0B5C4D', '#19B895', '#4FE3C1', '#D9FFF5'] as const
