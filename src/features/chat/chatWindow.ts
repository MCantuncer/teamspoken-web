import { useSyncExternalStore } from 'react'
import { toast } from '@/components/liquid-glass/glass-toast'
import { setWindowRoom } from '@/realtime/unread'

/**
 * A room's chat in a window of its own, for whoever is sharing a screen or working in another
 * app: the chat stays in sight while the app's tab is behind. Where the browser has Document
 * Picture-in-Picture (Chrome, Edge, Opera, Firefox) the window stays above every other window;
 * elsewhere (Safari) it is a plain small window. Either way the window is an empty page of this
 * one's: the app draws the chat into it (`ChatWindowHost`), so it shares the app's session, its
 * live connection and its data, and it closes with the app.
 */
export interface ChatWindow {
  view: Window
  channelId: string
  roomId: string
}

const SIZE = { width: 360, height: 640 }
/** How long the window waits for the app's style sheets before it shows the chat anyway. */
const STYLES_MS = 1500

let current: ChatWindow | null = null
let opening = false
const listeners = new Set<() => void>()

function set(next: ChatWindow | null) {
  current = next
  setWindowRoom(next?.roomId ?? null)
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The chat window that is open now, if one is. */
export function useChatWindow() {
  return useSyncExternalStore(subscribe, () => current)
}

/**
 * Whether this browser can give the chat a window worth having: one that stays on top, or, with
 * a mouse, a plain one. A phone or a tablet would only open another tab.
 */
export function canOpenChatWindow() {
  return !!window.documentPictureInPicture || window.matchMedia('(hover: hover) and (pointer: fine)').matches
}

/**
 * Opens the chat window on a room. There is one chat window: asked again, it turns to the new
 * room. Call it straight from a click, because browsers only open windows for one.
 */
export async function openChatWindow(channelId: string, roomId: string) {
  if (current && !current.view.closed) {
    current.view.focus()
    if (current.roomId !== roomId) set({ ...current, channelId, roomId })
    return
  }
  if (opening) return
  opening = true
  try {
    // With nothing to wait for, the plain window opens inside the click itself: some browsers
    // block a window that opens any later.
    const api = window.documentPictureInPicture
    const view = api ? ((await onTop(api)) ?? plain()) : plain()
    if (!view) {
      toast.error('The chat window was blocked', {
        description: 'Allow pop-ups for this site, then try again.',
      })
      return
    }
    view.addEventListener('pagehide', () => {
      if (current?.view === view) set(null)
      // Closed already, or a plain window being reloaded, which would leave an empty page behind.
      view.close()
    })
    await dress(view)
    if (view.closed) return
    set({ view, channelId, roomId })
  } finally {
    opening = false
  }
}

/** Closes the chat window; the chat goes back to its place in the app. */
export function closeChatWindow() {
  const view = current?.view
  if (!view) return
  set(null)
  view.close()
}

async function onTop(api: DocumentPictureInPicture): Promise<Window | null> {
  try {
    return await api.requestWindow(SIZE)
  } catch {
    // Refused (a policy, or the click is too long ago): a plain window still works.
    return null
  }
}

function plain(): Window | null {
  const view = window.open('', 'speik-chat', `popup,width=${SIZE.width},height=${SIZE.height}`)
  if (!view) return null
  // A blank window is in quirks mode. A doctype puts it in standards mode, like the app.
  view.document.open()
  view.document.write('<!doctype html><html><head></head><body></body></html>')
  view.document.close()
  return view
}

/**
 * Makes the empty window a page of the app's: its language and theme, and its style sheets. The
 * sheets are the app's own files, already in the browser's cache; the chat is drawn once they
 * have loaded, so it never shows unstyled. Sheets the app adds later are added there too.
 */
async function dress(view: Window) {
  const page = view.document
  const root = document.documentElement
  page.documentElement.lang = root.lang
  page.documentElement.className = root.className
  // The canvas's colour at once, so the window does not open white.
  page.documentElement.style.background = getComputedStyle(document.body).backgroundColor
  page.title = document.title
  const scheme = document.head.querySelector('meta[name="color-scheme"]')
  if (scheme) page.head.append(page.importNode(scheme))

  const SHEETS = 'link[rel="stylesheet"], style'
  const loading: Promise<void>[] = []
  const add = (sheet: Element) => {
    const copy = page.importNode(sheet, true)
    if (copy.localName === 'link')
      loading.push(
        new Promise((done) => {
          copy.addEventListener('load', () => done(), { once: true })
          copy.addEventListener('error', () => done(), { once: true })
        }),
      )
    page.head.append(copy)
  }
  for (const sheet of document.querySelectorAll(SHEETS)) add(sheet)

  const later = new MutationObserver((changes) => {
    for (const change of changes)
      for (const node of change.addedNodes) if (node instanceof Element && node.matches(SHEETS)) add(node)
  })
  later.observe(document.head, { childList: true })
  view.addEventListener('pagehide', () => later.disconnect())

  await Promise.race([Promise.all(loading), new Promise((done) => setTimeout(done, STYLES_MS))])
}

// The app's page going away (closed, reloaded) takes a plain window with it; one that stays on
// top is closed by the browser.
if (typeof window !== 'undefined') window.addEventListener('pagehide', closeChatWindow)
