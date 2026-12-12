import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isForMe, tabTitle } from './rules.ts'

const ME = 'me'
const message = (patch: object) => ({ authorId: 'them', mentions: [] as string[], replyTo: null, ...patch })

test('a message is for me when it names me or answers one of mine', () => {
  assert.equal(isForMe(message({}), ME), false)
  assert.equal(isForMe(message({ mentions: ['x', ME] }), ME), true)
  assert.equal(isForMe(message({ replyTo: { authorId: ME } }), ME), true)
  assert.equal(isForMe(message({ replyTo: { authorId: 'x' } }), ME), false)
  // My own message that names me is not news to me.
  assert.equal(isForMe(message({ authorId: ME, mentions: [ME] }), ME), false)
})

test('the tab title counts unread rooms', () => {
  assert.equal(tabTitle(0), 'Speik')
  assert.equal(tabTitle(3), '(3) Speik')
})
