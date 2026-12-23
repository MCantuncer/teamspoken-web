import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  AHEAD_MS,
  EarlyRing,
  SPEAKING_HOLD_MS,
  SPEAKING_LEVEL,
  SpeakingGate,
  STILL_SPEAKING_LEVEL,
  soundsVoiced,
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

const RATE = 48_000
const sound = (at: (second: number, index: number) => number) =>
  Float32Array.from({ length: 1024 }, (_, index) => at(index / RATE, index))
/** Noise that is the same on every run. */
const noise = (index: number) => {
  const x = Math.sin(index * 127.1 + 311.7) * 43758.5453
  return (x - Math.floor(x)) * 2 - 1
}
const voice = (pitch: number) => (t: number) =>
  0.2 * Math.sin(2 * Math.PI * pitch * t) + 0.1 * Math.sin(4 * Math.PI * pitch * t + 1)

test('voices, low and high, sound voiced', () => {
  for (const pitch of [100, 130, 200, 300])
    assert.equal(soundsVoiced(sound(voice(pitch)), RATE), true, `${pitch} Hz`)
})

test('noise, a click and silence do not', () => {
  assert.equal(
    soundsVoiced(
      sound((_, i) => 0.2 * noise(i)),
      RATE,
    ),
    false,
  )
  assert.equal(
    soundsVoiced(
      sound((t, i) => 0.5 * noise(i) * Math.exp(-t * 400)),
      RATE,
    ),
    false,
  )
  assert.equal(
    soundsVoiced(
      sound(() => 0),
      RATE,
    ),
    false,
  )
})

test('my ring lights before the filter and stays when the filter agrees', () => {
  const ring = new EarlyRing()
  assert.equal(
    ring.hear(0.2, () => true, false, 0),
    true,
  )
  assert.equal(
    ring.hear(0, () => false, false, 100),
    true,
  )
  assert.equal(
    ring.hear(0.2, () => true, true, 120),
    true,
  )
  assert.equal(
    ring.hear(0, () => false, false, 700),
    false,
  )
})

test('a sound the filter takes out ends the ring until the mic has been quiet', () => {
  const ring = new EarlyRing()
  ring.hear(0.2, () => true, false, 0)
  assert.equal(
    ring.hear(0.2, () => true, false, AHEAD_MS),
    false,
  )
  assert.equal(
    ring.hear(0.2, () => true, false, AHEAD_MS + 500),
    false,
  )
  ring.hear(0, () => false, false, 1000)
  assert.equal(
    ring.hear(0.2, () => true, false, 1100),
    true,
  )
})

test('a key press never lights my ring', () => {
  const ring = new EarlyRing()
  assert.equal(
    ring.hear(0.9, () => false, false, 0),
    false,
  )
})
