import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fitWithin } from './shrink.ts'

test('keeps an image that already fits', () => {
  assert.deepEqual(fitWithin(1200, 800), { width: 1200, height: 800 })
})

test('scales the longest side down to the limit', () => {
  assert.deepEqual(fitWithin(4032, 3024), { width: 2048, height: 1536 })
  assert.deepEqual(fitWithin(1000, 6000), { width: 341, height: 2048 })
})

test('never gives a side of zero', () => {
  assert.deepEqual(fitWithin(10000, 2), { width: 2048, height: 1 })
})
