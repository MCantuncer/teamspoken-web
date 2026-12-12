import assert from 'node:assert/strict'
import { test } from 'node:test'
import { daylightAt, lit } from './daylight.ts'

test('the light rests in the middle at night, and meets the night at dawn and dusk', () => {
  for (const hours of [0, 3, 6, 20, 23.9]) assert.deepEqual(daylightAt(hours), { shift: 0, strength: 0.6 })
  const justAfterDawn = daylightAt(6.01)
  assert.ok(Math.abs(justAfterDawn.shift) < 0.1 && justAfterDawn.strength < 0.61)
})

test('it leans left in the morning, right in the evening, and is strongest at one', () => {
  assert.ok(daylightAt(9.5).shift < -13)
  assert.ok(daylightAt(16.5).shift > 13)
  const noon = daylightAt(13)
  assert.ok(Math.abs(noon.shift) < 1e-9)
  assert.equal(noon.strength, 1.25)
})

test('a glow keeps its colour and scales its alpha', () => {
  assert.equal(lit('hsl(208 88% 60% / 0.10)', 1.25), 'hsl(208 88% 60% / 0.125)')
  assert.equal(lit('rgb(11 11 12 / 0)', 1.25), 'rgb(11 11 12 / 0.000)')
})
