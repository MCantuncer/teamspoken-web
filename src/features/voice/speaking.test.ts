import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  SPEAKING_HOLD_MS,
  SPEAKING_LEVEL,
  SpeakingGate,
  STILL_SPEAKING_LEVEL,
  voiceLevel,
} from './speaking.ts'

test('the first loud reading lights the ring', () => {
  const gate = new SpeakingGate()
  assert.equal(gate.hear(0, 0), false)
  assert.equal(gate.hear(SPEAKING_LEVEL, 50), true)
})

test('room noise does not light it', () => {
  const gate = new SpeakingGate()
  for (let now = 0; now < 2000; now += 50) assert.equal(gate.hear(STILL_SPEAKING_LEVEL, now), false)
})

test('it stays through a gap between words and goes off after the last one', () => {
  const gate = new SpeakingGate()
  gate.hear(0.2, 0)
  assert.equal(gate.hear(0, SPEAKING_HOLD_MS - 50), true)
  assert.equal(gate.hear(0.2, SPEAKING_HOLD_MS), true)
  assert.equal(gate.hear(0, SPEAKING_HOLD_MS * 2 - 50), true)
  assert.equal(gate.hear(0, SPEAKING_HOLD_MS * 2), false)
})

test('the soft tail of a word keeps it on, but cannot start it again', () => {
  const gate = new SpeakingGate()
  gate.hear(0.2, 0)
  assert.equal(gate.hear(STILL_SPEAKING_LEVEL, 1000), true)
  assert.equal(gate.hear(0, 1000 + SPEAKING_HOLD_MS), false)
  assert.equal(gate.hear(STILL_SPEAKING_LEVEL, 1500), false)
})

test('the level is read from a received voice and from my own mic', () => {
  assert.equal(voiceLevel([{ type: 'codec' }, { type: 'inbound-rtp', audioLevel: 0.4 }]), 0.4)
  assert.equal(voiceLevel([{ type: 'outbound-rtp' }, { type: 'media-source', audioLevel: 0 }]), 0)
})

test('a browser that does not measure it says so', () => {
  assert.equal(voiceLevel([{ type: 'inbound-rtp' }]), undefined)
  assert.equal(voiceLevel([]), undefined)
})
