import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Meeting } from '../calendar/api.ts'
import { planDay, stripHours, summaryOf } from './day.ts'

const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute)
let id = 0
const meeting = (start: Date, minutes: number, more: Partial<Meeting> = {}): Meeting => ({
  id: `m${++id}`,
  channelId: 'c',
  ownerId: 'me',
  title: `Meeting ${id}`,
  startsAt: start.toISOString(),
  endsAt: new Date(start.getTime() + minutes * 60_000).toISOString(),
  invited: [],
  answers: {},
  room: null,
  came: [],
  startedAt: null,
  endedAt: null,
  repeat: null,
  createdAt: start.toISOString(),
  updatedAt: start.toISOString(),
  ...more,
})

test('the focus is the live meeting, else the next one not declined', () => {
  const now = at(16, 10)
  const past = meeting(at(16, 8), 30)
  const live = meeting(at(16, 9, 45), 30)
  const later = meeting(at(16, 14), 30)
  const tomorrow = meeting(at(17, 9), 30)
  const plan = planDay([past, live, later, tomorrow], 'me', now)
  assert.equal(plan.focus, live)
  assert.deepEqual(plan.laterToday, [later])
  assert.deepEqual(plan.earlierToday, [past])
  assert.equal(plan.days.length, 1)
  assert.deepEqual(plan.days[0]?.meetings, [tomorrow])

  const skip = meeting(at(16, 11), 30, { ownerId: 'x', invited: ['me'], answers: { me: 'declined' } })
  const after = planDay([skip, later], 'me', now)
  assert.equal(after.focus, later, 'declined is not the next one')
  assert.deepEqual(after.laterToday, [skip], 'but it still shows in the day')
})

test('nothing today: the focus is the next meeting this week', () => {
  const tomorrow = meeting(at(17, 9), 30)
  const plan = planDay([tomorrow], 'me', at(16, 20))
  assert.equal(plan.focus, tomorrow)
  assert.equal(plan.days.length, 0)
})

test('the summary counts what is left and what is done', () => {
  const now = at(16, 12)
  const todays = [meeting(at(16, 9), 30), meeting(at(16, 14), 30), meeting(at(16, 15), 30)]
  assert.equal(summaryOf(todays, 'me', now), 'Two meetings left today. One done already.')
  assert.equal(summaryOf([], 'me', now), 'Nothing on your calendar today.')
})

test('the strip widens for early and late meetings and for now', () => {
  assert.deepEqual(stripHours([], at(16, 12)), { from: 9, to: 19 })
  assert.deepEqual(stripHours([meeting(at(16, 7, 30), 30), meeting(at(16, 20), 90)], at(16, 12)), {
    from: 7,
    to: 22,
  })
  assert.deepEqual(stripHours([], at(16, 23, 10)), { from: 9, to: 24 })
})
