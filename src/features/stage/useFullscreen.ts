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

  return { ref: setElement, active, toggle, supported: document.fullscreenEnabled === true }
}
