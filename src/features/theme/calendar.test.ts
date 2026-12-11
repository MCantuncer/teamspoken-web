import assert from 'node:assert/strict'
import { test } from 'node:test'
import { occasionOn, upcoming } from './calendar.ts'

const on = (y: number, m: number, d: number) => occasionOn(new Date(y, m - 1, d, 12))

test('New Year runs from the 31st into the first day, as one occasion', () => {
  assert.equal(on(2026, 12, 31)?.key, 'new-year-2027')
  assert.equal(on(2027, 1, 1)?.key, 'new-year-2027')
  assert.equal(on(2027, 1, 2), null)
  assert.equal(on(2026, 12, 30), null)
})

test('the national days take Crimson, November 10 Graphite', () => {
  assert.equal(on(2027, 10, 29)?.theme, 'crimson')
  assert.equal(on(2027, 4, 23)?.theme, 'crimson')
  assert.equal(on(2027, 8, 30)?.theme, 'crimson')
  assert.equal(on(2027, 11, 10)?.theme, 'graphite')
})

test('a feast covers its eve and its days, and wins a day it shares', () => {
  assert.equal(on(2027, 3, 8)?.key, 'ramadan-feast-2027')
  assert.equal(on(2027, 3, 11)?.theme, 'saffron')
  assert.equal(on(2027, 3, 12), null)
  // May 19, 2027 is both the last day of the Feast of Sacrifice and Youth and Sports Day.
  assert.equal(on(2027, 5, 19)?.key, 'sacrifice-feast-2027')
})

test('the coming days are in order and each is listed once', () => {
  const list = upcoming(new Date(2026, 11, 11), 12)
  assert.deepEqual(
    list.map((o) => o.key),
    [
      'new-year-2027',
      'ramadan-feast-2027',
      'sovereignty-2027',
      'sacrifice-feast-2027',
      'youth-2027',
      'victory-2027',
      'republic-2027',
      'remembrance-2027',
      'new-year-2028',
    ],
  )
})
