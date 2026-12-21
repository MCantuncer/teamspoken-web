import { useSyncExternalStore } from 'react'
import {
  DEFAULT_QUIET,
  type InboxKind,
  type QuietHours,
  type Reach,
  readQuiet,
  readReach,
} from '@/features/inbox/kinds'
import { type Binding, isShortcutId, parseBinding, type ShortcutId } from '@/features/shortcuts/keys'
import { isThemeId, type ThemeId } from '@/features/theme/themes'
import {
  isScreenChoice,
  isWatchQuality,
  type ScreenChoice,
  type WatchQuality,
} from '@/features/voice/screenShare'

export type Settings = {
  pushToTalk: boolean
  /** `KeyboardEvent.code` of the push-to-talk key. */
  pushToTalkKey: string
  inputDeviceId: string
  outputDeviceId: string
  /** Noise suppression in calls: Speik's noise model (`ownNoiseModel`), or the browser's own. */
  noiseSuppression: boolean
  /**
   * Run the DeepFilterNet model in place of the browser's suppression: on by default, Speik's own
   * noise suppression. The browser's is only the fallback for a device that cannot run it. For
   * comparing on a call: `teamspoken.noiseModel(false)` in the console, `true` to go back.
   */
  ownNoiseModel: boolean
  /** How a shared screen is sent: Smooth for games and video, Crisp for text and code, or Auto. */
  screenChoice: ScreenChoice
  /** How other people's screens are received: Full, or Light for a slow line. */
  watchQuality: WatchQuality
  /** What people draw on a shared screen: shown, with a pen of my own, or neither. */
  drawings: boolean
  /** The theme picked in Settings. */
  theme: ThemeId
  /** Offer a special day's theme when the day comes. */
  themeSuggestions: boolean
  /** A special day's theme taken from its suggestion: it holds until the day is over (`until`, `YYYY-MM-DD`). */
  dayTheme: { key: string; theme: ThemeId; until: string } | null
  /** The special days already offered on this device, so each is offered once. */
  offered: string[]
  /** Keyboard shortcuts changed on this device (`null`: cleared). The rest keep their defaults (shortcuts/keys.ts). */
  shortcuts: Partial<Record<ShortcutId, Binding | null>>
  /** The app's own sounds: someone joins or leaves my call, a message, a mention, a stream. */
  sounds: boolean
  /** Desktop notifications for messages that are for me, while the tab is in the background. */
  notifications: boolean
  /** Notifications were offered or asked for on this device, so they are offered once. */
  notifyAsked: boolean
  /** Where each Inbox kind reaches me, changed on this device; the rest keep their defaults (inbox/kinds.ts). */
  inboxReach: Partial<Record<InboxKind, Reach>>
  /** No browser alerts for Inbox items in these hours. */
  quietHours: QuietHours
}

const KEY = 'teamspoken.settings'
const DEFAULTS: Settings = {
  pushToTalk: false,
  pushToTalkKey: 'Backquote',
  inputDeviceId: 'default',
  outputDeviceId: 'default',
  noiseSuppression: true,
  ownNoiseModel: true,
  screenChoice: 'auto',
  watchQuality: 'full',
  drawings: true,
  theme: 'mint',
  themeSuggestions: true,
  dayTheme: null,
  offered: [],
  shortcuts: {},
  sounds: true,
  notifications: false,
  notifyAsked: false,
  inboxReach: {},
  quietHours: DEFAULT_QUIET,
}

function read(): Settings {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return DEFAULTS
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return DEFAULTS
    const settings = { ...DEFAULTS, ...(parsed as Partial<Settings>) }
    // A choice this build does not know (an older or newer one wrote it) falls back to the default.
    if (!isScreenChoice(settings.screenChoice)) settings.screenChoice = DEFAULTS.screenChoice
    // Before Auto the choice was kept as `screenMode`, and every device had 'smooth' written there
    // whether or not anyone chose it. Only 'crisp' was ever a choice, so only that carries over.
    if (!('screenChoice' in parsed) && 'screenMode' in parsed && parsed.screenMode === 'crisp')
      settings.screenChoice = 'crisp'
    if (!isWatchQuality(settings.watchQuality)) settings.watchQuality = DEFAULTS.watchQuality
    if (typeof settings.drawings !== 'boolean') settings.drawings = DEFAULTS.drawings
    if (!isThemeId(settings.theme)) settings.theme = DEFAULTS.theme
    if (typeof settings.themeSuggestions !== 'boolean') settings.themeSuggestions = DEFAULTS.themeSuggestions
    const day = settings.dayTheme
    if (day && (typeof day.key !== 'string' || typeof day.until !== 'string' || !isThemeId(day.theme)))
      settings.dayTheme = null
    if (!Array.isArray(settings.offered)) settings.offered = []
    settings.shortcuts = readShortcuts(settings.shortcuts)
    settings.inboxReach = readReach(settings.inboxReach)
    settings.quietHours = readQuiet(settings.quietHours)
    for (const key of ['sounds', 'notifications', 'notifyAsked', 'ownNoiseModel'] as const)
      if (typeof settings[key] !== 'boolean') settings[key] = DEFAULTS[key]
    return settings
  } catch {
    return DEFAULTS
  }
}

/** Only the shortcuts this build knows, with keys it can read. */
function readShortcuts(value: unknown) {
  const shortcuts: Settings['shortcuts'] = {}
  if (!value || typeof value !== 'object') return shortcuts
  for (const [id, stored] of Object.entries(value)) {
    const binding = parseBinding(stored)
    if (isShortcutId(id) && binding !== undefined) shortcuts[id] = binding
  }
  return shortcuts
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

export { keyLabel } from '@/features/shortcuts/keys'
