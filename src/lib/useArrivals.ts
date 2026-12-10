import { useRef } from 'react'

/**
 * Which of `ids` arrived after the first render: those get the arrival motion, while what was
 * there when the view opened simply is. `isNewer` narrows it (older chat pages are not arrivals).
 */
export function useArrivals(
  ids: readonly string[],
  isNewer: (id: string, seen: ReadonlySet<string>) => boolean = () => true,
) {
  const seen = useRef<Set<string> | null>(null)
  const arrived = useRef(new Set<string>())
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
