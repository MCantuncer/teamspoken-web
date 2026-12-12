import assert from 'node:assert/strict'
import { test } from 'node:test'
import { emojiKey, onlyEmoji, splitEmoji, usesFluent } from './fluent.ts'

const has = (key: string) => ['1f602', '2764', '1f44d-1f3fd', '1f1f9-1f1f7', '1f469-200d-1f4bb'].includes(key)

test('keys are code points without the VS16 selector', () => {
  assert.equal(emojiKey('😂'), '1f602')
  assert.equal(emojiKey('❤️'), '2764')
  assert.equal(emojiKey('👍🏽'), '1f44d-1f3fd')
  assert.equal(emojiKey('👩‍💻'), '1f469-200d-1f4bb')
})

test('splits whole sequences out of text, and leaves unknown ones as text', () => {
  assert.deepEqual(splitEmoji('so funny 😂❤️ ok', has), [
    { text: 'so funny ' },
    { text: '😂', emoji: '1f602' },
    { text: '❤️', emoji: '2764' },
    { text: ' ok' },
  ])
  assert.deepEqual(
    splitEmoji('👍🏽🇹🇷👩‍💻', has).map((part) => part.emoji),
    ['1f44d-1f3fd', '1f1f9-1f1f7', '1f469-200d-1f4bb'],
  )
  assert.deepEqual(splitEmoji('new 🫨 one', has), [{ text: 'new 🫨 one' }])
  assert.deepEqual(splitEmoji('plain 123 #1', has), [{ text: 'plain 123 #1' }])
})

test('a message of only a few emoji is drawn big', () => {
  assert.equal(onlyEmoji(splitEmoji('😂 ❤️', has)), true)
  assert.equal(onlyEmoji(splitEmoji('😂 ok', has)), false)
  assert.equal(onlyEmoji(splitEmoji('😂'.repeat(11), has)), false)
})

test('Apple devices keep their own emoji', () => {
  assert.equal(usesFluent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131'), true)
  assert.equal(usesFluent('Mozilla/5.0 (Linux; Android 14) Chrome/131 Mobile'), true)
  assert.equal(usesFluent('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) Safari/605'), false)
  assert.equal(usesFluent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)'), false)
})
