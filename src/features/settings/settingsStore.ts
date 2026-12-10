import { useSyncExternalStore } from 'react'
import { isScreenMode, type ScreenMode } from '@/features/voice/screenShare'

export type Settings = {
  pushToTalk: boolean
  /** `KeyboardEvent.code` of the push-to-talk key. */
  pushToTalkKey: string
  inputDeviceId: string
  outputDeviceId: string
  /** Noise suppression in calls (the browser's for now; DeepFilterNet in step 3). */
  noiseSuppression: boolean
  /** How a shared screen is sent: Smooth for games and video, Crisp for text and code. */
  screenMode: ScreenMode
}

const KEY = 'teamspoken.settings'
const DEFAULTS: Settings = {
  pushToTalk: false,
  pushToTalkKey: 'Backquote',
  inputDeviceId: 'default',
  outputDeviceId: 'default',
  noiseSuppression: true,
  screenMode: 'smooth',
}

function read(): Settings {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return DEFAULTS
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return DEFAULTS
    const settings = { ...DEFAULTS, ...(parsed as Partial<Settings>) }
    return isScreenMode(settings.screenMode) ? settings : { ...settings, screenMode: DEFAULTS.screenMode }
  } catch {
    return DEFAULTS
  }
}

let current = read()
const listeners = new Set<() => void>()

export function getSettings() {
  return current
}

export function updateSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch }
  localStorage.setItem(KEY, JSON.stringify(current))
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  const onStorage = (event: StorageEvent) => {
    if (event.key !== KEY) return
    current = read()
    listener()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function useSettings() {
  return useSyncExternalStore(subscribe, getSettings)
}

/** A readable name for a `KeyboardEvent.code`: `KeyV` → `V`, `Backquote` → `` ` ``. */
export function keyLabel(code: string) {
  const named: Record<string, string> = {
    Backquote: '`',
    Space: 'Space',
    CapsLock: 'Caps Lock',
    ShiftLeft: 'Left Shift',
    ShiftRight: 'Right Shift',
    ControlLeft: 'Left Ctrl',
    ControlRight: 'Right Ctrl',
    AltLeft: 'Left Alt',
    AltRight: 'Right Alt',
  }
  if (named[code]) return named[code]
  if (code.startsWith('Key')) return code.slice(3)
  if (code.startsWith('Digit')) return code.slice(5)
  return code
}
