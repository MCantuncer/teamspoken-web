import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addDays, daysLeft, endFor, loadByPerson, pointsOf, rankBetween, workingDays } from './sprint.ts'

test('ranks land between their neighbours', () => {
  assert.equal(rankBetween(1, 2), 1.5)
  assert.equal(rankBetween(4, undefined), 5)
  assert.equal(rankBetween(undefined, 4), 3)
  assert.equal(rankBetween(undefined, undefined), 1)
})

test('sprint days', () => {
  // Monday 21 Dec 2026: two weeks end on Friday 1 Jan.
  assert.equal(endFor('2026-12-21', 2), '2027-01-01')
  assert.equal(endFor('2026-12-21', 1), '2026-12-25')
  // Starting on a Wednesday: a week ends on the Tuesday after.
  assert.equal(endFor('2026-12-16', 1), '2026-12-22')
  assert.equal(workingDays('2026-12-21', '2027-01-01'), 10)
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  assert.equal(daysLeft('2026-12-20', '2026-12-16'), 4)
  assert.equal(daysLeft('2026-12-16', '2026-12-16'), 0)
})

test('points add up per person', () => {
  const items = [
    { points: 3, assigneeId: 'a' },
    { points: null, assigneeId: 'a' },
    { points: 5, assigneeId: 'b' },
    { points: 2, assigneeId: null },
  ]
  assert.equal(pointsOf(items), 10)
  assert.deepEqual(loadByPerson(items), [
    ['b', 5],
    ['a', 3],
    [null, 2],
  ])
})
