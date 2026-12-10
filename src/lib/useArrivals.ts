import { useRef } from 'react'

/**
 * Which of `ids` arrived after the view opened: those get the arrival motion, while what was
 * there when it opened simply is. `isNewer` narrows it (older chat pages are not arrivals).
 * `ready` is false while the list is still loading, so its first page is not an arrival either.
 */
export function useArrivals(
  ids: readonly string[],
  isNewer: (id: string, seen: ReadonlySet<string>) => boolean = () => true,
  ready = true,
) {
  const seen = useRef<Set<string> | null>(null)
  const arrived = useRef(new Set<string>())
  if (!ready) return arrived.current
  if (seen.current === null) {
    seen.current = new Set(ids)
  } else {
    for (const id of ids) {
      if (seen.current.has(id)) continue
      if (isNewer(id, seen.current)) arrived.current.add(id)
      seen.current.add(id)
    }
  }
  return arrived.current
}
