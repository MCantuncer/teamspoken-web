import { useCallback, useEffect, useState } from 'react'

/**
 * Full screen for one element: `ref` goes on it, `toggle` enters and leaves. Escape leaves too
 * (the browser's own), and so does the element going away. `supported` is false where the
 * browser has no element full screen (an iPhone), so the control can stay out.
 */
export function useFullscreen<T extends HTMLElement>() {
  const [element, setElement] = useState<T | null>(null)
  const [active, setActive] = useState(false)

  useEffect(() => {
    const onChange = () => setActive(element !== null && document.fullscreenElement === element)
    onChange()
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [element])

  const toggle = useCallback(() => {
    if (!element) return
    // A refusal (no gesture, a policy) leaves things as they are: nothing to tell.
    if (document.fullscreenElement === element) void document.exitFullscreen().catch(() => {})
    else void element.requestFullscreen().catch(() => {})
  }, [element])

  return { ref: setElement, element, active, toggle, supported: document.fullscreenEnabled === true }
}

/** How long the pointer rests before the picture is left alone again. */
const STILL_MS = 2500
const WAKES = ['pointermove', 'pointerdown', 'keydown', 'focusin'] as const

/**
 * Whether the stream's bar shows over the picture in full screen (`StreamBar`). It comes up when
 * full screen starts, and whenever the pointer moves, the screen is touched or a key is pressed;
 * after a moment of stillness it leaves and the pointer with it, as in any player. It stays while
 * it is in use: the pointer over it, a control focused from the keyboard, its menu open or its
 * volume slider out.
 */
export function useStreamBar(element: HTMLElement | null, active: boolean) {
  const [awake, setAwake] = useState(false)
  useEffect(() => {
    if (!element || !active) return
    let timer: ReturnType<typeof setTimeout>
    const inUse = () =>
      element.querySelector(
        '[data-stream-bar]:hover, [data-stream-bar] :focus-visible, [data-stream-bar] [data-popup-open], [data-stream-bar] [data-stream-volume][data-open]',
      ) !== null
    const rest = () => {
      if (inUse()) timer = setTimeout(rest, STILL_MS)
      else setAwake(false)
    }
    const wake = () => {
      setAwake(true)
      clearTimeout(timer)
      timer = setTimeout(rest, STILL_MS)
    }
    wake()
    for (const type of WAKES) element.addEventListener(type, wake, { passive: true })
    return () => {
      clearTimeout(timer)
      for (const type of WAKES) element.removeEventListener(type, wake)
      setAwake(false)
    }
  }, [element, active])
  return awake
}
