import { useSyncExternalStore } from 'react'
import { WHOLE, type Zoom } from './zoom'

/**
 * How close I look at the screen on the stage. Kept outside React, so that only the picture and
 * the button follow a drag and not the whole stage. There is one stage, so there is one of these;
 * `ZoomView` starts it again for each screen.
 */
let current: Zoom = WHOLE
/** The last change was the button's: the picture glides there instead of following a hand. */
let gliding = false
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const getZoom = () => current

export function setZoom(next: Zoom, glide = false) {
  if (next === current) return
  current = next
  gliding = glide
  for (const listener of listeners) listener()
}

export const useZoom = () => ({ zoom: useSyncExternalStore(subscribe, getZoom), gliding })

export const useZoomed = () => useSyncExternalStore(subscribe, () => current.scale > 1)
