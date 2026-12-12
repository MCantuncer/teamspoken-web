import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  bindingFrom,
  bindingLabel,
  defaultBindings,
  isTypedKey,
  isTyping,
  matches,
  parseBinding,
  resolveBindings,
} from './keys.ts'

const press = (
  code: string,
  mods: Partial<Record<'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey', boolean>> = {},
) => ({
  code,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
  ...mods,
})

test('the defaults use the command key of the platform for the mic and deafen', () => {
  assert.deepEqual(defaultBindings(true).mute, { code: 'KeyD', meta: true })
  assert.deepEqual(defaultBindings(false).mute, { code: 'KeyD', ctrl: true })
  assert.deepEqual(defaultBindings(false).deafen, { code: 'KeyD', shift: true, ctrl: true })
  assert.deepEqual(defaultBindings(false).fullscreen, { code: 'KeyF' })
  assert.deepEqual(defaultBindings(false).streamSound, { code: 'KeyM' })
})

test('a change on this device wins over the default, and a cleared one stays cleared', () => {
  const keys = resolveBindings(false, { fullscreen: { code: 'KeyG' }, streamSound: null })
  assert.deepEqual(keys.fullscreen, { code: 'KeyG' })
  assert.equal(keys.streamSound, null)
  assert.deepEqual(keys.mute, { code: 'KeyD', ctrl: true })
})

test('a press matches only with exactly the same modifiers', () => {
  const f = { code: 'KeyF' }
  assert.ok(matches(press('KeyF'), f))
  assert.ok(!matches(press('KeyF', { ctrlKey: true }), f))
  assert.ok(!matches(press('KeyF', { shiftKey: true }), f))
  const deafen = { code: 'KeyD', shift: true, meta: true }
  assert.ok(matches(press('KeyD', { shiftKey: true, metaKey: true }), deafen))
  assert.ok(!matches(press('KeyD', { metaKey: true }), deafen))
  assert.ok(!matches(press('KeyF'), null))
})

test('a modifier alone makes no binding, and the page keeps Escape, Tab, Enter and Space', () => {
  assert.equal(bindingFrom(press('ShiftLeft', { shiftKey: true })), 'modifier')
  assert.equal(bindingFrom(press('MetaRight', { metaKey: true })), 'modifier')
  assert.equal(bindingFrom(press('Escape')), 'reserved')
  assert.equal(bindingFrom(press('Tab')), 'reserved')
  assert.equal(bindingFrom(press('Space')), 'reserved')
  assert.deepEqual(bindingFrom(press('KeyK', { altKey: true })), { code: 'KeyK', alt: true })
})

test('single keys and Shift with a key are typed keys; those with a command key are not', () => {
  assert.ok(isTypedKey({ code: 'KeyM' }))
  assert.ok(isTypedKey({ code: 'KeyM', shift: true }))
  assert.ok(!isTypedKey({ code: 'KeyM', ctrl: true }))
  assert.ok(!isTypedKey({ code: 'KeyM', alt: true }))
  assert.ok(!isTypedKey({ code: 'KeyM', meta: true }))
})

test('the focus in a text field counts as typing', () => {
  assert.ok(isTyping({ tagName: 'TEXTAREA' } as unknown as EventTarget))
  assert.ok(isTyping({ tagName: 'INPUT' } as unknown as EventTarget))
  assert.ok(isTyping({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget))
  assert.ok(!isTyping({ tagName: 'BUTTON' } as unknown as EventTarget))
  assert.ok(!isTyping(null))
})

test('labels follow the platform', () => {
  assert.equal(bindingLabel({ code: 'KeyD', shift: true, meta: true }, true), '⇧⌘D')
  assert.equal(bindingLabel({ code: 'KeyD', shift: true, ctrl: true }, false), 'Ctrl+Shift+D')
  assert.equal(bindingLabel({ code: 'KeyF' }, false), 'F')
  assert.equal(bindingLabel({ code: 'ArrowUp', alt: true }, true), '⌥↑')
  assert.equal(bindingLabel({ code: 'Digit1' }, false), '1')
})

test('stored bindings are read back with care', () => {
  assert.deepEqual(parseBinding({ code: 'KeyM', shift: true, extra: 1 }), { code: 'KeyM', shift: true })
  assert.equal(parseBinding(null), null)
  assert.equal(parseBinding({ code: 4 }), undefined)
  assert.equal(parseBinding('KeyM'), undefined)
})
