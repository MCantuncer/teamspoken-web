import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CHAT_WIDTH, clampChatWidth } from './chatColumn.ts'

test('the chat stays between its bounds', () => {
  assert.equal(clampChatWidth(100, 1920), CHAT_WIDTH.min)
  assert.equal(clampChatWidth(900, 1920), CHAT_WIDTH.max)
  assert.equal(clampChatWidth(400.4, 1920), 400)
})

test('a narrow window keeps the stage wide enough', () => {
  // 1280 - (64 + 240 + 48) - 480 = 448
  assert.equal(clampChatWidth(560, 1280), 448)
  // Never under the chat's minimum, however small the window.
  assert.equal(clampChatWidth(560, 900), CHAT_WIDTH.min)
})
