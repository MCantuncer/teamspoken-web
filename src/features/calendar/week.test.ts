import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addDays, isoWeek, lanes, minutesInto, nextSlot, startOfWeek } from './week.ts'

test('ISO weeks start on Monday and follow the first Thursday', () => {
  assert.equal(isoWeek(new Date(2026, 11, 14)), 51) // Mon 14 Dec 2026
  assert.equal(isoWeek(new Date(2026, 11, 20)), 51) // Sun 20 Dec 2026
  assert.equal(isoWeek(new Date(2026, 11, 21)), 52)
  assert.equal(isoWeek(new Date(2027, 0, 1)), 53) // Fri 1 Jan 2027 is still 2026's week 53
  assert.equal(isoWeek(new Date(2027, 0, 4)), 1)
  assert.equal(isoWeek(new Date(2026, 0, 1)), 1) // Thu 1 Jan 2026
})

test('a week starts on Monday at midnight', () => {
  assert.deepEqual(startOfWeek(new Date(2026, 11, 17, 15, 30)), new Date(2026, 11, 14))
  assert.deepEqual(startOfWeek(new Date(2026, 11, 20, 23, 59)), new Date(2026, 11, 14))
  assert.deepEqual(startOfWeek(new Date(2026, 11, 14)), new Date(2026, 11, 14))
  assert.deepEqual(addDays(new Date(2026, 11, 28), 7), new Date(2027, 0, 4))
})

test('minutes into a day are clamped to it', () => {
  const day = new Date(2026, 11, 17)
  assert.equal(minutesInto(day, new Date(2026, 11, 17, 9, 30)), 570)
  assert.equal(minutesInto(day, new Date(2026, 11, 16, 23)), 0)
  assert.equal(minutesInto(day, new Date(2026, 11, 18, 1)), 1440)
})

test('overlapping meetings share the width; others take it all', () => {
  const out = lanes([
    { id: 'a', start: 600, end: 660 },
    { id: 'b', start: 630, end: 690 },
    { id: 'c', start: 670, end: 700 },
    { id: 'd', start: 800, end: 860 },
  ])
  assert.deepEqual(out.get('a'), { lane: 0, of: 2 })
  assert.deepEqual(out.get('b'), { lane: 1, of: 2 })
  assert.deepEqual(out.get('c'), { lane: 0, of: 2 }, 'a has ended: c takes its lane')
  assert.deepEqual(out.get('d'), { lane: 0, of: 1 })
  // Drawn at least 30 minutes long, a 10 minute meeting still pushes the next one aside.
  const short = lanes(
    [
      { id: 'x', start: 600, end: 610 },
      { id: 'y', start: 615, end: 645 },
    ],
    30,
  )
  assert.deepEqual(short.get('y'), { lane: 1, of: 2 })
})

test('a new meeting starts at the next quarter hour, at least 5 minutes away', () => {
  assert.deepEqual(nextSlot(new Date(2026, 11, 17, 9, 2)), new Date(2026, 11, 17, 9, 15))
  assert.deepEqual(nextSlot(new Date(2026, 11, 17, 9, 12)), new Date(2026, 11, 17, 9, 30))
  assert.deepEqual(nextSlot(new Date(2026, 11, 17, 23, 58)), new Date(2026, 11, 18, 0, 15))
})
