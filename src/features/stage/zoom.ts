/**
 * How close someone looks at a shared screen: plain arithmetic with no imports, so it runs in a
 * test as it is. ZoomView.tsx turns it into a picture larger than its box.
 *
 * `x` and `y` are the point of the picture in the middle of the box, 0 to 1 each way, and `scale`
 * is how many times larger than the box the picture is. It never leaves the box empty at an edge.
 */
export type Zoom = { scale: number; x: number; y: number }

/** The whole picture. */
export const WHOLE: Zoom = { scale: 1, x: 0.5, y: 0.5 }

/** As close as it goes: past this a screen is only larger pixels. */
export const CLOSEST = 4
/** The button always comes at least this much closer. */
const CLOSER = 2
/** Nearly whole is whole, so a pinch back out always ends there. */
const NEARLY_WHOLE = 1.02

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

function within({ scale, x, y }: Zoom): Zoom {
  if (!(scale >= NEARLY_WHOLE)) return WHOLE
  const closest = Math.min(scale, CLOSEST)
  const half = 0.5 / closest
  return { scale: closest, x: clamp(x, half, 1 - half), y: clamp(y, half, 1 - half) }
}

/** Closer or further by `factor`, with what is under the pointer (0 to 1 of the box) staying there. */
export function zoomAt(zoom: Zoom, factor: number, at: { x: number; y: number }): Zoom {
  const scale = clamp(zoom.scale * factor, 1, CLOSEST)
  const held = (center: number, pointer: number) =>
    center + (pointer - 0.5) / zoom.scale - (pointer - 0.5) / scale
  return within({ scale, x: held(zoom.x, at.x), y: held(zoom.y, at.y) })
}

/** The picture pushed along by a part of the box each way: right and down are positive. */
export function pan(zoom: Zoom, by: { x: number; y: number }): Zoom {
  return within({ ...zoom, x: zoom.x - by.x / zoom.scale, y: zoom.y - by.y / zoom.scale })
}

/**
 * What the button zooms to: the shared screen at its own size, where text is as large as it was
 * for the person sharing it.
 */
export function ownSize(pictureWidth: number, boxWidth: number): Zoom {
  const scale = boxWidth > 0 ? pictureWidth / boxWidth : CLOSER
  return within({ ...WHOLE, scale: Math.max(CLOSER, scale) })
}
