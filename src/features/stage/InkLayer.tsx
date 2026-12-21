import { type PointerEvent, useEffect, useMemo, useRef } from 'react'
import {
  encodeInk,
  INK_TOPIC,
  type InkLine,
  ink,
  inkGrowing,
  inkLightness,
  inkPackets,
  pictureBox,
} from '@/features/voice/ink'
import { voice } from '@/features/voice/session'
import { hueOf } from '@/lib/portrait/portrait'

type Props = {
  /** Whose screen this is. */
  screen: string
  /** The picture's shape (width over height). */
  aspect: number
  /** Me, in the call. */
  me: string | undefined
  /** My pen is on: the pointer draws. */
  pen: boolean
  colorOf: (userId: string) => string | undefined
  nameOf: (userId: string) => string
}

/** How often a line that is being drawn is sent on. */
const SEND_MS = 50
/** How often a pen that is down but not moving repeats where it is. */
const STILL_MS = 500
/** The pen has to move this far (px) for a new point. */
const STEP = 1.5
/** How long a name stays by the end of a line after the pen lifts: time to read it. */
const NAME_MS = 1600

/** As wide as the canvas gets, in real pixels, unless the picture itself is wider. */
const MOST_PIXELS = 4096

/** How long the ring around a single dot takes to open and go. */
const PING_MS = 650

/** A person's line: their own colour, turned up so it reads on any picture. */
const inkColor = (color: string | undefined, alpha = 1) => {
  const hue = hueOf(color ?? '')
  return `hsl(${hue} 92% ${inkLightness(hue)}% / ${alpha})`
}

/**
 * What people draw on a shared screen, over its picture (ink.ts): each line in its drawer's
 * colour, their name by the end of it while they draw, gone a few seconds after the pen lifts.
 * With my pen on, the pointer draws too, and the line is sent to the call as it grows.
 * The lines live in the picture's own space, so they sit on the same things for everyone,
 * whatever size each person watches at, in full screen as beside the chat.
 */
export function InkLayer({ screen, aspect, me, pen, colorOf, nameOf }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  // What the drawing loop reads: the newest of each, without restarting the loop.
  const live = useRef({ screen, aspect, me, colorOf, nameOf })
  live.current = { screen, aspect, me, colorOf, nameOf }

  // The loop runs only while there is a line on screen.
  useEffect(() => {
    const element = canvas.current
    const context = element?.getContext('2d')
    if (!element || !context) return
    const view = element.ownerDocument.defaultView ?? window
    let frame = 0
    const paint = () => {
      frame = 0
      const now = performance.now()
      const { screen, aspect, me, colorOf, nameOf } = live.current
      const width = element.clientWidth
      // A picture zoomed far in is much larger than the screen: its canvas stays a sane size.
      const ratio = Math.min(view.devicePixelRatio || 1, Math.max(1, MOST_PIXELS / Math.max(1, width)))
      const height = element.clientHeight
      if (element.width !== Math.round(width * ratio) || element.height !== Math.round(height * ratio)) {
        element.width = Math.round(width * ratio)
        element.height = Math.round(height * ratio)
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      context.clearRect(0, 0, width, height)
      const picture = pictureBox({ width, height }, aspect)
      const lines = ink.visible(now)
      // As thick as a marker on the picture: it grows with the picture, within reason.
      const thick = Math.min(5, Math.max(2.5, picture.width * 0.0034))
      const family = view.getComputedStyle(element).fontFamily
      // Each person's newest line carries their name; mine needs none.
      const newest = new Map<string, { line: InkLine; end: [number, number]; opacity: number }>()
      for (const { line, opacity } of lines) {
        if (line.on !== screen || picture.width === 0) continue
        const end = stroke(context, line, picture, thick, colorOf(line.by), opacity, now - line.born)
        if (!end || line.by === me) continue
        const known = newest.get(line.by)
        if (!known || known.line.touched <= line.touched) newest.set(line.by, { line, end, opacity })
      }
      // Whose line it is, by its end: while it is drawn, and for a moment after the pen lifts.
      for (const { line, end, opacity } of newest.values()) {
        const since = line.ended === null ? 0 : now - line.ended
        const shown = inkGrowing(line, now) ? 1 : Math.max(0, Math.min(1, 2 - (since / NAME_MS) * 2))
        if (shown > 0) tag(context, nameOf(line.by), end, picture, colorOf(line.by), shown * opacity, family)
      }
      if (ink.any()) frame = view.requestAnimationFrame(paint)
    }
    const wake = () => {
      if (!frame) frame = view.requestAnimationFrame(paint)
    }
    wake()
    const unsubscribe = ink.subscribe(wake)
    return () => {
      unsubscribe()
      if (frame) view.cancelAnimationFrame(frame)
    }
  }, [])

  // My pen: one line from the press to the lift.
  const drawing = useRef<{
    line: InkLine
    sent: number
    timer: ReturnType<typeof setInterval>
    last: [number, number]
  } | null>(null)
  const send = (last: boolean) => {
    const mine = drawing.current
    if (!mine) return
    const total = mine.line.points.length / 2
    const now = performance.now()
    if (!last && total === mine.sent) {
      // A pen held still says so now and then, or the line would be taken for an abandoned one.
      if (now - mine.line.touched < STILL_MS) return
      ink.keep(mine.line, now)
    }
    voice.sendData(inkPackets(mine.line, mine.sent, last).map(encodeInk), INK_TOPIC, last)
    mine.sent = total
  }
  const lift = () => {
    const mine = drawing.current
    if (!mine) return
    ink.finish(mine.line, performance.now())
    send(true)
    clearInterval(mine.timer)
    drawing.current = null
  }
  const press = (x: number, y: number, at: [number, number]) => {
    if (!me) return
    const line = ink.begin(me, screen, performance.now())
    ink.extend(line, x, y, performance.now())
    drawing.current = { line, sent: 0, timer: setInterval(() => send(false), SEND_MS), last: at }
  }
  /** A pointer's place in the picture (0 to 1 each way) and on the page. */
  const place = (event: { clientX: number; clientY: number }, element: HTMLCanvasElement) => {
    const box = element.getBoundingClientRect()
    const picture = pictureBox(box, aspect)
    return {
      x: (event.clientX - box.left - picture.x) / picture.width,
      y: (event.clientY - box.top - picture.y) / picture.height,
      at: [event.clientX, event.clientY] as [number, number],
    }
  }
  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0 || drawing.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const { x, y, at } = place(event, event.currentTarget)
    press(x, y, at)
  }
  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return
    // Every place the pointer passed since the last frame, where the browser tells.
    const moves = event.nativeEvent.getCoalescedEvents?.() ?? []
    for (const move of moves.length ? moves : [event.nativeEvent]) {
      const mine = drawing.current
      if (!mine) return
      const { x, y, at } = place(move, event.currentTarget)
      if (Math.hypot(at[0] - mine.last[0], at[1] - mine.last[1]) < STEP) continue
      mine.last = at
      if (ink.extend(mine.line, x, y, performance.now())) continue
      // The line is full: it ends here and the pen goes on in a new one.
      lift()
      press(x, y, at)
    }
  }
  // The pen put down, or the screen gone, in the middle of a line: the line ends.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `lift` reads refs only.
  useEffect(() => lift, [pen, screen])

  // The pointer over the picture is the pen's tip: a dot of my own colour.
  const cursor = useMemo(() => {
    const dot = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><circle cx="10" cy="10" r="4.5" fill="${inkColor(
      colorOf(me ?? ''),
    )}" stroke="rgb(0 0 0 / 0.55)" stroke-width="1.5"/></svg>`
    return `url("data:image/svg+xml,${encodeURIComponent(dot)}") 10 10, crosshair`
  }, [colorOf, me])

  return (
    <canvas
      ref={canvas}
      data-ink
      data-pen={pen ? '' : undefined}
      aria-hidden
      onPointerDown={pen ? onPointerDown : undefined}
      onPointerMove={pen ? onPointerMove : undefined}
      onPointerUp={pen ? lift : undefined}
      onPointerCancel={pen ? lift : undefined}
      // With the pen on, a double-click is two dots, not the way into full screen.
      onDoubleClick={pen ? (event) => event.stopPropagation() : undefined}
      className={`absolute inset-0 size-full touch-none ${pen ? '' : 'pointer-events-none'}`}
      style={pen ? { cursor } : undefined}
    />
  )
}

type Box = { x: number; y: number; width: number; height: number }

/** Draws one line; returns where it ends (px), or null when it has no point yet. */
function stroke(
  context: CanvasRenderingContext2D,
  line: InkLine,
  picture: Box,
  thick: number,
  color: string | undefined,
  opacity: number,
  /** How long ago it began (ms). */
  age: number,
): [number, number] | null {
  const at: [number, number][] = []
  for (let index = 0; index + 1 < line.points.length; index += 2) {
    const x = line.points[index] as number
    const y = line.points[index + 1] as number
    // A point that has not arrived is passed over: the line runs between its neighbours.
    if (Number.isNaN(x) || Number.isNaN(y)) continue
    at.push([picture.x + x * picture.width, picture.y + y * picture.height])
  }
  const first = at[0]
  const last = at[at.length - 1]
  if (!first || !last) return null
  // A press with no move is a dot: "here". A ring opens from it once, so that it is seen.
  if (at.length === 1) {
    context.save()
    context.globalAlpha = opacity
    context.beginPath()
    context.arc(first[0], first[1], thick * 1.5 + 1.25, 0, Math.PI * 2)
    context.fillStyle = 'rgb(0 0 0 / 0.5)'
    context.fill()
    context.beginPath()
    context.arc(first[0], first[1], thick * 1.5, 0, Math.PI * 2)
    context.fillStyle = inkColor(color)
    context.fill()
    const opened = age / PING_MS
    if (opened < 1) {
      context.globalAlpha = opacity * (1 - opened) * 0.9
      context.beginPath()
      context.arc(first[0], first[1], thick * (2 + 6 * (1 - (1 - opened) ** 3)), 0, Math.PI * 2)
      context.strokeStyle = inkColor(color)
      context.lineWidth = 1.5
      context.stroke()
    }
    context.restore()
    return first
  }
  const path = new Path2D()
  path.moveTo(first[0], first[1])
  // Through the middle of each step, so the corners between points are round.
  for (let index = 1; index < at.length - 1; index++) {
    const [x, y] = at[index] as [number, number]
    const [nextX, nextY] = at[index + 1] as [number, number]
    path.quadraticCurveTo(x, y, (x + nextX) / 2, (y + nextY) / 2)
  }
  path.lineTo(last[0], last[1])
  context.save()
  context.globalAlpha = opacity
  context.lineCap = 'round'
  context.lineJoin = 'round'
  // A dark edge first: the colour reads on a bright picture as on a dark one.
  context.strokeStyle = 'rgb(0 0 0 / 0.5)'
  context.lineWidth = thick + 2.5
  context.stroke(path)
  context.shadowColor = inkColor(color, 0.55)
  context.shadowBlur = thick * 2.4
  context.strokeStyle = inkColor(color)
  context.lineWidth = thick
  context.stroke(path)
  context.restore()
  return last
}

/** The drawer's name by the end of their line: a small tag in the line's colour. */
function tag(
  context: CanvasRenderingContext2D,
  name: string,
  [x, y]: [number, number],
  picture: Box,
  color: string | undefined,
  opacity: number,
  family: string,
) {
  if (!name) return
  context.save()
  context.globalAlpha = opacity
  context.font = `500 12px ${family}`
  context.textBaseline = 'middle'
  const letters = [...name]
  const text = letters.length > 18 ? `${letters.slice(0, 17).join('')}…` : name
  const width = Math.ceil(context.measureText(text).width) + 16
  const height = 22
  // Below and to the right of the pen's tip, and never outside the picture.
  const left = Math.min(Math.max(x + 10, picture.x + 4), picture.x + picture.width - width - 4)
  const top = Math.min(Math.max(y + 12, picture.y + 4), picture.y + picture.height - height - 4)
  context.fillStyle = inkColor(color)
  context.beginPath()
  context.roundRect(left, top, width, height, 8)
  context.fill()
  context.fillStyle = '#0b0b0c'
  context.fillText(text, left + 8, top + height / 2 + 0.5)
  context.restore()
}
