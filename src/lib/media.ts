import { useSyncExternalStore } from 'react'

function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
  )
}

/** Phones get their own layout (Direction A's phone frame). */
export const useIsPhone = () => useMediaQuery('(max-width: 640px)')

export const useReducedMotion = () => useMediaQuery('(prefers-reduced-motion: reduce)')
