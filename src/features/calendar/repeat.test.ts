import assert from 'node:assert/strict'
import { test } from 'node:test'
import { everyLabel, ordinal } from './repeat.ts'

test('repeat labels read from the first meeting', () => {
  const tuesday = new Date(2026, 11, 15, 9)
  assert.equal(everyLabel('week', tuesday), 'Every week on Tuesday')
  assert.equal(everyLabel('2weeks', tuesday), 'Every 2 weeks on Tuesday')
  assert.equal(everyLabel('month', tuesday), 'Every month on the 15th')
  assert.equal(everyLabel('weekday', tuesday), 'Every weekday')
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 31].map(ordinal), [
    '1st',
    '2nd',
    '3rd',
    '4th',
    '11th',
    '12th',
    '13th',
    '21st',
    '22nd',
    '31st',
  ])
})
