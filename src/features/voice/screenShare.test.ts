import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  AUTO_START,
  type AutoState,
  autoMode,
  changedShare,
  chooseCodec,
  describeEncoder,
  h264ContentTypes,
  h264Question,
  hardwareAnswer,
  isScreenChoice,
  isScreenMode,
  isWatchQuality,
  layerScale,
  SCREEN_MODES,
  SCREEN_PROFILES,
  senderEncodings,
  sentScreen,
  snapFps,
  softwareCpuBound,
  standardLines,
  topFramerate,
  WATCH_QUALITIES,
  watchRequest,
} from './screenShare.ts'

test('every mode fits inside what is captured, and its fallback is the lighter layer', () => {
  for (const mode of SCREEN_MODES) {
    const { top, low, capture } = SCREEN_PROFILES[mode]
    assert.ok(top.lines <= capture.height, `${mode}: taller than the capture`)
    assert.ok((top.widest ?? 0) <= capture.width, `${mode}: wider than the capture`)
    assert.ok(top.maxFramerate <= capture.frameRate, `${mode}: faster than the capture`)
    assert.ok(low.lines < top.lines, `${mode}: the fallback is not smaller`)
    assert.ok(low.maxBitrate < top.maxBitrate, `${mode}: the fallback is not lighter`)
    assert.ok(low.maxFramerate <= top.maxFramerate, `${mode}: the fallback is faster`)
  }
})

test('Smooth gives up size before frames, Crisp gives up frames before size', () => {
  assert.equal(SCREEN_PROFILES.smooth.hint, 'motion')
  assert.equal(SCREEN_PROFILES.smooth.degradation, 'maintain-framerate')
  assert.equal(SCREEN_PROFILES.crisp.hint, 'detail')
  assert.equal(SCREEN_PROFILES.crisp.degradation, 'maintain-resolution')
  assert.ok(SCREEN_PROFILES.smooth.top.maxFramerate > SCREEN_PROFILES.crisp.top.maxFramerate)
  assert.ok(SCREEN_PROFILES.crisp.top.lines > SCREEN_PROFILES.smooth.top.lines)
})

const FHD = { width: 1920, height: 1080 }
const QHD = { width: 2560, height: 1440 }

/** A layer's size as the browser would send it. */
const sent = (source: { width: number; height: number }, scale: number) =>
  `${Math.round(source.width / scale)}x${Math.round(source.height / scale)}`

test('Smooth sends a 1440p screen as 1080p60 with a 720p30 fallback', () => {
  const [low, top] = senderEncodings('smooth', QHD, 2)
  assert.deepEqual(top, { scaleResolutionDownBy: 1440 / 1080, maxBitrate: 8_000_000, maxFramerate: 60 })
  assert.deepEqual(low, { scaleResolutionDownBy: 2, maxBitrate: 1_500_000, maxFramerate: 30 })
})

test('Crisp sends a 1440p screen at full size, 15 frames a second', () => {
  const [low, top] = senderEncodings('crisp', QHD, 2)
  assert.deepEqual(top, { scaleResolutionDownBy: 1, maxBitrate: 5_000_000, maxFramerate: 15 })
  assert.deepEqual(low, { scaleResolutionDownBy: 2, maxBitrate: 800_000, maxFramerate: 15 })
})

test('a 1080p screen is sent at full size in both modes', () => {
  for (const mode of SCREEN_MODES) {
    const [low, top] = senderEncodings(mode, FHD, 2)
    assert.equal(top?.scaleResolutionDownBy, 1)
    assert.equal(low?.scaleResolutionDownBy, 1.5)
  }
})

test('a layer is never scaled up, and an unknown size is left alone', () => {
  assert.deepEqual(
    senderEncodings('smooth', { width: 800, height: 600 }, 2).map(
      (encoding) => encoding.scaleResolutionDownBy,
    ),
    [1, 1],
  )
  assert.deepEqual(
    senderEncodings('crisp', { width: 0, height: 0 }, 2).map((encoding) => encoding.scaleResolutionDownBy),
    [1, 1],
  )
})

test('a wide screen is sent inside the 16:9 frame of its layer, not by its lines alone', () => {
  // A window on a 21:9 monitor, as measured on a real call: under 1080 lines, and 2560 wide.
  const wide = { width: 2560, height: 1072 }
  const [low, top] = senderEncodings('smooth', wide, 2)
  assert.ok(low && top)
  assert.equal(sent(wide, top.scaleResolutionDownBy), '1920x804')
  assert.equal(sent(wide, low.scaleResolutionDownBy), '1280x536')
  // Crisp's top layer is 2560x1440, which has room for all of it.
  assert.equal(senderEncodings('crisp', wide, 2)[1]?.scaleResolutionDownBy, 1)
})

test('Crisp sends an ultrawide monitor pixel for pixel, and no wider than an encoder takes', () => {
  const top = (source: { width: number; height: number }) =>
    sent(source, senderEncodings('crisp', source, 2)[1]?.scaleResolutionDownBy ?? 0)
  assert.equal(top({ width: 3440, height: 1440 }), '3440x1440')
  assert.equal(top({ width: 3840, height: 1600 }), '3456x1440')
  assert.equal(top({ width: 5120, height: 1440 }), '3840x1080')
  // A 4K screen is held to 1440 lines as before: its text is drawn larger to begin with.
  assert.equal(top({ width: 3840, height: 2160 }), '2560x1440')
  // Smooth keeps to the 1080p frame, whatever comes in.
  const smooth = senderEncodings('smooth', { width: 3440, height: 1440 }, 2)[1]
  assert.equal(sent({ width: 3440, height: 1440 }, smooth?.scaleResolutionDownBy ?? 0), '1920x804')
})

/** Auto after a run of looks, each the share of the picture that changed in that second. */
const after = (looks: number[], start: AutoState = AUTO_START) => looks.reduce(autoMode, start).mode

test('Auto sends a picture that stands still in Crisp, and one that moves in Smooth', () => {
  assert.equal(AUTO_START.mode, 'smooth')
  assert.equal(after([0, 0.002, 0]), 'smooth')
  assert.equal(after([0, 0.002, 0, 0.004]), 'crisp')
  const crisp: AutoState = { mode: 'crisp', against: 0 }
  assert.equal(after([0.4], crisp), 'crisp')
  assert.equal(after([0.4, 0.3], crisp), 'smooth')
})

test('Auto is not moved by a single change, or by a little movement', () => {
  const crisp: AutoState = { mode: 'crisp', against: 0 }
  // Pages turned while reading, a second of rest between them.
  assert.equal(after([0.9, 0, 0.9, 0, 0.9, 0], crisp), 'crisp')
  // A game with moments of rest never rests long enough.
  assert.equal(after([0.3, 0, 0, 0, 0.3, 0, 0, 0, 0.2]), 'smooth')
  // Between the limits the mode there is stays, whichever it is.
  assert.equal(after(Array(20).fill(0.04)), 'smooth')
  assert.equal(after(Array(20).fill(0.04), crisp), 'crisp')
})

test('what changed between two looks is counted by cell, and faint noise is no change', () => {
  const before = [10, 10, 10, 255, 200, 200, 200, 255, 0, 0, 0, 255, 90, 90, 90, 255]
  assert.equal(changedShare(before, before), 0)
  assert.equal(
    changedShare(
      before,
      before.map((value) => Math.min(255, value + 3)),
    ),
    0,
  )
  // One cell of four, in one colour only.
  assert.equal(changedShare(before, [10, 60, 10, 255, ...before.slice(4)]), 0.25)
  assert.equal(changedShare([], []), 0)
})

test('Auto is a choice and not a mode', () => {
  for (const choice of ['auto', ...SCREEN_MODES]) assert.ok(isScreenChoice(choice))
  assert.ok(!isScreenChoice('sharp'))
  assert.ok(!isScreenMode('auto'))
})

test('a screen at 16:9 or narrower is scaled by its lines', () => {
  assert.equal(layerScale(QHD, 1080), 1440 / 1080)
  assert.equal(layerScale(FHD, 1080), 1)
  // 4:3, and a monitor turned upright, which fits the same frame stood on its end.
  assert.equal(layerScale({ width: 1600, height: 1200 }, 1080), 1200 / 1080)
  assert.equal(layerScale({ width: 1440, height: 2560 }, 1080), 1440 / 1080)
  assert.equal(layerScale({ width: 0, height: 0 }, 1080), 1)
})

test('every layer has even sides, which a hardware H.264 encoder needs', () => {
  // The sizes of the real call that was encoded in software: both had an odd side.
  assert.equal(sent({ width: 2560, height: 1072 }, 1.150463), '2225x932')
  // A window with odd sides is trimmed by a pixel or a few, not sent as it is.
  const odd = { width: 1367, height: 769 }
  assert.equal(sent(odd, layerScale(odd, 1080)), '1366x768')
  // Any window: even, inside the frame, never larger than the source, and within a few pixels
  // of the largest picture that fits.
  for (let width = 322; width <= 2560; width += 37) {
    for (let height = 240; height <= 1440; height += 29) {
      for (const lines of [720, 1080, 1440]) {
        const source = { width, height }
        const scale = layerScale(source, lines)
        const [w = 0, h = 0] = sent(source, scale).split('x').map(Number)
        const where = `${width}x${height} at ${lines}: ${w}x${h}`
        assert.ok(scale >= 1, where)
        assert.ok(w % 2 === 0 && h % 2 === 0, where)
        assert.ok(Math.max(w, h) <= (lines * 16) / 9 && Math.min(w, h) <= lines, where)
        const fit = Math.max(1, Math.min(width, height) / lines, Math.max(width, height) / ((lines * 16) / 9))
        assert.ok(width / fit - w < 24, where)
      }
    }
  }
})

test('a lone encoding is what people watch, and no encodings is no parameters', () => {
  assert.deepEqual(senderEncodings('smooth', FHD, 1), [
    { scaleResolutionDownBy: 1, maxBitrate: 8_000_000, maxFramerate: 60 },
  ])
  assert.deepEqual(senderEncodings('smooth', FHD, 0), [])
})

test('a slow software encoder holds Smooth to 30 frames at full size, and leaves Crisp alone', () => {
  assert.equal(topFramerate('smooth', false), 60)
  assert.equal(topFramerate('smooth', true), 30)
  assert.equal(topFramerate('crisp', true), 15)
  const [low, top] = senderEncodings('smooth', QHD, 2, topFramerate('smooth', true))
  assert.equal(top?.maxFramerate, 30)
  assert.equal(sent(QHD, top?.scaleResolutionDownBy ?? 0), '1920x1080')
  assert.equal(low?.maxFramerate, 30)
})

test('only a software encoder that the CPU holds back counts as slow', () => {
  const layer = { active: true, powerEfficientEncoder: false, qualityLimitationReason: 'cpu' }
  assert.equal(softwareCpuBound([layer]), true)
  assert.equal(softwareCpuBound([{ ...layer, qualityLimitationReason: 'bandwidth' }]), false)
  assert.equal(softwareCpuBound([{ ...layer, powerEfficientEncoder: true }]), false)
  assert.equal(softwareCpuBound([{ ...layer, powerEfficientEncoder: undefined }]), false)
  assert.equal(softwareCpuBound([{ ...layer, active: false }]), false)
  assert.equal(softwareCpuBound([]), false)
})

test('H.264 only when this device encodes it in hardware', () => {
  assert.equal(chooseCodec({ supported: true, powerEfficient: true }), 'h264')
  assert.equal(chooseCodec({ supported: true, powerEfficient: false }), 'vp8')
  assert.equal(chooseCodec({ supported: false, powerEfficient: true }), 'vp8')
  assert.equal(chooseCodec(null), 'vp8')
})

test('what is sent is the largest layer that is really going out', () => {
  assert.equal(sentScreen([]), null)
  assert.deepEqual(
    sentScreen([
      { frameWidth: 1280, frameHeight: 720, framesPerSecond: 30 },
      { frameWidth: 1920, frameHeight: 1080, framesPerSecond: 60 },
    ]),
    { width: 1920, height: 1080, fps: 60 },
  )
  // The larger layer is paused (nobody needs it), or has not sent a frame yet.
  assert.deepEqual(
    sentScreen([
      { frameWidth: 1280, frameHeight: 720, framesPerSecond: 30 },
      { frameWidth: 1920, frameHeight: 1080, framesPerSecond: 60, active: false },
    ]),
    { width: 1280, height: 720, fps: 30 },
  )
  assert.equal(sentScreen([{ frameWidth: 1920, frameHeight: 1080, framesPerSecond: 0 }]), null)
  assert.equal(sentScreen([{}]), null)
})

test('a measured frame rate reads as the common rate it is near', () => {
  assert.equal(snapFps(59.6), 60)
  assert.equal(snapFps(61), 60)
  assert.equal(snapFps(14), 15)
  assert.equal(snapFps(37), 37)
})

test('only the two modes are modes', () => {
  assert.ok(isScreenMode('smooth'))
  assert.ok(isScreenMode('crisp'))
  assert.ok(!isScreenMode('sharp'))
  assert.ok(!isScreenMode(undefined))
})

/** What Chromium lists as sendable, in its order: hardware and software formats alike. */
const CHROMIUM_SENDS = [
  { mimeType: 'video/VP8' },
  { mimeType: 'video/rtx' },
  {
    mimeType: 'video/H264',
    sdpFmtpLine: 'level-asymmetry-allowed=1;packetization-mode=1;profile-level-id=42001f',
  },
  {
    mimeType: 'video/H264',
    sdpFmtpLine: 'level-asymmetry-allowed=1;packetization-mode=0;profile-level-id=42001f',
  },
  {
    mimeType: 'video/H264',
    sdpFmtpLine: 'level-asymmetry-allowed=1;packetization-mode=1;profile-level-id=42e01f',
  },
  {
    mimeType: 'video/H264',
    sdpFmtpLine: 'level-asymmetry-allowed=1;packetization-mode=0;profile-level-id=42e01f',
  },
  {
    mimeType: 'video/H264',
    sdpFmtpLine: 'level-asymmetry-allowed=1;packetization-mode=1;profile-level-id=4d001f',
  },
  {
    mimeType: 'video/H264',
    sdpFmtpLine: 'level-asymmetry-allowed=1;packetization-mode=1;profile-level-id=42e01f',
  },
  { mimeType: 'video/VP9', sdpFmtpLine: 'profile-id=0' },
]

test('H.264 is asked about as the browser sends it: Baseline, packetization mode 1, each once', () => {
  assert.deepEqual(h264ContentTypes(CHROMIUM_SENDS), [
    'video/H264;level-asymmetry-allowed=1;packetization-mode=1;profile-level-id=42001f',
    'video/H264;level-asymmetry-allowed=1;packetization-mode=1;profile-level-id=42e01f',
  ])
})

test('the bare type is never asked: it means a packet mode only the software encoder has', () => {
  for (const codecs of [CHROMIUM_SENDS, [], [{ mimeType: 'video/H264' }], [{ mimeType: 'video/VP8' }]])
    for (const type of h264ContentTypes(codecs)) assert.match(type, /^video\/H264;.*packetization-mode=1/)
  // A browser that lists nothing usable is still asked the one format every call can negotiate.
  assert.deepEqual(h264ContentTypes([]), [
    'video/H264;level-asymmetry-allowed=1;packetization-mode=1;profile-level-id=42e01f',
  ])
})

test('the question is the heaviest a share asks: 1080p at 60 frames and 8 Mbit/s, in a call', () => {
  const type = 'video/H264;packetization-mode=1;profile-level-id=42e01f'
  assert.deepEqual(h264Question(type), {
    type: 'webrtc',
    video: { contentType: type, width: 1920, height: 1080, bitrate: 8_000_000, framerate: 60 },
  })
})

test('hardware for any of the formats is hardware; with none, the first answer stands', () => {
  const software = { supported: true, powerEfficient: false }
  const hardware = { supported: true, powerEfficient: true }
  assert.equal(hardwareAnswer([software, hardware]), hardware)
  assert.equal(hardwareAnswer([software, { supported: false, powerEfficient: true }]), software)
  assert.equal(hardwareAnswer([]), null)
  assert.equal(chooseCodec(hardwareAnswer([software, hardware])), 'h264')
  assert.equal(chooseCodec(hardwareAnswer([software, software])), 'vp8')
})

test('the answer is said in words for the console', () => {
  assert.equal(describeEncoder({ supported: true, powerEfficient: true }), 'hardware')
  assert.equal(describeEncoder({ supported: true, powerEfficient: false }), 'software only')
  assert.equal(describeEncoder({ supported: false, powerEfficient: false }), 'not offered')
  assert.equal(describeEncoder(null), 'the browser cannot say')
})

test('a picture is named by the standard size its pixels are nearest to', () => {
  assert.equal(standardLines(1920, 1080), 1080)
  assert.equal(standardLines(2560, 1440), 1440)
  assert.equal(standardLines(1280, 720), 720)
  assert.equal(standardLines(3840, 2160), 2160)
  assert.equal(standardLines(640, 360), 360)
})

test('a wide picture, a window and an upright screen get a size people know', () => {
  // A 21:9 window as Smooth sends it, and its fallback.
  assert.equal(standardLines(1920, 804), 1080)
  assert.equal(standardLines(1280, 536), 720)
  // The same window a step smaller, as the browser sends it when it cannot keep up, and the
  // picture whose label once read "699p".
  assert.equal(standardLines(1440, 603), 720)
  assert.equal(standardLines(1669, 699), 720)
  // A window a little short of the screen, and a monitor turned upright.
  assert.equal(standardLines(1750, 984), 1080)
  assert.equal(standardLines(1080, 1920), 1080)
})

test('a viewer takes a stream in Full or in Light, and nothing else is a choice', () => {
  assert.deepEqual([...WATCH_QUALITIES], ['full', 'light'])
  for (const quality of WATCH_QUALITIES) assert.ok(isWatchQuality(quality))
  assert.ok(!isWatchQuality('low'))
  assert.ok(!isWatchQuality(undefined))
})

test('Full on a computer is the top layer at any size; a phone or tablet takes what fits', () => {
  assert.equal(watchRequest('full', false), 'top')
  assert.equal(watchRequest('full', true), 'fits')
})

test('Light is the fallback layer on every device', () => {
  assert.equal(watchRequest('light', false), 'fallback')
  assert.equal(watchRequest('light', true), 'fallback')
})

test('Light is far lighter than Full: the fallback layer is a fifth of the bitrate or less', () => {
  for (const mode of SCREEN_MODES) {
    const { top, low } = SCREEN_PROFILES[mode]
    assert.ok(low.maxBitrate * 5 <= top.maxBitrate, `${mode}: the fallback is not light enough`)
    assert.ok(low.lines <= 720, `${mode}: the fallback is taller than 720p`)
  }
})
