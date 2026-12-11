/**
 * Keyboard shortcuts: what they do, their keys on this device, and how a key press is read.
 * Kept free of React and the app so the rules can be tested on their own (keys.test.ts).
 */

/** What a shortcut does, in the order Settings lists them. */
export const SHORTCUTS = [
  { id: 'mute', label: 'Mute microphone' },
  { id: 'deafen', label: 'Deafen' },
  { id: 'fullscreen', label: 'Full screen' },
  { id: 'streamSound', label: 'Mute stream sound' },
  { id: 'pen', label: 'Draw on the screen' },
] as const

export type ShortcutId = (typeof SHORTCUTS)[number]['id']

/** One key and the modifiers held with it. `code` is `KeyboardEvent.code`: where the key is, whatever the layout prints on it. */
export type Binding = { code: string; ctrl?: boolean; alt?: boolean; shift?: boolean; meta?: boolean }

/** A shortcut's key on this device, or none when it was cleared. */
export type Bindings = Record<ShortcutId, Binding | null>

export const isShortcutId = (value: unknown): value is ShortcutId =>
  SHORTCUTS.some((shortcut) => shortcut.id === value)

/**
 * The keys a new device starts with. The mic and deafen hold the platform's command key, as
 * Google Meet's mute does, so they work from the message box too; the stream's are single keys,
 * as in a video player.
 */
export function defaultBindings(mac: boolean): Bindings {
  const command = mac ? { meta: true } : { ctrl: true }
  return {
    mute: { code: 'KeyD', ...command },
    deafen: { code: 'KeyD', shift: true, ...command },
    fullscreen: { code: 'KeyF' },
    streamSound: { code: 'KeyM' },
    pen: { code: 'KeyP' },
  }
}

/** The keys in use: the defaults, with whatever was changed on this device over them. */
export function resolveBindings(
  mac: boolean,
  changed: Partial<Record<ShortcutId, Binding | null>>,
): Bindings {
  return { ...defaultBindings(mac), ...changed }
}

/** Keys that only modify another: pressed alone, a binding is still being made. */
const MODIFIERS = new Set([
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
  'OSLeft',
  'OSRight',
  'CapsLock',
  'Fn',
])

/**
 * Keys a shortcut cannot take: Escape leaves full screen, closes menus and cancels; Tab moves
 * the focus; Enter and Space press the focused button.
 */
const RESERVED = new Set(['Escape', 'Tab', 'Enter', 'NumpadEnter', 'Space'])

type KeyEvent = Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>

/** The binding a key press makes, or why it makes none: a modifier alone, or a key kept for the page. */
export function bindingFrom(event: KeyEvent): Binding | 'modifier' | 'reserved' {
  if (!event.code || MODIFIERS.has(event.code)) return 'modifier'
  if (RESERVED.has(event.code)) return 'reserved'
  const binding: Binding = { code: event.code }
  if (event.ctrlKey) binding.ctrl = true
  if (event.altKey) binding.alt = true
  if (event.shiftKey) binding.shift = true
  if (event.metaKey) binding.meta = true
  return binding
}

export function sameBinding(a: Binding | null, b: Binding | null) {
  return (
    !!a &&
    !!b &&
    a.code === b.code &&
    !!a.ctrl === !!b.ctrl &&
    !!a.alt === !!b.alt &&
    !!a.shift === !!b.shift &&
    !!a.meta === !!b.meta
  )
}

/** Whether this press is the binding: the same key, and exactly the same modifiers. */
export function matches(event: KeyEvent, binding: Binding | null) {
  const pressed = bindingFrom(event)
  return typeof pressed === 'object' && sameBinding(pressed, binding)
}

/** A key with no modifier, or Shift alone: one a person types. These rest while typing. */
export function isTypedKey(binding: Binding) {
  return !binding.ctrl && !binding.alt && !binding.meta
}

/** Is the focus in something that takes text? Then a typed key is a letter, not a shortcut. */
export function isTyping(target: EventTarget | null) {
  if (!target || typeof target !== 'object' || !('tagName' in target)) return false
  const element = target as { tagName: string; isContentEditable?: boolean }
  if (element.isContentEditable) return true
  return element.tagName === 'INPUT' || element.tagName === 'TEXTAREA' || element.tagName === 'SELECT'
}

/** A readable name for a `KeyboardEvent.code`: `KeyV` → `V`, `Backquote` → `` ` ``, `ArrowUp` → `↑`. */
export function keyLabel(code: string) {
  const named: Record<string, string> = {
    Backquote: '`',
    Minus: '-',
    Equal: '=',
    BracketLeft: '[',
    BracketRight: ']',
    Backslash: '\\',
    Semicolon: ';',
    Quote: '’',
    Comma: ',',
    Period: '.',
    Slash: '/',
    IntlBackslash: '<',
    Space: 'Space',
    Backspace: 'Backspace',
    Delete: 'Delete',
    Insert: 'Insert',
    Home: 'Home',
    End: 'End',
    PageUp: 'Page Up',
    PageDown: 'Page Down',
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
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
  if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`
  return code
}

/**
 * A binding as it is written on this platform: `⇧⌘D` on a Mac, in the Mac's own order of
 * modifiers, `Ctrl+Shift+D` elsewhere.
 */
export function bindingLabel(binding: Binding, mac: boolean) {
  const key = keyLabel(binding.code)
  if (mac)
    return `${binding.ctrl ? '⌃' : ''}${binding.alt ? '⌥' : ''}${binding.shift ? '⇧' : ''}${binding.meta ? '⌘' : ''}${key}`
  return [binding.ctrl && 'Ctrl', binding.alt && 'Alt', binding.shift && 'Shift', binding.meta && 'Win', key]
    .filter(Boolean)
    .join('+')
}

/** Reads a stored binding back, or nothing when it is not one this build understands. */
export function parseBinding(value: unknown): Binding | null | undefined {
  if (value === null) return null
  if (!value || typeof value !== 'object') return undefined
  const { code, ctrl, alt, shift, meta } = value as Record<string, unknown>
  if (typeof code !== 'string' || !code) return undefined
  const binding: Binding = { code }
  if (ctrl === true) binding.ctrl = true
  if (alt === true) binding.alt = true
  if (shift === true) binding.shift = true
  if (meta === true) binding.meta = true
  return binding
}
