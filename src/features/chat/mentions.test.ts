import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findMention, plainBody, searchMembers, splitMentions, toField, toWire } from './mentions.ts'

const ADA = '01ARZ3NDEKTSV4RRFFQ69G5FAV'
const BO = '01ARZ3NDEKTSV4RRFFQ69G5FAW'
const members = new Map([
  [ADA, { id: ADA, nickname: 'Ada Lovelace', online: false }],
  [BO, { id: BO, nickname: 'Bo', online: true }],
])

test('a body splits into words and the people it names', () => {
  assert.deepEqual(splitMentions(`hi <@${ADA}>, see <@nope>`), [
    { text: 'hi ' },
    { text: `<@${ADA}>`, mention: ADA },
    { text: ', see <@nope>' },
  ])
})

test('a body reads as plain words with nicknames', () => {
  assert.deepEqual(plainBody(`<@${ADA}> and <@${BO}>`, members), '@Ada Lovelace and @Bo')
  assert.deepEqual(plainBody('<@01ARZ3NDEKTSV4RRFFQ69G5FAX>', members), '@Former member')
})

test('the field text goes out with ids, and comes back as names', () => {
  const named = [
    { id: BO, name: 'Bo' },
    { id: ADA, name: 'Ada Lovelace' },
  ]
  const wire = toWire('@Ada Lovelace, ask @Bo. Not @Bob, not me@Bo', named)
  assert.deepEqual(wire, `<@${ADA}>, ask <@${BO}>. Not @Bob, not me@Bo`)
  assert.deepEqual(toField(`<@${ADA}> hi <@${ADA}>`, members), {
    text: '@Ada Lovelace hi @Ada Lovelace',
    named: [{ id: ADA, name: 'Ada Lovelace' }],
  })
})

test('the @query under the caret', () => {
  assert.deepEqual(findMention('hi @ad', 6), { start: 3, end: 6, text: 'ad' })
  assert.deepEqual(findMention('@', 1), { start: 0, end: 1, text: '' })
  assert.equal(findMention('me@ad', 5), null)
  assert.equal(findMention('hi @ad now', 10), null)
})

test('members match by the start of a name, online first', () => {
  const list = [...members.values()]
  assert.deepEqual(
    searchMembers(list, '').map((m) => m.nickname),
    ['Bo', 'Ada Lovelace'],
  )
  assert.deepEqual(
    searchMembers(list, 'love').map((m) => m.nickname),
    ['Ada Lovelace'],
  )
  assert.deepEqual(
    searchMembers(list, 'o').map((m) => m.nickname),
    ['Bo', 'Ada Lovelace'],
  )
  assert.deepEqual(
    searchMembers(list, '', 8, BO).map((m) => m.nickname),
    ['Ada Lovelace'],
  )
})
