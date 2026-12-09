import { type RefObject, useLayoutEffect } from 'react'

/**
 * A chat opens at its newest message. Where the box is too short for the whole history, the
 * oldest items are left out whole, rather than cut through a line of text at the top edge.
 * `box` is the element that clips; `list` holds the items, oldest first.
 */
export function useFitFromEnd(box: RefObject<HTMLElement | null>, list: RefObject<HTMLElement | null> = box) {
  useLayoutEffect(() => {
    const clip = box.current
    const items = list.current
    if (!clip || !items) return
    // A box that scrolls measures its own overflow; one that pins to the end overflows upward,
    // where scrollHeight cannot see it, so compare the list with the box's inner height.
    const style = getComputedStyle(clip)
    const inner =
      clip.clientHeight - Number.parseFloat(style.paddingTop) - Number.parseFloat(style.paddingBottom)
    const fits = () => (clip === items ? clip.scrollHeight <= clip.clientHeight : items.offsetHeight <= inner)
    const children = Array.from(items.children) as HTMLElement[]
    for (const child of children) {
      if (fits()) break
      child.hidden = true
    }
    // The history still sits on the composer.
    const first = children.find((child) => !child.hidden)
    if (first) first.style.marginTop = 'auto'
  }, [box, list])
}
