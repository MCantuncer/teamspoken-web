import { useEffect, useState } from 'react'
import { type Emoji, parseEmoji } from './search'

let loaded: Emoji[] | null = null
let loading: Promise<Emoji[]> | null = null

/**
 * The emoji list (about 21 KB gzipped) comes in its own file, fetched the first time the composer
 * gets focus, so it is never part of the first load and is there by the time a ":" is typed.
 */
export function loadEmoji(): Promise<Emoji[]> {
  loading ??= import('./data').then((data) => {
    loaded = parseEmoji(data.default, data.common)
    return loaded
  })
  return loading
}

/** The list once it is here; `want` starts the fetch. */
export function useEmojiList(want: boolean): Emoji[] | null {
  const [list, setList] = useState(loaded)
  useEffect(() => {
    if (!want || list) return
    let live = true
    loadEmoji().then(
      (next) => live && setList(next),
      () => {
        // A failed fetch (offline) is tried again at the next focus.
        loading = null
      },
    )
    return () => {
      live = false
    }
  }, [want, list])
  return list
}
