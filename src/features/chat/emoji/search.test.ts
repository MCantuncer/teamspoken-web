import assert from 'node:assert/strict'
import { test } from 'node:test'
import data, { common } from './data.ts'
import { exactEmoji, findQuery, parseEmoji, searchEmoji } from './search.ts'

const list = parseEmoji(data, common)

test('the query opens after a colon at the start or after a space', () => {
  assert.deepEqual(findQuery(':smi', 4), { start: 0, end: 4, text: 'smi' })
  assert.deepEqual(findQuery('hi :Joy', 7), { start: 3, end: 7, text: 'joy' })
  assert.deepEqual(findQuery('(:+1', 4), { start: 1, end: 4, text: '+1' })
})

test('no query for one letter, times, links or a closed code', () => {
  assert.equal(findQuery(':s', 2), null)
  assert.equal(findQuery('at 10:30', 8), null)
  assert.equal(findQuery('https://x', 9), null)
  assert.equal(findQuery(':smile: ', 8), null)
  assert.equal(findQuery('a :smile b', 10), null)
})

test('the caret decides: text after it does not count', () => {
  assert.deepEqual(findQuery(':smile', 3), { start: 0, end: 3, text: 'sm' })
})

test('names that begin with the query come first, the exact one before all', () => {
  const smi = searchEmoji(list, 'smi')
  assert.equal(smi[0].name, 'smile')
  assert.ok(smi.every((match) => match.name.includes('smi')))
  assert.equal(searchEmoji(list, 'joy')[0].char, '😂')
  assert.equal(searchEmoji(list, 'fire')[0].char, '🔥')
  assert.equal(searchEmoji(list, '+1')[0].char, '👍')
  assert.equal(searchEmoji(list, 'he')[0].char, '❤️')
  assert.equal(searchEmoji(list, 'thu')[0].name, 'thumbsup')
})

test('flags go by flag_xx, not a bare country code', () => {
  assert.equal(searchEmoji(list, 'flag_tr')[0].char, '🇹🇷')
  assert.ok(!searchEmoji(list, 'tr', 40).some((match) => match.name === 'tr'))
})

test('a word inside a name is found', () => {
  assert.ok(searchEmoji(list, 'heart', 40).some((match) => match.name === 'broken_heart'))
})

test('at most the limit, and nothing for nonsense', () => {
  assert.equal(searchEmoji(list, 'fa').length, 8)
  assert.deepEqual(searchEmoji(list, 'qqzz'), [])
})

test('a finished code gives its emoji', () => {
  assert.equal(exactEmoji(list, 'thumbsup'), '👍')
  assert.equal(exactEmoji(list, 'Heart'), '❤️')
  assert.equal(exactEmoji(list, 'nothing_here'), null)
})
