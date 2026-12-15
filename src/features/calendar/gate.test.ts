import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Room } from '@/api/types'
import { meetingGate, meetingTag } from './gate.ts'

const meeting = {
  id: 'm1',
  title: 'Design review',
  ownerId: 'owner',
  startsAt: '2026-12-15T16:00:00.000Z',
  endsAt: '2026-12-15T17:00:00.000Z',
  guests: ['owner', 'guest'],
}
const room = { id: 'r1', meeting } as Room
const at = (time: string) => new Date(`2026-12-15T${time}:00.000Z`)

test('a meeting room keeps out the uninvited and opens its call 5 minutes early', () => {
  assert.equal(meetingGate({ id: 'r2' } as Room, 'guest', at('15:00')).kind, 'none')
  assert.equal(meetingGate(room, 'someone', at('16:10')).kind, 'locked')
  const soon = meetingGate(room, 'guest', at('15:50'))
  assert.equal(soon.kind, 'soon')
  assert.equal(soon.kind === 'soon' && soon.opensAt.toISOString(), '2026-12-15T15:55:00.000Z')
  assert.equal(meetingGate(room, 'guest', at('15:55')).kind, 'open')
  assert.equal(meetingGate(room, 'owner', at('16:30')).kind, 'open')
})

test('a meeting row says when it starts, then that it is live', () => {
  assert.deepEqual(meetingTag(meeting, at('15:48')), { live: false, soon: false, text: 'in 12 min' })
  assert.deepEqual(meetingTag(meeting, at('15:56')), { live: false, soon: true, text: 'in 4 min' })
  assert.deepEqual(meetingTag(meeting, at('16:00')), { live: true, soon: false, text: 'Live' })
  assert.deepEqual(meetingTag(meeting, at('16:12')), { live: true, soon: false, text: 'Live' })
})
