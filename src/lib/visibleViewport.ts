import { useEffect } from 'react'
import { HANDHELD } from './media'

/** A keyboard takes at least this much of the screen; Safari's bars alone take less. */
const KEYBOARD_MIN = 150

/**
 * Handhelds: keeps the app on the part of the page the person can see. Safari on iOS draws a
 * `position: fixed` box on its layout viewport, which is not always what is visible: with the
 * keyboard up the visible part is shorter and scrolled, and iOS 26 can leave it some 24 px off
 * after the keyboard goes (WebKit bug 297779). The app's root then reads `--ts-vv-top` and
 * `--ts-vv-height`, the visible part (with `data-pinned`), and `data-keyboard` while a keyboard covers the screen.
 * Pinch zoom is left alone: the person chose to see less.
 */
export function useVisibleViewport(root: HTMLElement | null) {
  useEffect(() => {
    const view = root?.ownerDocument.defaultView
    const visible = view?.visualViewport
    if (!root || !view || !visible || !view.matchMedia(HANDHELD).matches) return
    let frame = 0
    // The tallest the visible part has been at this width: a keyboard is what takes from it. (Safari
    // shortens only what is visible; Chrome on Android shortens the whole page as well.)
    let tallest = { width: 0, height: 0 }
    const clear = () => {
      root.style.removeProperty('--ts-vv-top')
      root.style.removeProperty('--ts-vv-height')
      delete root.dataset.pinned
      delete root.dataset.keyboard
    }
    const update = () => {
      frame = 0
      if (Math.abs(visible.scale - 1) > 0.01) return clear()
      const typing = root.ownerDocument.activeElement?.matches('input, textarea, [contenteditable]')
      // Nothing to type into: the page has no reason to be scrolled (iOS sometimes leaves it so).
      if (!typing && (view.scrollY || view.scrollX)) view.scrollTo(0, 0)
      root.style.setProperty('--ts-vv-top', `${Math.max(0, visible.offsetTop)}px`)
      root.style.setProperty('--ts-vv-height', `${visible.height}px`)
      root.dataset.pinned = ''
      if (tallest.width !== visible.width || visible.height > tallest.height)
        tallest = { width: visible.width, height: Math.max(visible.height, view.innerHeight) }
      if (typing && tallest.height - visible.height > KEYBOARD_MIN) root.dataset.keyboard = ''
      else delete root.dataset.keyboard
    }
    const schedule = () => {
      if (!frame) frame = view.requestAnimationFrame(update)
    }
    update()
    visible.addEventListener('resize', schedule)
    visible.addEventListener('scroll', schedule)
    root.ownerDocument.addEventListener('focusin', schedule)
    // The keyboard goes after the field lets go of focus; check again once it has.
    const late = () => {
      schedule()
      view.setTimeout(schedule, 350)
    }
    root.ownerDocument.addEventListener('focusout', late)
    return () => {
      view.cancelAnimationFrame(frame)
      visible.removeEventListener('resize', schedule)
      visible.removeEventListener('scroll', schedule)
      root.ownerDocument.removeEventListener('focusin', schedule)
      root.ownerDocument.removeEventListener('focusout', late)
      clear()
    }
  }, [root])
}
