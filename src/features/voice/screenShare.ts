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
 * One encoded version of the screen. `lines` is its size limit, as in 1080p: the shorter side is
 * no longer than that, and the picture has no more pixels than that many lines have at 16:9 (see
 * `senderEncodings`).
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
 * picture of the same weight (2225x932). A stream is named by this and not by its own lines,
 * which read strangely as soon as the picture is wide, a window, or a step smaller because the
 * browser could not keep up: 2225x932 a step down is 1669x699, and "699p" is nobody's size.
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
export const pixelBudget = (lines: number) => Math.round((lines * lines * 16) / 9)

/**
 * How much a source is scaled down to fit a layer `lines` tall: until its shorter side fits, and
 * until it has no more pixels than the layer has at 16:9. The second rule is for a wide screen.
 * A 21:9 window is 2560x1072: 1080p by its lines, with a third more pixels than 1920x1080. The
 * bitrate and the encoder's time are set for 1080p's pixels, so the extra ones came out of the
 * frame rate. It is sent as 2225x932 instead. Never scaled up; 1 when the size is unknown.
 */
export function layerScale(source: { width: number; height: number }, lines: number) {
  const byLines = Math.min(source.width, source.height) / lines
  const byPixels = Math.sqrt((source.width * source.height) / pixelBudget(lines))
  // At 16:9 the two are one number: the plain division is kept, not a square root's rounding.
  return Math.max(1, byPixels > byLines * 1.000001 ? byPixels : byLines)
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
): SenderEncoding[] {
  const profile = SCREEN_PROFILES[mode]
  return Array.from({ length: Math.max(0, count) }, (_, index) => {
    const layer = index === count - 1 ? profile.top : profile.low
    return {
      scaleResolutionDownBy: layerScale(source, layer.lines),
      maxBitrate: layer.maxBitrate,
      maxFramerate: layer.maxFramerate,
    }
  })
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
