import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isoWeek } from './week.ts'

test('ISO weeks start on Monday and follow the first Thursday', () => {
  assert.equal(isoWeek(new Date(2026, 11, 14)), 51) // Mon 14 Dec 2026
  assert.equal(isoWeek(new Date(2026, 11, 20)), 51) // Sun 20 Dec 2026
  assert.equal(isoWeek(new Date(2026, 11, 21)), 52)
  assert.equal(isoWeek(new Date(2027, 0, 1)), 53) // Fri 1 Jan 2027 is still 2026's week 53
  assert.equal(isoWeek(new Date(2027, 0, 4)), 1)
  assert.equal(isoWeek(new Date(2026, 0, 1)), 1) // Thu 1 Jan 2026
})
