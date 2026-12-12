/**
 * How a shared screen is sent. Two modes, the sharer's choice, switchable while sharing:
 *
 * - Smooth: games and video. Motion first: up to 1080p at 60 frames a second, and when the line
 *   or the machine cannot keep up the picture gets smaller, never choppy.
 * - Crisp: text and code. Detail first: up to 1440p at 15 frames a second, and when the line
 *   cannot keep up frames are dropped, the picture never gets soft.
 *
 * This file is plain data and arithmetic with no imports, so it runs in a test as it is.
 * session.ts turns it into LiveKit options and sender parameters.
 */
export type ScreenMode = 'smooth' | 'crisp'

export const SCREEN_MODES: readonly ScreenMode[] = ['smooth', 'crisp']

export function isScreenMode(value: unknown): value is ScreenMode {
  return value === 'smooth' || value === 'crisp'
}

/**
 * One encoded version of the screen. `lines` is its size limit, as in 1080p: the picture fits
 * inside the 16:9 frame that many lines tall (see `layerScale`).
 */
export type ScreenLayer = { lines: number; maxBitrate: number; maxFramerate: number }

export type ScreenProfile = {
  /** What the browser's encoder is told the picture is (MediaStreamTrack.contentHint). */
  hint: 'motion' | 'detail'
  /** What gives way first when the line or the machine cannot keep up. */
  degradation: 'maintain-framerate' | 'maintain-resolution'
  /** What people watch. */
  top: ScreenLayer
  /** The fallback for a slow line, a phone or a small window. Sent only while someone needs it. */
  low: ScreenLayer
}

export const SCREEN_PROFILES: Record<ScreenMode, ScreenProfile> = {
  smooth: {
    hint: 'motion',
    degradation: 'maintain-framerate',
    top: { lines: 1080, maxBitrate: 8_000_000, maxFramerate: 60 },
    low: { lines: 720, maxBitrate: 1_500_000, maxFramerate: 30 },
  },
  crisp: {
    hint: 'detail',
    degradation: 'maintain-resolution',
    top: { lines: 1440, maxBitrate: 4_000_000, maxFramerate: 15 },
    low: { lines: 720, maxBitrate: 800_000, maxFramerate: 15 },
  },
}

/**
 * What the browser is asked to capture, the same in both modes: the larger size and the higher
 * rate, so changing mode never means picking the screen again. Each mode then encodes what it
 * needs of it. A screen smaller than this is captured as it is.
 */
export const SCREEN_CAPTURE = { width: 2560, height: 1440, frameRate: 60 } as const

/** The low layer's nominal frame: what LiveKit is told it is, before the real source is known. */
export const LOW_LAYER_FRAME = { width: 1280, height: 720 } as const

/**
 * How someone else's screen is received, the viewer's choice, remembered on the device:
 *
 * - Full: the sharer's top layer on a computer; on a phone or tablet the layer its screen can
 *   show (see `watchRequest`).
 * - Light: the fallback layer and nothing above it, for a slow line or mobile data. In Smooth
 *   that is 720p30 at 1.5 Mbit/s where Full is 1080p60 at 8.
 */
export type WatchQuality = 'full' | 'light'

export const WATCH_QUALITIES: readonly WatchQuality[] = ['full', 'light']

export function isWatchQuality(value: unknown): value is WatchQuality {
  return value === 'full' || value === 'light'
}

/** What a viewer asks of a shared screen: its top layer, its fallback, or whichever fits the picture. */
export type WatchRequest = 'top' | 'fallback' | 'fits'

/**
 * Full on a computer is the top layer at any size. The fallback is not the same picture made
 * smaller: in Smooth it has half the frames and a fifth of the bits. While the picture's size
 * chose the layer, a game watched in a window that 720p happened to cover (most windows on a
 * 1080p monitor) arrived at 30 frames a second at most, starved, and only full screen showed what
 * the sharer was sending. A phone or tablet still takes what fits its picture: it is the device
 * likely to be on mobile data, and a phone held upright has no Full or Light word to change it.
 */
export function watchRequest(quality: WatchQuality, handheld: boolean): WatchRequest {
  if (quality === 'light') return 'fallback'
  return handheld ? 'fits' : 'top'
}

/** The sizes people know a picture by, in lines at 16:9. */
const STANDARD_LINES = [144, 240, 360, 480, 720, 1080, 1440, 2160] as const

/**
 * The standard size a picture is nearest to, by its pixels: 1920x1080 is 1080, and so is a 21:9
 * picture as Smooth sends it (1920x804). A stream is named by this and not by its own lines,
 * which read strangely as soon as the picture is wide, a window, or a step smaller because the
 * browser could not keep up: a label once read "699p", which is nobody's size.
 */
export function standardLines(width: number, height: number): number {
  const pixels = width * height
  let nearest: number = STANDARD_LINES[0]
  for (const lines of STANDARD_LINES) {
    const off = Math.abs(Math.log(pixels / pixelBudget(lines)))
    if (off < Math.abs(Math.log(pixels / pixelBudget(nearest)))) nearest = lines
  }
  return nearest
}

/** Shared tab or system audio is music and film, not speech: stereo, at a music bitrate. */
export const SCREEN_AUDIO_BITRATE = 128_000

export type SenderEncoding = { scaleResolutionDownBy: number; maxBitrate: number; maxFramerate: number }

/** The pixels of a layer `lines` tall at 16:9: 1080 lines are 1920x1080. */
const pixelBudget = (lines: number) => Math.round((lines * lines * 16) / 9)

/** A side of a layer as the browser sends it for a scale: to the nearest pixel. */
const sentSide = (side: number, scale: number) => Math.floor(side / scale + 0.5)

/**
 * How much a source is scaled down for a layer `lines` tall. Two rules, both there so that the
 * device's hardware encoder takes the picture:
 *
 * - It fits inside the layer's 16:9 frame (1920x1080 for 1080 lines), whichever way up it is. A
 *   21:9 window is 2560x1072: under 1080 lines, and wider than any 1080p picture. Hardware H.264
 *   encoders commonly stop at 1920x1088, and the bitrate is set for 1080p's pixels. It goes out
 *   as 1920x804.
 * - Both of its sides are even. H.264 has no odd sizes, and a hardware encoder refuses one, after
 *   which the browser encodes in software without saying so. On a real call that was 2225x932 at
 *   18 frames a second, 30 ms a frame, with a hardware encoder idle beside it.
 *
 * Never scaled up beyond what evenness needs; 1 when the size is unknown.
 */
export function layerScale(source: { width: number; height: number }, lines: number) {
  const { width, height } = source
  const fit = Math.max(1, Math.min(width, height) / lines, Math.max(width, height) / ((lines * 16) / 9))
  if (!(width >= 2 && height >= 2)) return fit
  const even = (scale: number) => sentSide(width, scale) % 2 === 0 && sentSide(height, scale) % 2 === 0
  if (even(fit)) return fit
  // The largest even width first. Each width is sent for a range of scales, which gives a range of
  // heights; the first even height in it is the answer, taken from the middle of the range.
  for (let w = 2 * Math.floor(width / fit / 2); w >= 2; w -= 2) {
    const low = (height * (w - 0.5)) / width
    const high = Math.min((height * (w + 0.5)) / width, height / fit)
    for (let h = 2 * Math.floor((high + 0.5) / 2); h + 0.5 > low; h -= 2) {
      const from = Math.max(low, h - 0.5)
      const to = Math.min(high, h + 0.5)
      if (from >= to) continue
      const scale = height / ((from + to) / 2)
      if (scale >= fit && sentSide(width, scale) === w && sentSide(height, scale) === h) return scale
    }
  }
  return fit
}

/**
 * The parameters of each of a sender's encodings in a mode, for a source of this size (0 when
 * unknown, which leaves the size alone). Encodings are ordered from the smallest up, as LiveKit
 * publishes them: the last is what people watch, any before it are the fallback.
 */
export function senderEncodings(
  mode: ScreenMode,
  source: { width: number; height: number },
  count: number,
  topFps = topFramerate(mode, false),
): SenderEncoding[] {
  const profile = SCREEN_PROFILES[mode]
  return Array.from({ length: Math.max(0, count) }, (_, index) => {
    const top = index === count - 1
    const layer = top ? profile.top : profile.low
    return {
      scaleResolutionDownBy: layerScale(source, layer.lines),
      maxBitrate: layer.maxBitrate,
      maxFramerate: top ? topFps : layer.maxFramerate,
    }
  })
}

/**
 * The rate a software encoder that cannot keep up is held to. A browser can call its H.264
 * encoder power efficient and then encode in software: Chrome on macOS did, at every size. At 60
 * frames a second the CPU then runs out and Smooth gives way in size, 1440x810 instead of 1080p.
 * At 30 the same CPU makes the full size, and a match or a film, shot at 25 to 50, still moves.
 */
export const SOFTWARE_TOP_FPS = 30

/** The top layer's rate in a mode: Smooth's is held to `SOFTWARE_TOP_FPS` on a slow encoder. */
export function topFramerate(mode: ScreenMode, slowEncoder: boolean) {
  const { maxFramerate } = SCREEN_PROFILES[mode].top
  return slowEncoder && mode === 'smooth' ? Math.min(maxFramerate, SOFTWARE_TOP_FPS) : maxFramerate
}

export type ScreenCodec = 'h264' | 'vp8'

/** What `navigator.mediaCapabilities.encodingInfo` says about a codec; null when it cannot say. */
export type EncoderAnswer = { supported: boolean; powerEfficient: boolean } | null

/**
 * The codec of a share. H.264 when this device encodes it in hardware: 1080p60 then costs little
 * CPU, which matters most while a game is running. Otherwise VP8, which every browser encodes in
 * software and every browser plays. (VP9 and AV1 are left out on purpose: for a shared screen
 * LiveKit pins them to one mode of the encoder, so Crisp could not be told apart from Smooth.)
 */
export function chooseCodec(h264: EncoderAnswer): ScreenCodec {
  return h264?.supported && h264.powerEfficient ? 'h264' : 'vp8'
}

/** A codec this browser can send, as `RTCRtpSender.getCapabilities('video')` lists it. */
export type SendCodec = { mimeType: string; sdpFmtpLine?: string }

/** Constrained Baseline in single NAL unit and fragmented packets: what a call negotiates. */
const H264_AS_SENT = 'level-asymmetry-allowed=1;packetization-mode=1;profile-level-id=42e01f'

/**
 * The H.264 formats to ask `encodingInfo` about: the Baseline ones this browser sends, written
 * with their parameters as a call writes them. The bare type "video/H264" must not be asked. With
 * no parameters it means packetization mode 0, which Chromium's hardware encoders do not offer
 * and its software encoder does, so the answer was "not power efficient" on every device and
 * every share went out as VP8 in software, with a game running beside it.
 */
export function h264ContentTypes(codecs: readonly SendCodec[]): string[] {
  const sent = codecs
    .filter((codec) => codec.mimeType.toLowerCase() === 'video/h264')
    .map((codec) => codec.sdpFmtpLine ?? '')
    .filter((line) => /packetization-mode=1/.test(line) && /profile-level-id=42/i.test(line))
  return [...new Set(sent.length > 0 ? sent : [H264_AS_SENT])].map((line) => `video/H264;${line}`)
}

/** The question for `encodingInfo`: the heaviest thing a share asks of the encoder. */
export function h264Question(contentType: string) {
  return {
    type: 'webrtc',
    video: {
      contentType,
      width: 1920,
      height: 1080,
      bitrate: SCREEN_PROFILES.smooth.top.maxBitrate,
      framerate: SCREEN_PROFILES.smooth.top.maxFramerate,
    },
  } as const
}

/** The answer in words, for `teamspoken.screenStats()`. */
export function describeEncoder(h264: EncoderAnswer) {
  if (!h264) return 'the browser cannot say'
  if (!h264.supported) return 'not offered'
  return h264.powerEfficient ? 'hardware' : 'software only'
}

/** One answer for several formats: hardware for any of them is hardware. */
export function hardwareAnswer(answers: readonly EncoderAnswer[]): EncoderAnswer {
  return answers.find((answer) => answer?.supported && answer.powerEfficient) ?? answers[0] ?? null
}

/** What is leaving this device for the people watching, as measured. */
export type SentScreen = { width: number; height: number; fps: number | null }

/** One `outbound-rtp` report of the screen's sender, reduced to what is read here. */
export type OutboundVideo = {
  frameWidth?: number
  frameHeight?: number
  framesPerSecond?: number
  active?: boolean
  powerEfficientEncoder?: boolean
  qualityLimitationReason?: string
}

/**
 * Whether the share is encoded in software and the CPU is what holds it back right now. Unknown
 * (a browser that does not say) is not taken as software.
 */
export function softwareCpuBound(reports: OutboundVideo[]) {
  return reports.some(
    (report) =>
      report.active !== false &&
      report.powerEfficientEncoder === false &&
      report.qualityLimitationReason === 'cpu',
  )
}

/**
 * The largest picture being sent right now, or null when nothing is (no one is watching, so
 * every layer is paused, or the first frames are not out yet).
 */
export function sentScreen(reports: OutboundVideo[]): SentScreen | null {
  let best: SentScreen | null = null
  for (const report of reports) {
    const { frameWidth: width = 0, frameHeight: height = 0, framesPerSecond: fps = 0 } = report
    if (report.active === false || width <= 0 || height <= 0 || fps <= 0) continue
    if (!best || width * height > best.width * best.height) best = { width, height, fps }
  }
  return best
}

const COMMON_FPS = [5, 10, 15, 24, 25, 30, 48, 50, 60, 90, 120, 144]

/** A measured frame rate, snapped to the common rate it is within 10% of (59.6 → 60). */
export function snapFps(fps: number) {
  const near = COMMON_FPS.find((common) => Math.abs(fps - common) <= common * 0.1)
  return near ?? Math.round(fps)
}
