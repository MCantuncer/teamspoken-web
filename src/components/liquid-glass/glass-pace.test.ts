import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pacedClock } from './glass-pace.ts'

test('with no freeze it is the real time', () => {
  const clock = pacedClock(1000)
  for (let t = 1000; t <= 1500; t += 20) assert.equal(clock.frame(t), t)
})

test('a freeze counts for one frame, and the time goes on from there', () => {
  const clock = pacedClock(0)
  clock.frame(16)
  const after = clock.frame(316)
  assert.ok(after > 16 && after < 34)
  assert.equal(clock.frame(336), after + 20)
  assert.equal(clock.now, after + 20)
})

test('a device that is slow all along is not put off for ever', () => {
  const clock = pacedClock(0)
  for (let t = 100; t <= 3000; t += 100) clock.frame(t)
  assert.ok(3000 - clock.now < 950)
})

test('a new stretch may be put off again', () => {
  const clock = pacedClock(0)
  clock.frame(5000)
  const before = clock.now
  clock.fresh()
  assert.ok(clock.frame(5300) - before < 20)
})
