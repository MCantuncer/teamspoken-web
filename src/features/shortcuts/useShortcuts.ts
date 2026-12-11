import { useEffect, useRef } from 'react'
import { useSettings } from '@/features/settings/settingsStore'
import { isMac } from '@/features/switcher/useNavigationKeys'
import { voice } from '@/features/voice/session'
import {
  type Bindings,
  bindingLabel,
  isTypedKey,
  isTyping,
  matches,
  resolveBindings,
  type ShortcutId,
} from './keys'

/**
 * What a shortcut does right now. It returns false when it has nothing to do (no call, no
 * screen), and the key is then left to the page and the browser.
 */
type Handler = () => unknown

/** The screen's own shortcuts come from whoever shows it (Stage, the phone's room); the last mounted wins. */
const handlers = new Map<ShortcutId, Handler[]>()

/** Gives a shortcut something to do while this component is mounted. `null`: nothing for now. */
export function useShortcut(id: ShortcutId, handler: Handler | null) {
  const latest = useRef(handler)
  latest.current = handler
  const on = handler !== null
  useEffect(() => {
    if (!on) return
    const run: Handler = () => latest.current?.()
    handlers.set(id, [...(handlers.get(id) ?? []), run])
    return () => {
      handlers.set(
        id,
        (handlers.get(id) ?? []).filter((each) => each !== run),
      )
    }
  }, [id, on])
}

/** The mic and deafen work wherever the app is, in a call. */
const inCall = () => {
  const { status } = voice.getSnapshot()
  return status === 'connected' || status === 'reconnecting'
}

const everywhere: Partial<Record<ShortcutId, Handler>> = {
  mute: () => {
    if (!inCall()) return false
    const { muted, deafened, held } = voice.getSnapshot()
    // A manager's mute holds the mic shut: the key, like the button, waits until it is lifted.
    if (held) return false
    voice.setMuted(!(muted || deafened))
  },
  deafen: () => {
    if (!inCall()) return false
    voice.setDeafened(!voice.getSnapshot().deafened)
  },
}

/** The keys in use on this device. */
export function useBindings(): Bindings {
  const { shortcuts } = useSettings()
  return resolveBindings(isMac, shortcuts)
}

/** A shortcut's key as this platform writes it, for a control's tooltip: `Full screen (F)`. */
export function useShortcutHint(id: ShortcutId) {
  const binding = useBindings()[id]
  return binding ? ` (${bindingLabel(binding, isMac)})` : ''
}

/** A menu, list or dialog has the focus: its letters pick its items, and it is not the screen. */
const inPopup = (target: EventTarget | null) =>
  target instanceof Element &&
  target.closest('[role=menu],[role=listbox],[role=dialog],[role=alertdialog]') !== null

/** Settings is choosing a key: nothing fires until it has. */
let recording = false
export function setRecording(on: boolean) {
  recording = on
}

/**
 * Listens for the shortcuts, once, at the top of the app. They work while this tab has the focus
 * (a web page hears no keys otherwise). A typed key (a letter, or Shift and a letter) rests while
 * the focus is in a text field; one with Ctrl, Alt or ⌘ works from there too, as Ctrl+K does.
 */
export function useShortcutKeys() {
  const { shortcuts, pushToTalk, pushToTalkKey } = useSettings()
  useEffect(() => {
    const bindings = resolveBindings(isMac, shortcuts)
    const onKey = (event: KeyboardEvent) => {
      if (recording || event.defaultPrevented || event.isComposing || event.repeat) return
      // Push to talk has its key to itself.
      if (pushToTalk && event.code === pushToTalkKey) return
      for (const [id, binding] of Object.entries(bindings) as [ShortcutId, Bindings[ShortcutId]][]) {
        if (!binding || !matches(event, binding)) continue
        if (isTypedKey(binding) && (isTyping(event.target) || inPopup(event.target))) return
        const handler = handlers.get(id)?.at(-1) ?? everywhere[id]
        if (!handler || handler() === false) return
        event.preventDefault()
        return
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shortcuts, pushToTalk, pushToTalkKey])
}
