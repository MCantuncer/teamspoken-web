import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readShare, readWatch, type Stat, shareNumbers, watchNumbers } from './streamNumbers.ts'

type Entry = Record<string, unknown> & { id: string; type: string }

/** Two reads of one sender or receiver, a second apart: `counters` are what grew in between. */
function reads(entries: Entry[]): [Stat[], Stat[]] {
  const at = (timestamp: number, grown: boolean) =>
    entries.map(({ counters, ...entry }) => {
      const grows = (counters ?? {}) as Record<string, number>
      const values = Object.fromEntries(
        Object.entries(grows).map(([key, by]) => [key, grown ? 1000 + by : 1000]),
      )
      return { ...entry, ...values, timestamp }
    })
  return [at(5000, false), at(6000, true)]
}

const layer = (rid: string, fields: Record<string, unknown>, counters: Record<string, number>) => ({
  id: `out-${rid}`,
  type: 'outbound-rtp',
  rid,
  codecId: 'codec',
  ...fields,
  counters,
})

const H264 = { id: 'codec', type: 'codec', mimeType: 'video/H264' }

/** A Smooth share of a game, both layers watched, nothing in its way. */
const HEALTHY: Entry[] = [
  H264,
  { id: 'source', type: 'media-source', kind: 'video', counters: { frames: 60 } },
  { id: 'transport', type: 'transport', selectedCandidatePairId: 'pair' },
  { id: 'pair', type: 'candidate-pair', availableOutgoingBitrate: 12_000_000, currentRoundTripTime: 0.042 },
  layer(
    'h',
    {
      active: true,
      frameWidth: 1920,
      frameHeight: 1080,
      targetBitrate: 8_000_000,
      qualityLimitationReason: 'none',
      qualityLimitationDurations: { none: 600, cpu: 0, bandwidth: 0, other: 0 },
      encoderImplementation: 'MediaFoundationVideoEncodeAccelerator',
      powerEfficientEncoder: true,
      ssrc: 2,
    },
    { framesEncoded: 60, bytesSent: 1_000_000, totalEncodeTime: 0.3 },
  ),
  layer(
    'q',
    {
      active: true,
      frameWidth: 1280,
      frameHeight: 720,
      targetBitrate: 1_500_000,
      qualityLimitationReason: 'none',
      ssrc: 1,
    },
    { framesEncoded: 30, bytesSent: 187_500, totalEncodeTime: 0.09 },
  ),
  { id: 'back', type: 'remote-inbound-rtp', ssrc: 2, fractionLost: 0.004 },
]

test('a share is measured over the second between two reads, smallest layer first', () => {
  const share = shareNumbers(...reads(HEALTHY))
  assert.equal(share.capturedFps, 60)
  assert.equal(share.uplinkKbps, 12_000)
  assert.equal(share.roundTripMs, 42)
  assert.deepEqual(
    share.layers.map(({ layer, size, fps, kbps, targetKbps, encodeMs }) => ({
      layer,
      size,
      fps,
      kbps,
      targetKbps,
      encodeMs,
    })),
    [
      { layer: 'q', size: '1280x720', fps: 30, kbps: 1500, targetKbps: 1500, encodeMs: 3 },
      { layer: 'h', size: '1920x1080', fps: 60, kbps: 8000, targetKbps: 8000, encodeMs: 5 },
    ],
  )
  const top = share.layers[1]
  assert.equal(top?.codec, 'H264')
  assert.equal(top?.hardware, true)
  assert.equal(top?.limitedFor, 'never')
  assert.equal(top?.lostPct, 0.4)
})

test('a share with nothing in its way says so, and points at the viewer', () => {
  assert.match(readShare(shareNumbers(...reads(HEALTHY)), 60), /nothing holds it back.*watchStats/)
})

test('a share nobody watches is not a fault', () => {
  const idle = HEALTHY.map((entry) => (entry.type === 'outbound-rtp' ? { ...entry, active: false } : entry))
  assert.match(readShare(shareNumbers(...reads(idle)), 60), /nobody is watching/)
})

test('the top layer going unwatched is named: that is what a windowed viewer on the fallback looks like', () => {
  const unwatched = HEALTHY.map((entry) => (entry.id === 'out-h' ? { ...entry, active: false } : entry))
  assert.match(readShare(shareNumbers(...reads(unwatched)), 60), /Only the 1280x720 layer is going out/)
})

test('a capture that falls short is named before anything after it', () => {
  const starved = HEALTHY.map((entry) => {
    if (entry.id === 'source') return { ...entry, counters: { frames: 22 } }
    if (entry.id === 'out-h')
      return { ...entry, counters: { framesEncoded: 22, bytesSent: 900_000, totalEncodeTime: 0.2 } }
    return entry
  })
  const reading = readShare(shareNumbers(...reads(starved)), 60)
  assert.match(reading, /capturing 22 frames a second of the 60 asked for/)
  // The encoder sent every frame it was given: it is not the one dropping them.
  assert.doesNotMatch(reading, /dropping frames/)
})

test('an encoder that holds a layer back is named with its numbers', () => {
  const busy = HEALTHY.map((entry) =>
    entry.id === 'out-h' ? { ...entry, qualityLimitationReason: 'cpu' } : entry,
  )
  assert.match(
    readShare(shareNumbers(...reads(busy)), 60),
    /1920x1080 layer is held back by the encoder .*hardware, 5 ms a frame/,
  )
})

test("too few bits is the upload when the line is full, and the layer's own ceiling when it is not", () => {
  const short = (uplink: number) =>
    HEALTHY.map((entry) => {
      if (entry.id === 'out-h') return { ...entry, qualityLimitationReason: 'bandwidth' }
      if (entry.id === 'pair') return { ...entry, availableOutgoingBitrate: uplink }
      return entry
    })
  // Both layers want 9,500 kbit/s between them.
  assert.match(
    readShare(shareNumbers(...reads(short(9_000_000))), 60),
    /held back by the upload: 9000 kbit\/s can go up, and the share wants 9500/,
  )
  assert.match(
    readShare(shareNumbers(...reads(short(20_000_000))), 60),
    /1920x1080 layer is out of bits: 8000 kbit\/s is all it may use.*The upload is not the limit/,
  )
})

test('an encoder that sends fewer frames than it is given is dropping them', () => {
  const dropping = HEALTHY.map((entry) =>
    entry.id === 'out-h'
      ? { ...entry, counters: { framesEncoded: 24, bytesSent: 1_000_000, totalEncodeTime: 0.2 } }
      : entry,
  )
  assert.match(
    readShare(shareNumbers(...reads(dropping)), 60),
    /sending 24 frames a second of the 60 captured/,
  )
})

test('a software encoder is named beside a fault, since it shares the processor with a game', () => {
  const software = (frames: number) =>
    HEALTHY.map((entry) =>
      entry.id === 'out-h'
        ? {
            ...entry,
            encoderImplementation: 'libvpx',
            powerEfficientEncoder: false,
            counters: { framesEncoded: frames, bytesSent: 1_000_000, totalEncodeTime: 0.9 },
          }
        : entry,
    )
  assert.match(
    readShare(shareNumbers(...reads(software(28))), 60),
    /sending 28 frames.*The encoder is software \(libvpx\)/,
  )
  // With nothing wrong, software is not worth a sentence.
  assert.doesNotMatch(readShare(shareNumbers(...reads(software(60))), 60), /software/)
})

const ARRIVING: Entry[] = [
  H264,
  {
    id: 'in',
    type: 'inbound-rtp',
    kind: 'video',
    codecId: 'codec',
    frameWidth: 1920,
    frameHeight: 1080,
    decoderImplementation: 'D3D11VideoDecoder',
    powerEfficientDecoder: true,
    jitter: 0.012,
    freezeCount: 2,
    totalFreezesDuration: 0.84,
    counters: {
      framesDecoded: 60,
      framesDropped: 0,
      bytesReceived: 1_000_000,
      packetsReceived: 990,
      packetsLost: 10,
      totalDecodeTime: 0.12,
      jitterBufferDelay: 3,
      jitterBufferEmittedCount: 60,
    },
  },
]

test('a watched stream is measured over the second between two reads', () => {
  assert.deepEqual(watchNumbers(...reads(ARRIVING)), {
    size: '1920x1080',
    fps: 60,
    kbps: 8000,
    codec: 'H264',
    decoder: 'D3D11VideoDecoder',
    hardware: true,
    decodeMs: 2,
    droppedFps: 0,
    lostPct: 1,
    jitterMs: 12,
    bufferMs: 50,
    freezes: 2,
    frozenSeconds: 0.8,
    keyframesAsked: 0,
  })
  assert.equal(watchNumbers([], []), null)
})

/** A sharer with a 1440p screen, whose fallback layer has 720p's pixels at most. */
const SHARER = { pixels: 2560 * 1440, fallbackPixels: 1280 * 720 }
const WIDE = { pixels: 1920 * 804, fallbackPixels: 1280 * 536 }

const arriving = (width: number, height: number) => {
  const numbers = watchNumbers(
    ...reads(
      ARRIVING.map((entry) =>
        entry.id === 'in' ? { ...entry, frameWidth: width, frameHeight: height } : entry,
      ),
    ),
  )
  assert.ok(numbers)
  return numbers
}

test('a stream that arrives whole says so, and points back at the sharer', () => {
  assert.match(
    readWatch(arriving(1920, 1080), SHARER),
    /Nothing is lost on this side: 60 frames a second.*screenStats/,
  )
})

test('the fallback arriving where the sharer has a larger picture is named', () => {
  assert.match(
    readWatch(arriving(1280, 720), SHARER),
    /The 1280x720 picture arrives, which is the fallback layer's size/,
  )
  // A wide screen's layers are wide too: 1920x804 and 1280x536 for a 21:9 window.
  assert.match(
    readWatch(arriving(1280, 536), WIDE),
    /The 1280x536 picture arrives, which is the fallback layer's size/,
  )
  // Without knowing the sharer's picture there is nothing to compare with.
  assert.doesNotMatch(readWatch(arriving(1280, 720)), /fallback/)
})

test("a top layer sent smaller than the sharer's screen is not a fault", () => {
  // Smooth sends a 1440p screen as 1080p, and a 21:9 window as 1920x804.
  assert.doesNotMatch(readWatch(arriving(1920, 1080), SHARER), /fallback/)
  assert.doesNotMatch(readWatch(arriving(1920, 804), WIDE), /fallback/)
  // A window no larger than the fallback is the same size in both layers: nothing to tell apart.
  assert.doesNotMatch(readWatch(arriving(1000, 700), { ...SHARER, pixels: 1000 * 700 }), /fallback/)
})

test('loss on the way and frames thrown away on this device are told apart', () => {
  const grown = (counters: Record<string, number>) =>
    watchNumbers(
      ...reads(
        ARRIVING.map((entry) =>
          entry.id === 'in'
            ? { ...entry, counters: { ...(entry.counters as Record<string, number>), ...counters } }
            : entry,
        ),
      ),
    )
  const lossy = grown({ packetsReceived: 950, packetsLost: 50 })
  const slow = grown({ framesDropped: 20 })
  assert.ok(lossy && slow)
  assert.match(readWatch(lossy, SHARER), /5% of the packets are lost on the way here/)
  assert.match(readWatch(slow, SHARER), /throws away 20 frames a second .*D3D11VideoDecoder, hardware/)
})

test('a stream out of sight has no picture to judge', () => {
  const numbers = watchNumbers(
    ...reads(
      ARRIVING.map((entry) => (entry.id === 'in' ? { ...entry, counters: { framesDecoded: 0 } } : entry)),
    ),
  )
  assert.ok(numbers)
  assert.match(readWatch(numbers, SHARER), /No picture is arriving/)
})
