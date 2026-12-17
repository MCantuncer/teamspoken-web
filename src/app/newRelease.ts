import { toast } from '@/components/liquid-glass/glass-toast'
import { voice } from '@/features/voice/session'

/**
 * Speik after a release, in a tab opened before it. Every built file carries a content hash in
 * its name, and a release replaces the whole set, so an old tab asks for a part it has not loaded
 * yet (the pen's layer on a shared screen, the landing page, LiveKit) under a name that is gone.
 * The server answers 404 and the browser throws. A fresh load fixes it, so that is what happens,
 * unless it would cut a call: then the tab says so and reloads when the call is over.
 */

/** How each browser words a part of the app that could not be fetched. */
const GONE = [
  'Failed to fetch dynamically imported module', // Chrome, Edge
  'error loading dynamically imported module', // Firefox
  'Importing a module script failed', // Safari
  'Unable to preload CSS', // Vite, a part's stylesheet
]

export function isNewRelease(error: unknown): boolean {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  return GONE.some((words) => message.includes(words))
}

const RELOADED_KEY = 'teamspoken.releaseReload'
/** A second miss this soon after a reload is not an old tab: show the error instead of looping. */
const RELOAD_GUARD_MS = 30_000

let reloading = false

/** Reloads the tab, once in a while at most. False when it just did, so the caller shows the error. */
export function reloadForNewRelease(): boolean {
  if (reloading) return true
  try {
    const last = Number(sessionStorage.getItem(RELOADED_KEY) ?? 0)
    if (Date.now() - last < RELOAD_GUARD_MS) return false
    sessionStorage.setItem(RELOADED_KEY, String(Date.now()))
  } catch {
    // No storage (a locked-down browser): reload anyway; the guard is only against a loop.
  }
  reloading = true
  window.location.reload()
  return true
}

const inCall = () => voice.getSnapshot().status !== 'idle'

let waiting = false

/** In a call: tell me once, and reload as soon as the call ends. */
function reloadAfterCall() {
  if (waiting) return
  waiting = true
  toast('Speik was updated', {
    id: 'new-release',
    description: 'Part of this page is from the old version. It reloads when you leave the call.',
    duration: 12000,
    action: { label: 'Reload now', onAction: () => window.location.reload() },
  })
  const stop = voice.subscribe(() => {
    if (inCall()) return
    stop()
    reloadForNewRelease()
  })
}

/**
 * A part of the app that is gone after a release. Reloads now, or after the call. True when the
 * tab is handling it; false when it already reloaded a moment ago and the error should show.
 */
export function handleNewRelease(): boolean {
  if (inCall()) {
    reloadAfterCall()
    return true
  }
  return reloadForNewRelease()
}

/** Vite reports every failed import of a built part here, before React sees it. */
export function watchForNewRelease() {
  window.addEventListener('vite:preloadError', () => {
    // Not prevented: the import still fails, so the screen that asked for it can fall back.
    handleNewRelease()
  })
}
