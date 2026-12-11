import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatDuration, recordingType } from './recorder.ts'

test('formats a length as minutes and seconds', () => {
  assert.equal(formatDuration(0), '0:00')
  assert.equal(formatDuration(7400), '0:07')
  assert.equal(formatDuration(102_000), '1:42')
  assert.equal(formatDuration(120_000), '2:00')
})

test('prefers Opus in WebM, then falls back to MP4', () => {
  assert.equal(
    recordingType(() => true),
    'audio/webm;codecs=opus',
  )
  assert.equal(
    recordingType((type) => type.startsWith('audio/mp4')),
    'audio/mp4;codecs=mp4a.40.2',
  )
  assert.equal(
    recordingType(() => false),
    undefined,
  )
})
