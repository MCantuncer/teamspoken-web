import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  decodeInk,
  encodeInk,
  FADE_MS,
  HOLD_MS,
  Ink,
  type InkLine,
  inkGrowing,
  inkLightness,
  inkOpacity,
  inkPackets,
  LINES_EACH,
  MAX_POINTS,
  pictureBox,
  STALE_MS,
} from './ink.ts'

const text = (value: unknown) => new TextEncoder().encode(JSON.stringify(value))

/** A line of `count` points along a diagonal, drawn by `by` in `store`. */
function drawn(store: Ink, count: number, by = 'me', on = 'leo') {
  const line = store.begin(by, on, 0)
  for (let index = 0; index < count; index++) store.extend(line, index / 1000, index / 2000, index)
  return line
}

/** Sends every packet of `line` from one store to another, except those `lost` (by position). */
function carry(line: InkLine, to: Ink, { from = 0, last = true, lost = [] as number[], now = 0 } = {}) {
  inkPackets(line, from, last).forEach((packet, index) => {
    if (!lost.includes(index)) to.receive(line.by, encodeInk(packet), now)
  })
}

test('a line arrives as it was drawn, to a ten-thousandth of the picture', () => {
  const mine = new Ink()
  const theirs = new Ink()
  const line = drawn(mine, 150)
  carry(line, theirs)
  const got = theirs.visible(0)[0]?.line
  assert.ok(got)
  assert.equal(got.points.length, 300)
  assert.equal(got.by, 'me')
  assert.equal(got.on, 'leo')
  line.points.forEach((value, index) => {
    assert.ok(Math.abs(value - (got.points[index] as number)) <= 0.00005 + 1e-9)
  })
  assert.notEqual(got.ended, null)
})

test('each packet stays small enough to travel without delivery checks', () => {
  const line = drawn(new Ink(), MAX_POINTS)
  for (const packet of inkPackets(line, 0, true)) assert.ok(encodeInk(packet).byteLength <= 1300)
})

test('a lost packet leaves no gap once the next one arrives', () => {
  const mine = new Ink()
  const theirs = new Ink()
  const line = mine.begin('me', 'leo', 0)
  // The pen moves five points between sends; the second send is lost.
  for (let send = 0; send < 4; send++) {
    const from = line.points.length / 2
    for (let index = 0; index < 5; index++) mine.extend(line, (from + index) / 100, 0.5, send)
    carry(line, theirs, { from, last: false, lost: send === 1 ? [0] : [] })
  }
  const got = theirs.visible(4)[0]?.line
  assert.ok(got)
  assert.equal(got.points.length, 40)
  assert.ok(got.points.every((value) => !Number.isNaN(value)))
})

test('a line holds, then fades, then is gone', () => {
  const store = new Ink()
  const line = drawn(store, 10)
  assert.equal(inkOpacity(line, 500), 1)
  assert.equal(inkGrowing(line, 500), true)
  store.finish(line, 1000)
  assert.equal(inkGrowing(line, 1001), false)
  assert.equal(inkOpacity(line, 1000 + HOLD_MS), 1)
  assert.equal(inkOpacity(line, 1000 + HOLD_MS + FADE_MS / 2), 0.5)
  assert.equal(store.visible(1000 + HOLD_MS + FADE_MS / 2).length, 1)
  assert.equal(store.visible(1000 + HOLD_MS + FADE_MS).length, 0)
  assert.equal(store.any(), false)
})

test('what one person draws in several strokes stays whole and goes together', () => {
  const store = new Ink()
  const first = drawn(store, 5)
  store.finish(first, 0)
  // Their second stroke begins two seconds later and takes a second.
  const second = store.begin('me', 'leo', 2000)
  store.extend(second, 0.5, 0.5, 2000)
  // The first would have gone by now, by itself: it stays while the pen is down.
  assert.deepEqual(
    store.visible(HOLD_MS + FADE_MS).map((each) => each.opacity),
    [1, 1],
  )
  store.finish(second, 3200)
  assert.deepEqual(
    store.visible(3200 + HOLD_MS + FADE_MS / 2).map((each) => each.opacity),
    [0.5, 0.5],
  )
  assert.equal(store.visible(3200 + HOLD_MS + FADE_MS).length, 0)
  // Someone else's line, and a line on another screen, keep their own time.
  const mine = drawn(store, 5, 'me', 'leo')
  const sams = drawn(store, 5, 'sam', 'leo')
  const elsewhere = drawn(store, 5, 'me', 'maya')
  store.finish(sams, 10_000)
  store.finish(elsewhere, 10_000)
  store.extend(mine, 0.5, 0.5, 10_000 + HOLD_MS + FADE_MS)
  const left = store.visible(10_000 + HOLD_MS + FADE_MS).map((each) => each.line)
  assert.deepEqual(left, [mine])
})

test('a line whose end never arrives ends by itself', () => {
  const mine = new Ink()
  const theirs = new Ink()
  carry(drawn(mine, 10), theirs, { last: false })
  const got = theirs.visible(0)[0]?.line
  assert.ok(got)
  assert.equal(got.ended, null)
  assert.equal(inkGrowing(got, STALE_MS + 1), false)
  assert.equal(inkOpacity(got, STALE_MS + HOLD_MS), 1)
  assert.equal(theirs.visible(STALE_MS + HOLD_MS + FADE_MS).length, 0)
})

test('a pen held still keeps its line', () => {
  const mine = new Ink()
  const theirs = new Ink()
  const line = drawn(mine, 10)
  carry(line, theirs, { last: false })
  // Every half second the still pen repeats its last points.
  for (let now = 500; now <= 6000; now += 500) {
    mine.keep(line, now)
    carry(line, theirs, { from: 10, last: false, now })
  }
  assert.deepEqual(
    theirs.visible(6000).map((each) => each.opacity),
    [1],
  )
  assert.equal(theirs.visible(6000)[0]?.line.points.length, 20)
  assert.equal(inkGrowing(line, 6000), true)
  // It is still the line that began at the start: a dot's ring opens once, not at every repeat.
  assert.equal(line.born, 0)
  assert.equal(theirs.visible(6000)[0]?.line.born, 0)
})

test('a late packet does not bring a finished line back', () => {
  const mine = new Ink()
  const theirs = new Ink()
  const line = drawn(mine, 10)
  carry(line, theirs)
  assert.equal(theirs.visible(HOLD_MS + FADE_MS).length, 0)
  carry(line, theirs, { last: false, now: HOLD_MS + FADE_MS + 1 })
  assert.equal(theirs.any(), false)
})

test('one person has only so many lines on screen', () => {
  const mine = new Ink()
  const theirs = new Ink()
  for (let index = 0; index < LINES_EACH + 4; index++) carry(drawn(mine, 3), theirs, { now: index })
  assert.equal(theirs.visible(LINES_EACH + 4).length, LINES_EACH)
})

test('a flood of lines is not remembered without end', () => {
  const theirs = new Ink()
  // Someone sends two thousand one-point lines and nobody looks at the screen meanwhile.
  for (let index = 0; index < 2000; index++) {
    theirs.receive('maya', text({ s: `flood${index}`, on: 'leo', i: 0, p: [1, 1], n: 1 }), index)
  }
  const kept = theirs as unknown as { lines: Map<string, unknown>; gone: Map<string, unknown> }
  assert.equal(kept.lines.size, LINES_EACH)
  assert.ok(kept.gone.size <= 512)
})

test('a full line takes no more points', () => {
  const store = new Ink()
  const line = drawn(store, MAX_POINTS)
  assert.equal(store.extend(line, 0.5, 0.5, 0), false)
  assert.equal(line.points.length, MAX_POINTS * 2)
})

test('points outside the picture are held at its edge', () => {
  const store = new Ink()
  const line = store.begin('me', 'leo', 0)
  store.extend(line, -0.2, 1.4, 0)
  assert.deepEqual(line.points, [0, 1])
})

test('packets that are not in order are ignored', () => {
  const ok = { s: 'a1', on: 'leo', i: 0, p: [0, 0, 10000, 10000] }
  assert.deepEqual(decodeInk(text(ok)), ok)
  for (const bad of [
    'not json',
    null,
    [],
    { ...ok, s: '' },
    { ...ok, s: 'x'.repeat(25) },
    { ...ok, on: 7 },
    { ...ok, i: -1 },
    { ...ok, i: 1.5 },
    { ...ok, i: MAX_POINTS },
    { ...ok, p: [1, 2, 3] },
    { ...ok, p: [1, 10001] },
    { ...ok, p: [1, '2'] },
    { ...ok, p: [1, Number.NaN] },
    { ...ok, p: new Array(130).fill(1) },
    { ...ok, n: -1 },
    { ...ok, n: 'all' },
  ])
    assert.equal(decodeInk(typeof bad === 'string' ? new TextEncoder().encode(bad) : text(bad)), null)
  assert.equal(decodeInk(new Uint8Array(4096)), null)
  const store = new Ink()
  store.receive('sam', new TextEncoder().encode('{"s":'), 0)
  assert.equal(store.any(), false)
})

test('the store says when the first line appears and the last one goes', () => {
  const store = new Ink()
  let told = 0
  store.subscribe(() => told++)
  const first = drawn(store, 3)
  drawn(store, 3)
  assert.equal(told, 1)
  store.finish(first, 0)
  store.visible(HOLD_MS + FADE_MS)
  assert.equal(told, 1)
  store.clear()
  assert.equal(told, 2)
  store.visible(0)
  assert.equal(told, 2)
})

test('the picture is found in its box', () => {
  assert.deepEqual(pictureBox({ width: 1600, height: 900 }, 16 / 9), { x: 0, y: 0, width: 1600, height: 900 })
  // A wide monitor in full screen: black at the sides.
  assert.deepEqual(pictureBox({ width: 2560, height: 1080 }, 16 / 9), {
    x: 320,
    y: 0,
    width: 1920,
    height: 1080,
  })
  // A tall box: black above and below.
  assert.deepEqual(pictureBox({ width: 800, height: 900 }, 16 / 9), { x: 0, y: 225, width: 800, height: 450 })
  assert.deepEqual(pictureBox({ width: 0, height: 0 }, 16 / 9), { x: 0, y: 0, width: 0, height: 0 })
})

test('a name in dark reads on a tag of any hue', () => {
  const channel = (value: number) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
  const luminance = (r: number, g: number, b: number) =>
    0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
  // hsl(hue 92% lightness) as red, green and blue, 0 to 1.
  const rgb = (hue: number, lightness: number): [number, number, number] => {
    const l = lightness / 100
    const a = 0.92 * Math.min(l, 1 - l)
    const part = (n: number) => {
      const k = (n + hue / 30) % 12
      return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    }
    return [part(0), part(8), part(4)]
  }
  const text = luminance(11 / 255, 11 / 255, 12 / 255)
  for (let hue = 0; hue < 360; hue++) {
    const contrast = (luminance(...rgb(hue, inkLightness(hue))) + 0.05) / (text + 0.05)
    assert.ok(contrast >= 4.5, `hue ${hue}: ${contrast.toFixed(2)}`)
  }
})
