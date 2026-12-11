import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { api } from '@/api/endpoints'
import { encodeInk, INK_TOPIC, Ink, inkPackets } from '@/features/voice/ink'
import { SCREEN_CAPTURE, senderEncodings } from '@/features/voice/screenShare'
import { StreamScene } from './StreamScene'

/**
 * The demo call (`pnpm dev:demo`): a stand-in for `livekit-client`, so the call can be seen and
 * checked without a media server. It has only what features/voice/session.ts uses.
 *
 * Joining is real up to the API's voice token. From there the people the API lists in the room
 * are "in the call": they take turns speaking, the third one is muted, and a few seconds in the
 * first one shares a screen (a drawn scene, captured from a canvas at 1080p60). No microphone or
 * screen is ever asked for: your own share is the same drawn scene at the size a real capture
 * asks for, behind a pretend sender that "sends" what the mode's parameters say, so Smooth and
 * Crisp can be switched and read off the label as in a real call. Someone else's screen has its
 * fallback layer too (the same picture at 720p30), so watching in Light reads off the label.
 *
 * In the console, `demoCall.share()`, `demoCall.stopShare()`, `demoCall.speak('Maya')` and
 * `demoCall.speak(null)` (back to turns) drive it by hand, `demoCall.draw('Maya', 'ring', [0.8, 0.4])`
 * has someone draw on the live screen, and `demoCall.slowDevice()` reports
 * what a device too slow for the noise filter reports. `localStorage['teamspoken.demo']` changes
 * the script: `'talk'` keeps the first one from sharing on their own, `'down'` makes the voice
 * server unreachable.
 *
 * A normal build never includes this file: session.ts imports it behind `__DEMO_CALL__`.
 */

export const RoomEvent = {
  ParticipantConnected: 'participantConnected',
  ParticipantDisconnected: 'participantDisconnected',
  TrackSubscribed: 'trackSubscribed',
  TrackUnsubscribed: 'trackUnsubscribed',
  TrackPublished: 'trackPublished',
  TrackUnpublished: 'trackUnpublished',
  TrackMuted: 'trackMuted',
  TrackUnmuted: 'trackUnmuted',
  LocalTrackPublished: 'localTrackPublished',
  LocalTrackUnpublished: 'localTrackUnpublished',
  AudioPlaybackStatusChanged: 'audioPlaybackChanged',
  ParticipantNameChanged: 'participantNameChanged',
  ActiveSpeakersChanged: 'activeSpeakersChanged',
  Reconnecting: 'reconnecting',
  Reconnected: 'reconnected',
  Disconnected: 'disconnected',
  DataReceived: 'dataReceived',
} as const

export const Track = {
  Source: { ScreenShare: 'screen_share', ScreenShareAudio: 'screen_share_audio', Microphone: 'microphone' },
  Kind: { Audio: 'audio', Video: 'video' },
} as const

/** The most a viewer asks of a stream: LiveKit's own numbers. */
export const VideoQuality = { LOW: 0, MEDIUM: 1, HIGH: 2 } as const

/** A layer's size and limits, as session.ts hands them to LiveKit. */
export class VideoPreset {
  constructor(
    readonly width: number,
    readonly height: number,
    readonly maxBitrate: number,
    readonly maxFramerate: number,
  ) {}
}

/** Someone else's screen: a 1080p monitor. */
const REMOTE_FRAME = { width: 1920, height: 1080 }
/** Its fallback layer, as Smooth sends it. */
const LIGHT_LAYER = { lines: 720, frameRate: 30 }
const TICK_MS = 100
const SHARE_AFTER_MS = 6000

const delay = (ms: number) => new Promise((done) => setTimeout(done, ms))

type Encoding = { scaleResolutionDownBy?: number; maxBitrate?: number; maxFramerate?: number }

/** What the session and the stream view use of a video track. */
type DemoTrack = {
  attach: (element: HTMLVideoElement) => HTMLVideoElement
  detach: (element?: HTMLVideoElement) => HTMLVideoElement[]
  mediaStreamTrack: { contentHint: string; getSettings: () => { width: number; height: number } }
  setDegradationPreference: (preference: string) => Promise<void>
  sender: {
    getParameters: () => { encodings: Encoding[] }
    setParameters: (parameters: { encodings: Encoding[] }) => Promise<void>
    getStats: () => Promise<Map<string, Record<string, unknown>>>
  }
}

/**
 * A sender that sends nothing and reports as a real one would: two layers, the larger one at
 * the size and rate its parameters allow.
 */
function pretendSender(frame: { width: number; height: number }): DemoTrack['sender'] {
  let encodings: Encoding[] = senderEncodings('smooth', Math.min(frame.width, frame.height), 2)
  return {
    getParameters: () => ({ encodings: encodings.map((encoding) => ({ ...encoding })) }),
    setParameters: async (parameters) => {
      encodings = parameters.encodings
    },
    getStats: async () => {
      const top = encodings.at(-1) ?? {}
      const scale = top.scaleResolutionDownBy ?? 1
      return new Map([
        [
          'top',
          {
            type: 'outbound-rtp',
            active: true,
            frameWidth: Math.round(frame.width / scale),
            frameHeight: Math.round(frame.height / scale),
            framesPerSecond: Math.min(60, top.maxFramerate ?? 60),
          },
        ],
      ])
    },
  }
}

type Scene = {
  track: DemoTrack
  /** The viewer takes the fallback layer (`true`) or the full picture. */
  setLight: (light: boolean) => void
  stop: () => void
}

/** The drawn scene as a live 60 fps track of `frame`'s size: it drifts a little, as a game does. */
function startScene(size: { width: number; height: number }): Scene {
  const { width: WIDTH, height: HEIGHT } = size
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const context = canvas.getContext('2d')
  // Drawn once into a bitmap a little larger than the frame, so each frame is one cheap blit.
  const zoom = 1.03
  let picture: ImageBitmap | null = null
  const image = new Image()
  image.onload = () => {
    void createImageBitmap(image, {
      resizeWidth: Math.round(WIDTH * zoom),
      resizeHeight: Math.round(HEIGHT * zoom),
    }).then((bitmap) => {
      picture = bitmap
    })
  }
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(renderToStaticMarkup(createElement(StreamScene)))}`
  let frame = 0
  const draw = (now: number) => {
    if (context && picture) {
      const x = (Math.sin(now / 5200) + 1) * 0.5 * WIDTH * (zoom - 1)
      const y = (Math.cos(now / 7300) + 1) * 0.5 * HEIGHT * (zoom - 1)
      context.drawImage(picture, -x, -y)
      light?.context?.drawImage(canvas, 0, 0, light.canvas.width, light.canvas.height)
    }
    frame = requestAnimationFrame(draw)
  }
  frame = requestAnimationFrame(draw)
  const full = canvas.captureStream(60)
  // The fallback layer exists from the first time a viewer asks for it: the same picture, smaller
  // and at half the rate.
  let light: {
    canvas: HTMLCanvasElement
    context: CanvasRenderingContext2D | null
    stream: MediaStream
  } | null = null
  const lightLayer = () => {
    if (light) return light
    const scale = Math.min(1, LIGHT_LAYER.lines / Math.min(WIDTH, HEIGHT))
    const small = document.createElement('canvas')
    small.width = Math.round(WIDTH * scale)
    small.height = Math.round(HEIGHT * scale)
    light = {
      canvas: small,
      context: small.getContext('2d'),
      stream: small.captureStream(LIGHT_LAYER.frameRate),
    }
    return light
  }
  let stream = full
  const attached = new Set<HTMLVideoElement>()
  return {
    setLight(on) {
      const next = on ? lightLayer().stream : full
      if (next === stream) return
      stream = next
      for (const element of attached) {
        element.srcObject = stream
        void element.play().catch(() => {})
      }
    },
    track: {
      mediaStreamTrack: { contentHint: '', getSettings: () => ({ ...size }) },
      setDegradationPreference: async () => {},
      sender: pretendSender(size),
      attach(element) {
        element.srcObject = stream
        attached.add(element)
        void element.play().catch(() => {})
        return element
      },
      detach(element) {
        const elements = element ? [element] : [...attached]
        for (const each of elements) {
          each.srcObject = null
          attached.delete(each)
        }
        return elements
      },
    },
    stop() {
      cancelAnimationFrame(frame)
      picture?.close()
      for (const track of [...full.getTracks(), ...(light?.stream.getTracks() ?? [])]) track.stop()
    },
  }
}

class DemoParticipant {
  audioLevel = 0
  isMicrophoneEnabled = true
  scene: ReturnType<typeof startScene> | null = null

  constructor(
    readonly identity: string,
    readonly name: string,
    readonly isLocal: boolean,
    private readonly room: Room,
  ) {}

  get isScreenShareEnabled() {
    return this.scene !== null
  }

  getTrackPublication(source: string) {
    if (!this.scene) return undefined
    // Someone else's screen comes with its sound, as a shared tab does.
    if (source === Track.Source.ScreenShareAudio) return this.isLocal ? undefined : { isMuted: false }
    if (source !== Track.Source.ScreenShare) return undefined
    const { scene } = this
    return {
      source,
      videoTrack: scene.track,
      isMuted: false,
      setVideoQuality: (most: number) => scene.setLight(most === VideoQuality.LOW),
      // A size to receive: the fallback layer covers it, or it takes the full picture.
      setVideoDimensions: (size: { width: number; height: number }) =>
        scene.setLight(Math.min(size.width, size.height) <= LIGHT_LAYER.lines),
    }
  }

  setVolume() {}

  /** Nobody is on the other end: what would have been sent is counted (`demoCall.sent()`). */
  async publishData(data: Uint8Array, options: { reliable?: boolean; topic?: string } = {}) {
    this.room.sent.push({ bytes: data.byteLength, reliable: options.reliable === true, topic: options.topic })
  }

  async setMicrophoneEnabled(open: boolean) {
    this.isMicrophoneEnabled = open
  }

  async setScreenShareEnabled(enabled: boolean, _capture?: unknown, _publish?: unknown) {
    if (enabled === this.isScreenShareEnabled) return
    // As long as a real picker takes, so the action button's "Starting" can be seen.
    await delay(500)
    if (enabled) this.scene = startScene(this.isLocal ? SCREEN_CAPTURE : REMOTE_FRAME)
    else this.stopScene()
    this.room.emit(enabled ? RoomEvent.TrackPublished : RoomEvent.TrackUnpublished)
    // Someone else's screen is subscribed to as soon as it is published, as LiveKit does.
    const publication = this.isLocal ? undefined : this.getTrackPublication(Track.Source.ScreenShare)
    if (publication && 'videoTrack' in publication)
      this.room.emit(RoomEvent.TrackSubscribed, publication.videoTrack, publication, this)
  }

  stopScene() {
    this.scene?.stop()
    this.scene = null
  }
}

type Listener = (...args: unknown[]) => void

export class Room {
  localParticipant = new DemoParticipant('', '', true, this)
  remoteParticipants = new Map<string, DemoParticipant>()
  canPlaybackAudio = true
  private listeners = new Map<string, Set<Listener>>()
  private timer: ReturnType<typeof setInterval> | undefined
  private shareTimer: ReturnType<typeof setTimeout> | undefined
  private speaker: DemoParticipant | null = null
  /** Set by `demoCall.speak(name)`: no more turns until `demoCall.speak(null)`. */
  private pinned = false
  private turnEnds = 0
  /** The data packets I published in this call. */
  sent: { bytes: number; reliable: boolean; topic?: string }[] = []

  on(event: string, listener: Listener) {
    const set = this.listeners.get(event) ?? new Set()
    set.add(listener)
    this.listeners.set(event, set)
    return this
  }

  emit(event: string, ...args: unknown[]) {
    for (const listener of this.listeners.get(event) ?? []) listener(...args)
  }

  async connect(_url: string, token: string) {
    const script = localStorage.getItem('teamspoken.demo')
    if (script === 'down') {
      await delay(300)
      throw new Error('could not establish signal connection')
    }
    const claims = readToken(token)
    const roomId = claims.room.replace(/^room_/, '')
    this.localParticipant = new DemoParticipant(claims.identity, claims.name, true, this)
    const [cast] = await Promise.all([castOf(roomId, claims.identity), delay(500)])
    cast.forEach((person, index) => {
      const participant = new DemoParticipant(person.id, person.nickname, false, this)
      // One quiet listener, so the muted state is on screen too.
      if (index === 2) participant.isMicrophoneEnabled = false
      this.remoteParticipants.set(person.id, participant)
    })
    this.timer = setInterval(this.tick, TICK_MS)
    if (script !== 'talk') {
      this.shareTimer = setTimeout(() => void this.share(), SHARE_AFTER_MS)
    }
    current = this
  }

  async startAudio() {}

  async switchActiveDevice() {}

  async disconnect() {
    clearInterval(this.timer)
    clearTimeout(this.shareTimer)
    for (const participant of this.everyone()) participant.stopScene()
    if (current === this) current = null
    this.emit(RoomEvent.Disconnected)
  }

  private everyone() {
    return [this.localParticipant, ...this.remoteParticipants.values()]
  }

  private find(who?: string) {
    const remote = [...this.remoteParticipants.values()]
    if (!who) return remote[0]
    return this.everyone().find(
      (participant) => participant.identity === who || participant.name.toLowerCase() === who.toLowerCase(),
    )
  }

  /** `who` (a name or an id; the first other person when left out) starts sharing. */
  async share(who?: string) {
    clearTimeout(this.shareTimer)
    await this.find(who)?.setScreenShareEnabled(true)
  }

  async stopShare() {
    clearTimeout(this.shareTimer)
    for (const participant of this.everyone()) await participant.setScreenShareEnabled(false)
  }

  /**
   * `who` draws on the screen that is live: a ring around `at` (a point of the picture, 0 to 1
   * across and down), an underline from it, or a tick. The line arrives as a real one does, in
   * packets while the pen moves, and takes `ms` to draw.
   */
  async draw(who?: string, shape: DemoShape = 'ring', at: [number, number] = [0.5, 0.5], ms = 900) {
    const drawer = this.find(who)
    const screen = this.everyone().find((participant) => participant.isScreenShareEnabled)
    if (!drawer || !screen || drawer.isLocal) return
    const path = SHAPES[shape](at)
    const pen = new Ink()
    const line = pen.begin(drawer.identity, screen.identity, 0)
    const started = performance.now()
    let sent = 0
    while (sent < path.length) {
      await delay(40)
      const reached = Math.min(path.length, Math.ceil(((performance.now() - started) / ms) * path.length))
      for (let index = line.points.length / 2; index < reached; index++) {
        const [x, y] = path[index] as [number, number]
        pen.extend(line, x, y, 0)
      }
      const last = reached === path.length
      for (const packet of inkPackets(line, sent, last))
        this.emit(RoomEvent.DataReceived, encodeInk(packet), drawer, last ? 0 : 1, INK_TOPIC)
      sent = reached
    }
  }

  /** `who` speaks until told otherwise; `null` goes back to taking turns. */
  speak(who: string | null) {
    this.pinned = who !== null
    this.turnEnds = 0
    this.setSpeaker(who === null ? null : (this.find(who) ?? null))
  }

  private setSpeaker(next: DemoParticipant | null) {
    if (next === this.speaker) return
    this.speaker = next
    this.emit(RoomEvent.ActiveSpeakersChanged, next ? [next] : [])
  }

  /** People take turns: a few seconds each, a pause now and then. */
  private tick = () => {
    const now = performance.now()
    if (!this.pinned && now >= this.turnEnds) {
      const open = [...this.remoteParticipants.values()].filter(
        (participant) => participant.isMicrophoneEnabled && participant !== this.speaker,
      )
      const pause = this.speaker !== null && Math.random() < 0.3
      this.setSpeaker(pause ? null : (open[Math.floor(Math.random() * open.length)] ?? null))
      this.turnEnds = now + (pause ? 600 + Math.random() * 1200 : 1800 + Math.random() * 3200)
    }
    for (const participant of this.everyone()) {
      // Syllables: the level rises and falls a few times a second. Pinned, it holds steady.
      const syllable = this.pinned ? 0.22 : 0.06 + 0.3 * Math.abs(Math.sin(now / 140)) * Math.random()
      participant.audioLevel = participant === this.speaker ? syllable : 0
    }
  }
}

let current: Room | null = null

type DemoShape = 'ring' | 'underline' | 'tick'

/** A hand's line is never exact: a slow wobble, the same each time so that pictures of it match. */
const wobble = (t: number, amount: number) => Math.sin(t * 9.4) * amount + Math.sin(t * 23.1) * amount * 0.4
const SHAPES: Record<DemoShape, (at: [number, number]) => [number, number][]> = {
  // One and a bit turns, so the ends overlap as they do when someone circles a thing.
  ring: ([x, y]) =>
    Array.from({ length: 72 }, (_, index) => {
      const t = index / 71
      const angle = -Math.PI * 0.6 + t * Math.PI * 2.25
      const r = 1 + wobble(t, 0.035)
      return [x + Math.cos(angle) * 0.062 * r, y + Math.sin(angle) * 0.1 * r]
    }),
  underline: ([x, y]) =>
    Array.from({ length: 40 }, (_, index) => {
      const t = index / 39
      return [x + t * 0.16, y + wobble(t, 0.004) - t * 0.006]
    }),
  tick: ([x, y]) =>
    Array.from({ length: 36 }, (_, index) => {
      const t = index / 35
      return t < 0.35
        ? [x + (t / 0.35) * 0.02, y + (t / 0.35) * 0.04]
        : [x + 0.02 + ((t - 0.35) / 0.65) * 0.05, y + 0.04 - ((t - 0.35) / 0.65) * 0.11]
    }),
}

/** No microphone is open here, so nothing can measure the noise filter: the demo says it instead. */
const SLOW_DEVICE = 'demo:slow-device'

declare global {
  interface Window {
    demoCall?: {
      share: (who?: string) => Promise<void>
      stopShare: () => Promise<void>
      speak: (who: string | null) => void
      slowDevice: () => void
      draw: (who?: string, shape?: DemoShape, at?: [number, number], ms?: number) => Promise<void>
      /** The data packets I have published in this call. */
      sent: () => { bytes: number; reliable: boolean; topic?: string }[]
    }
  }
}

window.demoCall = {
  share: async (who) => current?.share(who),
  stopShare: async () => current?.stopShare(),
  speak: (who) => current?.speak(who),
  slowDevice: () => current?.emit(SLOW_DEVICE),
  draw: async (who, shape, at, ms) => current?.draw(who, shape, at, ms),
  sent: () => current?.sent ?? [],
}

/** The identity, name and room in a LiveKit token (a JWT; its signature is the server's business). */
function readToken(token: string) {
  const part = token.split('.')[1] ?? ''
  const json = new TextDecoder().decode(
    Uint8Array.from(atob(part.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0)),
  )
  const claims = JSON.parse(json) as { sub?: string; name?: string; video?: { room?: string } }
  return { identity: claims.sub ?? 'me', name: claims.name ?? 'You', room: claims.video?.room ?? '' }
}

/** The other people the API lists in the room's call. */
async function castOf(roomId: string, meId: string) {
  for (const channel of await api.channels()) {
    const room = (await api.rooms(channel.id)).find((each) => each.id === roomId)
    if (!room) continue
    const members = await api.members(channel.id)
    return room.voice
      .filter((id) => id !== meId)
      .flatMap((id) => members.find((member) => member.id === id) ?? [])
  }
  return []
}
