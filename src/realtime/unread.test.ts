import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readOnArrival } from './unread.ts'

test('a message in the open room is read while its chat is in sight, and unread while it is not', () => {
  assert.equal(readOnArrival('a', { active: 'a', inWindow: null, inSight: true }), true)
  assert.equal(readOnArrival('a', { active: 'a', inWindow: null, inSight: false }), false)
})

test('a message in another room is unread', () => {
  assert.equal(readOnArrival('b', { active: 'a', inWindow: null, inSight: true }), false)
  assert.equal(readOnArrival('b', { active: null, inWindow: null, inSight: true }), false)
})

test('a room whose chat is in its own window is read, wherever the app is and with its tab behind', () => {
  assert.equal(readOnArrival('a', { active: 'b', inWindow: 'a', inSight: true }), true)
  assert.equal(readOnArrival('a', { active: null, inWindow: 'a', inSight: false }), true)
  assert.equal(readOnArrival('b', { active: null, inWindow: 'a', inSight: false }), false)
})
