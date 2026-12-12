import { useEffect, useId } from 'react'
import { useLocation, useNavigate, useNavigationType } from 'react-router'
import { voice } from '@/features/voice/session'

/**
 * What a voice room's row in the sidebar carries: a click on it joins the call as well as
 * opening the room. Opening a room any other way (entering a channel, a link, the switcher, a
 * reload, Back) only opens it.
 */
export const JOIN_ON_ARRIVAL = { joinVoice: true } as const

/** Long enough for the stage and its button to settle, short enough to read as the click's. */
const PRESS_AFTER_MS = 150

/**
 * Presses the room's Join voice for the click that opened it, so the join is the button's own:
 * the same page turn, labels and errors as a press. Returns the id to give that button.
 * Nothing happens when I am already in (or joining) this room's call; a call in another room is
 * left for this one, as Join voice does.
 */
export function useJoinOnArrival(roomId: string) {
  const buttonId = useId()
  const location = useLocation()
  const navigationType = useNavigationType()
  const navigate = useNavigate()
  const asked =
    navigationType !== 'POP' && (location.state as { joinVoice?: boolean } | null)?.joinVoice === true

  // biome-ignore lint/correctness/useExhaustiveDependencies: once per arrival; spending the request below must not cancel it.
  useEffect(() => {
    if (!asked) return
    const id = setTimeout(() => {
      const { roomId: current, status } = voice.getSnapshot()
      const button = document.getElementById(buttonId)
      if (!(current === roomId && status !== 'idle') && button?.dataset.state === 'idle') button.click()
      // Spent: the history entry opens the room without joining again.
      navigate(`${location.pathname}${location.search}${location.hash}`, { replace: true, state: null })
    }, PRESS_AFTER_MS)
    return () => clearTimeout(id)
  }, [location.key])

  return buttonId
}
