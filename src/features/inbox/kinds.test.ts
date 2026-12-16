import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_QUIET, isQuiet, readQuiet, readReach } from './kinds.ts'

const at = (time: string) => new Date(`2026-12-16T${time}:00`)
const night = { on: true, from: '22:00', to: '08:00' }

test('quiet hours cross midnight', () => {
  assert.equal(isQuiet(night, at('23:30')), true)
  assert.equal(isQuiet(night, at('03:00')), true)
  assert.equal(isQuiet(night, at('08:00')), false)
  assert.equal(isQuiet(night, at('12:00')), false)
})

test('quiet hours within a day', () => {
  const lunch = { on: true, from: '12:00', to: '13:00' }
  assert.equal(isQuiet(lunch, at('12:30')), true)
  assert.equal(isQuiet(lunch, at('13:00')), false)
})

test('quiet hours off or empty are nothing', () => {
  assert.equal(isQuiet({ ...night, on: false }, at('23:30')), false)
  assert.equal(isQuiet({ on: true, from: '09:00', to: '09:00' }, at('09:00')), false)
})

test('only well-formed stored values are read', () => {
  assert.deepEqual(readQuiet({ on: true, from: '25:00', to: '08:00' }), DEFAULT_QUIET)
  assert.deepEqual(readQuiet(night), night)
  assert.deepEqual(
    readReach({
      'meeting.soon': { speik: false, browser: false },
      'task.assigned': { speik: true, browser: true },
      'meeting.moved': { speik: 'yes', browser: true },
    }),
    { 'meeting.soon': { speik: false, browser: false } },
  )
})
