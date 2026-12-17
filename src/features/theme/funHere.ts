import { useSyncExternalStore } from 'react'

/**
 * Whether the channel on screen allows play: a special day's theme and big emoji-only messages.
 * A Work channel usually turns it off. Kept outside React's tree, because the theme is applied
 * above the router. True when no channel is open.
 */
let funHere = true
const listeners = new Set<() => void>()

export function setFunHere(next: boolean) {
  if (next === funHere) return
  funHere = next
  for (const listener of listeners) listener()
}

export const getFunHere = () => funHere

export function useFunHere() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    getFunHere,
    getFunHere,
  )
}
