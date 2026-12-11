/**
 * A shared screen in numbers, for the browser console: `teamspoken.screenStats()` where it is
 * shared, `teamspoken.watchStats()` where it is watched. The browser's own counters are read
 * twice, a second apart, so every rate is measured and not the browser's rounded guess, and a
 * sentence says what the numbers point at: a choppy stream loses its frames at the capture, at
 * the encoder, on the way, or at the viewer, and each of those is fixed somewhere else.
 */

/** One entry of an `RTCStatsReport`. */
export type Stat = { id: string; type: string; timestamp: number } & Record<string, unknown>

const number = (stat: Stat | undefined, key: string) => {
  const value = stat?.[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

const text = (stat: Stat | undefined, key: string) => {
  const value = stat?.[key]
  return typeof value === 'string' ? value : undefined
}

const flag = (stat: Stat | undefined, key: string) => {
  const value = stat?.[key]
  return typeof value === 'boolean' ? value : undefined
}

const round = (value: number | undefined, digits = 0) =>
  value === undefined ? undefined : Number(value.toFixed(digits))

/** How far a counter moved between the two reads of one entry, and over how many seconds. */
function moved(before: Stat | undefined, after: Stat, key: string) {
  const from = number(before, key)
  const to = number(after, key)
  const seconds = before ? (after.timestamp - before.timestamp) / 1000 : 0
  if (from === undefined || to === undefined || seconds <= 0) return undefined
  return { by: Math.max(0, to - from), seconds }
}

const perSecond = (before: Stat | undefined, after: Stat, key: string) => {
  const change = moved(before, after, key)
  return change && change.by / change.seconds
}

/** One counter's growth for each step of another: seconds of encoding for each frame, say. */
function perEach(before: Stat | undefined, after: Stat, total: string, count: string) {
  const sum = moved(before, after, total)
  const steps = moved(before, after, count)
  return sum && steps && steps.by > 0 ? sum.by / steps.by : undefined
}

const byId = (stats: Stat[]) => new Map(stats.map((stat) => [stat.id, stat]))

const sizeOf = (stat: Stat) => `${number(stat, 'frameWidth') ?? 0}x${number(stat, 'frameHeight') ?? 0}`

/** `video/H264` as the codec's name alone. */
const codecOf = (stats: Map<string, Stat>, stat: Stat) =>
  text(stats.get(text(stat, 'codecId') ?? ''), 'mimeType')?.replace('video/', '')

/** The pair of addresses the media travels over right now. */
function pathOf(stats: Stat[]) {
  const all = byId(stats)
  const transport = stats.find((stat) => stat.type === 'transport' && text(stat, 'selectedCandidatePairId'))
  const chosen = all.get(text(transport, 'selectedCandidatePairId') ?? '')
  return chosen ?? stats.find((stat) => stat.type === 'candidate-pair' && flag(stat, 'nominated'))
}

/** One layer of my share, as it left this device over the last second. */
export type LayerNumbers = {
  layer: string
  active: boolean
  size: string
  /** Frames a second that were encoded and sent. */
  fps: number
  kbps: number
  targetKbps: number
  /** Milliseconds the encoder spent on each frame. At 60 frames a second there are 16.7. */
  encodeMs?: number
  /** What holds this layer back right now: none, cpu, bandwidth or other. */
  limitedBy?: string
  /** How much of the share's life each limit has held it back for, such as `cpu 35%`. */
  limitedFor?: string
  codec?: string
  encoder?: string
  hardware?: boolean
  /** Packets the server did not get, as it reports back. */
  lostPct?: number
  /** Times in the second a whole new picture was asked for, which costs a burst of bits. */
  keyframesAsked: number
}

export type ShareNumbers = {
  /** Frames a second the browser took from the screen, window or tab. */
  capturedFps?: number
  /** What the browser believes this line can carry up, for everything it sends. */
  uplinkKbps?: number
  roundTripMs?: number
  /** Smallest up. */
  layers: LayerNumbers[]
}

const RID_ORDER = ['q', 'h', 'f']

function limitedFor(stat: Stat) {
  const durations = stat.qualityLimitationDurations
  if (!durations || typeof durations !== 'object') return undefined
  const entries = Object.entries(durations).filter(
    (entry): entry is [string, number] => typeof entry[1] === 'number',
  )
  const total = entries.reduce((sum, [, seconds]) => sum + seconds, 0)
  if (total <= 0) return undefined
  const held = entries.filter(([reason, seconds]) => reason !== 'none' && seconds / total >= 0.005)
  if (held.length === 0) return 'never'
  return held.map(([reason, seconds]) => `${reason} ${Math.round((seconds / total) * 100)}%`).join(', ')
}

/** My share between two reads of its sender's stats. */
export function shareNumbers(before: Stat[], after: Stat[]): ShareNumbers {
  const earlier = byId(before)
  const now = byId(after)
  const layers = after
    .filter((stat) => stat.type === 'outbound-rtp')
    .map((stat): LayerNumbers & { order: number } => {
      const previous = earlier.get(stat.id)
      const back = after.find(
        (other) => other.type === 'remote-inbound-rtp' && number(other, 'ssrc') === number(stat, 'ssrc'),
      )
      const lost = number(back, 'fractionLost')
      const encode = perEach(previous, stat, 'totalEncodeTime', 'framesEncoded')
      const rid = text(stat, 'rid')
      return {
        order: rid ? RID_ORDER.indexOf(rid) : 0,
        layer: rid ?? 'only',
        active: flag(stat, 'active') ?? true,
        size: sizeOf(stat),
        fps:
          round(perSecond(previous, stat, 'framesEncoded') ?? number(stat, 'framesPerSecond') ?? 0, 1) ?? 0,
        kbps: Math.round(((perSecond(previous, stat, 'bytesSent') ?? 0) * 8) / 1000),
        targetKbps: Math.round((number(stat, 'targetBitrate') ?? 0) / 1000),
        encodeMs: round(encode === undefined ? undefined : encode * 1000, 1),
        limitedBy: text(stat, 'qualityLimitationReason'),
        limitedFor: limitedFor(stat),
        codec: codecOf(now, stat),
        encoder: text(stat, 'encoderImplementation'),
        hardware: flag(stat, 'powerEfficientEncoder'),
        lostPct: round(lost === undefined ? undefined : lost * 100, 1),
        keyframesAsked: Math.round(
          (moved(previous, stat, 'pliCount')?.by ?? 0) + (moved(previous, stat, 'firCount')?.by ?? 0),
        ),
      }
    })
    .sort((a, b) => a.order - b.order)
    .map(({ order: _, ...layer }) => layer)
  const source = after.find((stat) => stat.type === 'media-source' && text(stat, 'kind') === 'video')
  const path = pathOf(after)
  const uplink = number(path, 'availableOutgoingBitrate')
  const roundTrip = number(path, 'currentRoundTripTime')
  return {
    capturedFps: round(
      source && (perSecond(earlier.get(source.id), source, 'frames') ?? number(source, 'framesPerSecond')),
      1,
    ),
    uplinkKbps: uplink === undefined ? undefined : Math.round(uplink / 1000),
    roundTripMs: roundTrip === undefined ? undefined : Math.round(roundTrip * 1000),
    layers,
  }
}

/** Under this share of what was asked for, a frame rate counts as held back. */
const SHORT = 0.75

/**
 * What my share's numbers point at, most likely cause first. `wantedFps` is the mode's frame
 * rate (60 in Smooth, 15 in Crisp).
 */
export function readShare({ capturedFps, uplinkKbps, layers }: ShareNumbers, wantedFps: number): string {
  const going = layers.filter((layer) => layer.active)
  if (going.length === 0) return 'Nothing is going out: nobody is watching this screen right now.'
  const notes: string[] = []
  const top = layers.at(-1)
  const largest = going.at(-1)
  if (top && largest && top !== largest)
    notes.push(
      `Only the ${largest.size} layer is going out: nobody is taking the top one (every viewer is on Light, on a phone, or is sent the smaller layer).`,
    )
  if (capturedFps !== undefined && capturedFps < wantedFps * SHORT)
    notes.push(
      `The browser is capturing ${capturedFps} frames a second of the ${wantedFps} asked for. A picture that stands still reads low too. If it is moving, this device is not handing the browser more: a game that uses the whole graphics card does that, and a cap on the game's frame rate frees it.`,
    )
  // "bandwidth" is the browser's word for too few bits, whoever set the limit: the line, or the
  // layer's own ceiling. With room to spare on the line it is the ceiling.
  const wanted = going.reduce((sum, layer) => sum + layer.targetKbps, 0)
  const roomy = uplinkKbps !== undefined && uplinkKbps > wanted * 1.15
  for (const layer of going) {
    if (layer.limitedBy === 'cpu')
      notes.push(
        `The ${layer.size} layer is held back by the encoder (${layer.encoder ?? 'unknown'}${layer.hardware ? ', hardware' : ', not hardware'}, ${layer.encodeMs ?? '?'} ms a frame): the device is too busy to encode more.`,
      )
    else if (layer.limitedBy === 'bandwidth')
      notes.push(
        roomy
          ? `The ${layer.size} layer is out of bits: ${layer.targetKbps} kbit/s is all it may use and this picture needs more, so the browser sends it smaller or drops frames. The upload is not the limit (${uplinkKbps} kbit/s can go up).`
          : `The ${layer.size} layer is held back by the upload: ${uplinkKbps ?? '?'} kbit/s can go up, and the share wants ${wanted}.`,
      )
    const reach = Math.min(wantedFps, capturedFps ?? wantedFps)
    if (layer === largest && layer.limitedBy !== 'cpu' && layer.fps < reach * SHORT)
      notes.push(
        `The encoder is sending ${layer.fps} frames a second of the ${capturedFps ?? '?'} captured: it is dropping frames to stay inside ${layer.targetKbps} kbit/s.`,
      )
    if ((layer.lostPct ?? 0) >= 2)
      notes.push(`${layer.lostPct}% of the ${layer.size} layer is lost on the way to the server.`)
  }
  if (notes.length > 0 && largest?.hardware === false)
    notes.push(
      `The encoder is software (${largest.encoder ?? 'unknown'}), so it shares the processor with whatever else is running, a game included.`,
    )
  if (notes.length === 0)
    return 'This side sends what it captures and nothing holds it back. If viewers see it choppy, run teamspoken.watchStats() where it is watched.'
  return notes.join(' ')
}

/** One shared screen as it arrived on this device over the last second. */
export type WatchNumbers = {
  size: string
  /** Frames a second that were decoded. */
  fps: number
  kbps: number
  codec?: string
  decoder?: string
  hardware?: boolean
  /** Milliseconds the decoder spent on each frame. */
  decodeMs?: number
  /** Frames a second that arrived and were thrown away, because the device could not show them in time. */
  droppedFps: number
  lostPct: number
  jitterMs?: number
  /** Milliseconds a frame waits in the buffer that evens out the network. */
  bufferMs?: number
  /** Times the picture has frozen since this stream started, and for how long in all. */
  freezes?: number
  frozenSeconds?: number
  /** Times in the second this device asked for a whole new picture, after losing too much. */
  keyframesAsked: number
}

/** A stream I watch between two reads of its receiver's stats, or null before its first report. */
export function watchNumbers(before: Stat[], after: Stat[]): WatchNumbers | null {
  const stat = after.find((entry) => entry.type === 'inbound-rtp' && text(entry, 'kind') !== 'audio')
  if (!stat) return null
  const previous = byId(before).get(stat.id)
  const received = moved(previous, stat, 'packetsReceived')?.by ?? 0
  const lost = moved(previous, stat, 'packetsLost')?.by ?? 0
  const decode = perEach(previous, stat, 'totalDecodeTime', 'framesDecoded')
  const buffer = perEach(previous, stat, 'jitterBufferDelay', 'jitterBufferEmittedCount')
  const jitter = number(stat, 'jitter')
  return {
    size: sizeOf(stat),
    fps: round(perSecond(previous, stat, 'framesDecoded') ?? number(stat, 'framesPerSecond') ?? 0, 1) ?? 0,
    kbps: Math.round(((perSecond(previous, stat, 'bytesReceived') ?? 0) * 8) / 1000),
    codec: codecOf(byId(after), stat),
    decoder: text(stat, 'decoderImplementation'),
    hardware: flag(stat, 'powerEfficientDecoder'),
    decodeMs: round(decode === undefined ? undefined : decode * 1000, 1),
    droppedFps: round(perSecond(previous, stat, 'framesDropped') ?? 0, 1) ?? 0,
    lostPct: round(received + lost > 0 ? (lost / (received + lost)) * 100 : 0, 1) ?? 0,
    jitterMs: jitter === undefined ? undefined : Math.round(jitter * 1000),
    bufferMs: buffer === undefined ? undefined : Math.round(buffer * 1000),
    freezes: number(stat, 'freezeCount'),
    frozenSeconds: round(number(stat, 'totalFreezesDuration'), 1),
    keyframesAsked: Math.round(
      (moved(previous, stat, 'pliCount')?.by ?? 0) + (moved(previous, stat, 'firCount')?.by ?? 0),
    ),
  }
}

/**
 * What a watched stream's numbers point at. `sharer` is the size of the picture its sharer has
 * (in pixels) and the most the fallback layer may have, when known. The arriving picture is not
 * compared with the sharer's own size: the top layer is often sent smaller than that on purpose
 * (a 1440p screen goes out as 1080p in Smooth), and that is not a fault.
 */
export function readWatch(
  numbers: WatchNumbers,
  sharer?: { pixels: number; fallbackPixels: number },
): string {
  if (numbers.fps <= 0)
    return 'No picture is arriving right now: it is out of sight, or the stream is paused.'
  const notes: string[] = []
  const [width = 0, height = 0] = numbers.size.split('x').map(Number)
  if (sharer && width * height <= sharer.fallbackPixels * 1.05 && sharer.pixels > sharer.fallbackPixels * 1.1)
    notes.push(
      `The ${numbers.size} picture arrives, which is the fallback layer's size and not the top one's: Light is chosen, the picture is small on this screen, this line cannot carry more, or the sharer's device is sending it smaller (their teamspoken.screenStats() says which).`,
    )
  if (numbers.lostPct >= 2) notes.push(`${numbers.lostPct}% of the packets are lost on the way here.`)
  if (numbers.droppedFps >= Math.max(1, numbers.fps * 0.1))
    notes.push(
      `This device throws away ${numbers.droppedFps} frames a second after they arrive: its decoder (${numbers.decoder ?? 'unknown'}${numbers.hardware ? ', hardware' : ', not hardware'}) or its screen is not keeping up.`,
    )
  if (notes.length === 0)
    return `Nothing is lost on this side: ${numbers.fps} frames a second arrive and are shown. If that is too few, they are missing before they get here: run teamspoken.screenStats() where the screen is shared.`
  return notes.join(' ')
}
