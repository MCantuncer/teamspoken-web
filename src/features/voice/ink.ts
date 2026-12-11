/**
 * Lines drawn over a shared screen, for everyone in the call. A line is a run of points in the
 * picture's own space (0 to 1 across and down, whatever size each person sees it at). It travels
 * while it grows, and it is gone a few seconds after its drawer's pen last lifted: what someone
 * draws in several strokes (an arrow, a word) stays whole while they draw and goes together.
 * Nothing is kept, so there is nothing to clear, and nobody arrives to old lines.
 *
 * On the wire a line is a series of small packets on the call's data channel (LiveKit data
 * packets, topic `ink`). While the pen is down they are sent without delivery checks, each
 * repeating the points just before its own, so a lost packet leaves no gap once the next arrives.
 * The last one, which says the line has ended, is sent reliably.
 */

export const INK_TOPIC = 'ink'
/** How long a drawing stays as it is after the pen last lifted, then how long it takes to go. */
export const HOLD_MS = 2600
export const FADE_MS = 500
/** A line whose end never arrived (its sender left the call) ends by itself after this long. */
export const STALE_MS = 1500
/** Coordinates travel as whole numbers on this grid: a ten-thousandth of the picture each way. */
const GRID = 10000
/** A line this long ends, and the pen goes on in a new one. */
export const MAX_POINTS = 1500
/** One packet's points: about 700 bytes, well under the 1300 an unchecked packet may be. */
const PACKET_POINTS = 64
/** How many earlier points each packet repeats. */
const OVERLAP = 12
/** Lines one person may have on screen at once (a word is many); a newer one pushes their oldest out. */
export const LINES_EACH = 24
/** Anything larger than this was not written by this app. */
const MAX_BYTES = 2048
/** How long a finished line's name is remembered, so that a late packet does not bring it back. */
const GONE_MS = 10_000
/** How many such names are remembered at most; the oldest is forgotten first. */
const GONE_MOST = 512

export type InkLine = {
  /** Unique among its drawer's lines. */
  id: string
  /** Who draws it (their identity in the call). */
  by: string
  /** Whose screen it is drawn on. */
  on: string
  /** x, y, x, y… each 0 to 1. `NaN` where a point has not arrived. */
  points: number[]
  /** When the line began, on this device's clock. */
  born: number
  /** When the pen lifted, on this device's clock; null while it is down. */
  ended: number | null
  /** When a point last arrived. */
  touched: number
}

type Packet = {
  /** The line's id. */
  s: string
  /** Whose screen. */
  on: string
  /** The index of this packet's first point. */
  i: number
  /** The points, on the grid: x, y, x, y… */
  p: number[]
  /** Only in a line's last packet: how many points it has in all. */
  n?: number
}

const encoder = new TextEncoder()
const decoder = new TextDecoder()

export function encodeInk(packet: Packet): Uint8Array<ArrayBuffer> {
  return encoder.encode(JSON.stringify(packet))
}

const isCount = (value: unknown, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max
const isName = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= max

/** A packet from someone else in the call: read with care, and null unless every part is in order. */
export function decodeInk(bytes: Uint8Array): Packet | null {
  if (bytes.byteLength > MAX_BYTES) return null
  let data: unknown
  try {
    data = JSON.parse(decoder.decode(bytes))
  } catch {
    return null
  }
  if (!data || typeof data !== 'object') return null
  const { s, on, i, p, n } = data as Record<string, unknown>
  if (!isName(s, 24) || !isName(on, 128) || !isCount(i, MAX_POINTS)) return null
  if (!Array.isArray(p) || p.length % 2 !== 0 || p.length > PACKET_POINTS * 2) return null
  if (!p.every((value) => isCount(value, GRID))) return null
  if (i + p.length / 2 > MAX_POINTS) return null
  if (n !== undefined && !isCount(n, MAX_POINTS)) return null
  return { s, on, i, p: p as number[], ...(n === undefined ? {} : { n }) }
}

/** The packets that carry a line's points from `from` on (with the overlap before them). */
export function inkPackets(line: InkLine, from: number, last: boolean): Packet[] {
  const total = line.points.length / 2
  const packets: Packet[] = []
  let start = Math.max(0, from - OVERLAP)
  do {
    const end = Math.min(total, start + PACKET_POINTS)
    const p = line.points.slice(start * 2, end * 2).map((value) => Math.round(value * GRID))
    const final = last && end === total
    packets.push({ s: line.id, on: line.on, i: start, p, ...(final ? { n: total } : {}) })
    start = end
  } while (start < total)
  return packets
}

/** When a line's pen lifted, as far as this device knows; null while it is down. */
function endOf(line: InkLine, now: number): number | null {
  return line.ended ?? (now - line.touched > STALE_MS ? line.touched + STALE_MS : null)
}

/** How solid a drawing is `since` ms after its pen last lifted: 1 while held, down to 0 as it goes. */
function fade(since: number): number {
  const fading = since - HOLD_MS
  return fading <= 0 ? 1 : Math.max(0, 1 - fading / FADE_MS)
}

/** How solid a line would be at `now` by itself (the store holds it longer while its drawer draws on). */
export function inkOpacity(line: InkLine, now: number): number {
  const ended = endOf(line, now)
  return ended === null ? 1 : fade(now - ended)
}

/** Whether the pen is still down on this line, as far as this device knows. */
export function inkGrowing(line: InkLine, now: number): boolean {
  return line.ended === null && now - line.touched <= STALE_MS
}

/**
 * Where the picture sits in its box. Beside the chat the box has the picture's own shape; in full
 * screen the picture is centred with black beside or above it.
 */
export function pictureBox(box: { width: number; height: number }, aspect: number) {
  if (box.width <= 0 || box.height <= 0 || !(aspect > 0)) return { x: 0, y: 0, width: 0, height: 0 }
  if (box.width / box.height > aspect) {
    const width = box.height * aspect
    return { x: (box.width - width) / 2, y: 0, width, height: box.height }
  }
  const height = box.width / aspect
  return { x: 0, y: (box.height - height) / 2, width: box.width, height }
}

/**
 * How light a line of this hue is drawn (per cent). Lines are bright so that they read on any
 * picture, and blues are lifted further: at one lightness they are the darkest hues by far, and
 * the drawer's name is written in dark on a tag of the line's colour.
 */
export function inkLightness(hue: number): number {
  return 66 + 10 * Math.max(0, 1 - Math.abs(hue - 245) / 50)
}

const clamp = (value: number) => Math.min(1, Math.max(0, value))

/** Every line on screen in this call, mine and other people's. */
export class Ink {
  private lines = new Map<string, InkLine>()
  private gone = new Map<string, number>()
  private listeners = new Set<() => void>()
  /** My lines are numbered from a start of this page's own, so a reload never reuses a name. */
  private session = `${Math.random().toString(36).slice(2, 8)}-`
  private count = 0

  /** Told when the first line appears and when the last one has gone, not for every point. */
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  /** Whether there is anything to draw. */
  any = () => this.lines.size > 0

  private changed() {
    for (const listener of this.listeners) listener()
  }

  private key(by: string, id: string) {
    return `${by}/${id}`
  }

  private add(line: InkLine) {
    // One person's lines are few: a newer one pushes their oldest out.
    const theirs = [...this.lines.values()].filter((each) => each.by === line.by)
    if (theirs.length >= LINES_EACH) {
      const oldest = theirs.reduce((a, b) => (a.touched <= b.touched ? a : b))
      this.drop(oldest, line.touched)
    }
    const first = this.lines.size === 0
    this.lines.set(this.key(line.by, line.id), line)
    if (first) this.changed()
  }

  private drop(line: InkLine, now: number) {
    const key = this.key(line.by, line.id)
    this.lines.delete(key)
    this.gone.set(key, now)
    if (this.gone.size > GONE_MOST) {
      for (const oldest of this.gone.keys()) {
        this.gone.delete(oldest)
        break
      }
    }
  }

  /** My pen goes down on `on`'s screen. */
  begin(by: string, on: string, now: number): InkLine {
    const line: InkLine = {
      id: `${this.session}${(this.count++).toString(36)}`,
      by,
      on,
      points: [],
      born: now,
      ended: null,
      touched: now,
    }
    this.add(line)
    return line
  }

  /** My pen moves. False when the line is full: end it and begin another. */
  extend(line: InkLine, x: number, y: number, now: number): boolean {
    if (line.points.length / 2 >= MAX_POINTS) return false
    line.points.push(clamp(x), clamp(y))
    line.touched = now
    return true
  }

  /** My pen is still down, and still: the line is not to be taken for one whose drawer has gone. */
  keep(line: InkLine, now: number) {
    line.touched = now
  }

  /** My pen lifts. */
  finish(line: InkLine, now: number) {
    line.ended ??= now
  }

  /** A packet from `by`, who is someone else in the call. */
  receive(by: string, bytes: Uint8Array, now: number) {
    const packet = decodeInk(bytes)
    if (!packet) return
    const key = this.key(by, packet.s)
    if (this.gone.has(key)) return
    let line = this.lines.get(key)
    if (!line) {
      line = { id: packet.s, by, on: packet.on, points: [], born: now, ended: null, touched: now }
      this.add(line)
    }
    if (line.ended !== null && packet.n === undefined) return
    const { points } = line
    while (points.length < packet.i * 2) points.push(Number.NaN)
    for (let index = 0; index < packet.p.length; index++) {
      points[packet.i * 2 + index] = (packet.p[index] as number) / GRID
    }
    line.touched = now
    if (packet.n !== undefined) {
      points.length = Math.min(points.length, packet.n * 2)
      line.ended ??= now
    }
  }

  /**
   * The lines to draw at `now`, and how solid each is. One person's lines on a screen go together,
   * a few seconds after their pen last lifted: while they draw, all of theirs stay. Lines that
   * have gone are let go of here.
   */
  visible(now: number): { line: InkLine; opacity: number }[] {
    const before = this.lines.size
    // For each drawer and screen: when their pen last lifted, or null while it is down.
    const lifted = new Map<string, number | null>()
    const group = (line: InkLine) => `${line.by}/${line.on}`
    for (const line of this.lines.values()) {
      const ended = endOf(line, now)
      const known = lifted.get(group(line))
      lifted.set(group(line), ended === null || known === null ? null : Math.max(known ?? 0, ended))
    }
    const shown: { line: InkLine; opacity: number }[] = []
    for (const line of [...this.lines.values()]) {
      const at = lifted.get(group(line)) ?? null
      const opacity = at === null ? 1 : fade(now - at)
      if (opacity <= 0) this.drop(line, now)
      else shown.push({ line, opacity })
    }
    for (const [key, at] of this.gone) if (now - at > GONE_MS) this.gone.delete(key)
    if (before > 0 && this.lines.size === 0) this.changed()
    return shown
  }

  /** The call is over. */
  clear() {
    const had = this.lines.size > 0
    this.lines.clear()
    this.gone.clear()
    if (had) this.changed()
  }
}

export const ink = new Ink()
