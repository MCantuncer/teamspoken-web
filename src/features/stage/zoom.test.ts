import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CLOSEST, ownSize, pan, WHOLE, type Zoom, zoomAt } from './zoom.ts'

/** The point of the picture that is at a place of the box. */
const under = (zoom: Zoom, at: { x: number; y: number }) => ({
  x: zoom.x + (at.x - 0.5) / zoom.scale,
  y: zoom.y + (at.y - 0.5) / zoom.scale,
})

test('zooming keeps what is under the pointer under the pointer', () => {
  const at = { x: 0.3, y: 0.7 }
  const once = zoomAt(WHOLE, 1.5, at)
  const twice = zoomAt(once, 1.4, at)
  for (const zoom of [once, twice]) {
    assert.ok(Math.abs(under(zoom, at).x - at.x) < 1e-9)
    assert.ok(Math.abs(under(zoom, at).y - at.y) < 1e-9)
  }
})

test('the picture always fills the box, however far it is pushed', () => {
  const close = zoomAt(WHOLE, 2, { x: 0.5, y: 0.5 })
  assert.deepEqual(pan(close, { x: 9, y: 9 }), { scale: 2, x: 0.25, y: 0.25 })
  assert.deepEqual(pan(close, { x: -9, y: -9 }), { scale: 2, x: 0.75, y: 0.75 })
  // Pushed by a tenth of the box to the right, it shows what is a twentieth of it to the left.
  assert.ok(Math.abs(pan(close, { x: 0.1, y: 0 }).x - 0.45) < 1e-9)
})

test('zooming back out ends at the whole picture, and in at the closest', () => {
  const corner = zoomAt(WHOLE, 3, { x: 0, y: 1 })
  assert.deepEqual(zoomAt(corner, 0.1, { x: 0.9, y: 0.2 }), WHOLE)
  assert.deepEqual(zoomAt(corner, 0.337, { x: 0.9, y: 0.2 }), WHOLE)
  assert.equal(zoomAt(corner, 100, { x: 0, y: 1 }).scale, CLOSEST)
  assert.deepEqual(pan(WHOLE, { x: 0.4, y: 0.4 }), WHOLE)
})

test('the button shows an ultrawide screen at its own size, and any screen closer', () => {
  assert.equal(ownSize(3440, 1200).scale, 3440 / 1200)
  assert.equal(ownSize(1920, 1200).scale, 2)
  assert.equal(ownSize(3840, 600).scale, CLOSEST)
  assert.equal(ownSize(1920, 0).scale, 2)
})
