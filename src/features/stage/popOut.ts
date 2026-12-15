import type { VideoTrack } from 'livekit-client'
import { useSyncExternalStore } from 'react'
import { toast } from '@/components/liquid-glass/glass-toast'
import { voice } from '@/features/voice/session'

/**
 * Someone's shared screen in the browser's own picture-in-picture window: a small window that
 * stays above every other window and app, so the stream stays in sight while you write in another
 * room, read a direct chat or work elsewhere. It plays from a <video> of its own, outside the
 * stage, so it keeps playing wherever you go in the app; it closes when that screen stops, when
 * you leave the call, and from its own close button or Bring back.
 *
 * Adaptive stream asks the sharer for a layer the size of the <video>; this one is out of sight,
 * so it is given the window's size (and follows it as the window is resized).
 */
export type PopOut = { identity: string; name: string }

let current: (PopOut & { video: HTMLVideoElement; track: VideoTrack }) | null = null
let snapshot: PopOut | null = null
let opening = false
const listeners = new Set<() => void>()

function emit() {
  snapshot = current ? { identity: current.identity, name: current.name } : null
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The screen that is popped out now, if one is. */
export function usePopOut() {
  return useSyncExternalStore(subscribe, () => snapshot)
}

/** Whether this browser has a picture-in-picture window for a <video> (Chrome, Edge, Safari). */
export function canPopOut() {
  return typeof document !== 'undefined' && document.pictureInPictureEnabled === true
}

/**
 * Pops a screen out. Call it straight from a click: the browser opens the window only for one.
 * Asked for the screen that is out already, it brings it back instead.
 */
export async function popOut(identity: string, name: string) {
  if (current?.identity === identity) return bringBack()
  if (opening) return
  const screen = voice.getSnapshot().screens.find((s) => s.identity === identity)
  if (!screen) return
  opening = true
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.autoplay = true
  video.setAttribute('aria-hidden', 'true')
  video.dataset.popOut = ''
  // Out of sight, but laid out (a hidden <video> cannot go picture-in-picture), at a first size
  // for the layer it asks for until the window says its own.
  Object.assign(video.style, {
    position: 'fixed',
    left: '-10000px',
    top: '0',
    width: '480px',
    height: '270px',
    pointerEvents: 'none',
  })
  document.body.append(video)
  screen.track.attach(video)
  // Another screen out already: this one takes its place, in the same window.
  const before = current
  try {
    if (video.readyState < HTMLMediaElement.HAVE_METADATA)
      await new Promise<void>((done, fail) => {
        video.addEventListener('loadedmetadata', () => done(), { once: true })
        setTimeout(() => fail(new Error('no picture')), 3000)
      })
    current = { identity, name, video, track: screen.track }
    const pip = await video.requestPictureInPicture()
    if (before) dispose(before)
    follow(pip, video)
    video.addEventListener('leavepictureinpicture', () => {
      if (current?.video === video) {
        current = null
        emit()
        calls(false)
      }
      dispose({ video, track: screen.track })
    })
    calls(true)
    emit()
  } catch {
    if (current?.video === video) current = before
    dispose({ video, track: screen.track })
    toast.error('The screen could not pop out', {
      description: 'Your browser refused its picture-in-picture window. Try again.',
    })
  } finally {
    opening = false
  }
}

/** Closes the pop-out window; the screen is back on the stage. */
export function bringBack() {
  if (!current) return
  if (document.pictureInPictureElement === current.video) void document.exitPictureInPicture().catch(() => {})
  else {
    const gone = current
    current = null
    emit()
    calls(false)
    dispose(gone)
  }
}

function dispose({ video, track }: { video: HTMLVideoElement; track: VideoTrack }) {
  track.detach(video)
  video.srcObject = null
  video.remove()
}

/** The out-of-sight <video> takes the window's size, so the sharer sends a picture that fits it. */
function follow(pip: PictureInPictureWindow, video: HTMLVideoElement) {
  const fit = () => {
    if (pip.width > 0 && pip.height > 0) {
      video.style.width = `${pip.width}px`
      video.style.height = `${pip.height}px`
    }
  }
  fit()
  pip.addEventListener('resize', fit)
}

/**
 * The call's own buttons in the window, where the browser offers them (Chrome, Edge): my mic and
 * Leave. They are taken off again when the window closes.
 */
function calls(on: boolean) {
  const session = navigator.mediaSession
  if (!session) return
  const set = (action: string, handler: (() => void) | null) => {
    try {
      session.setActionHandler(action as MediaSessionAction, handler)
    } catch {
      // An action this browser does not know.
    }
  }
  set('togglemicrophone', on ? () => voice.setMuted(!voice.getSnapshot().muted) : null)
  set('hangup', on ? () => void voice.leave() : null)
  micState()
}

function micState() {
  const session = navigator.mediaSession as MediaSession & { setMicrophoneActive?: (on: boolean) => void }
  if (!current || !session?.setMicrophoneActive) return
  const { muted, deafened, held } = voice.getSnapshot()
  try {
    session.setMicrophoneActive(!(muted || deafened || held))
  } catch {
    // Not in this browser.
  }
}

// The window follows the call: it closes when its screen stops or the call ends, takes a new
// track of the same screen (after a reconnect), and shows my mic as it is.
if (typeof window !== 'undefined')
  voice.subscribe(() => {
    if (!current) return
    const { status, screens } = voice.getSnapshot()
    const screen = status === 'idle' ? undefined : screens.find((s) => s.identity === current?.identity)
    if (!screen) return bringBack()
    if (screen.track !== current.track) {
      current.track.detach(current.video)
      screen.track.attach(current.video)
      current.track = screen.track
    }
    micState()
  })
