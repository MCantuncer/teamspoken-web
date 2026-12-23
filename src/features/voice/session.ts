import type {
  AudioCaptureOptions,
  LocalAudioTrack,
  LocalVideoTrack,
  Participant,
  RemoteParticipant,
  RemoteTrack,
  Room,
  ScreenShareCaptureOptions,
  TrackPublishOptions,
  VideoTrack,
} from 'livekit-client'
import { api } from '@/api/endpoints'
import { levelVar } from '@/components/Face'
import { getSettings, updateSettings } from '@/features/settings/settingsStore'
import { HANDHELD } from '@/lib/media'
import { type ConnectionPath, describePath, relayOnly } from './connectionPath'
import {
  NOISE_FILTER_DELAY_MS,
  NOISE_FILTER_NAME,
  NoiseFilter,
  type NoiseFilterLoad,
  noiseFilterSupported,
} from './noiseFilter'
import {
  AUTO_START,
  type AutoState,
  autoMode,
  changedShare,
  chooseCodec,
  describeEncoder,
  type EncoderAnswer,
  h264ContentTypes,
  h264Question,
  hardwareAnswer,
  LOOK,
  LOW_LAYER_FRAME,
  type OutboundVideo,
  SCREEN_AUDIO_BITRATE,
  SCREEN_PROFILES,
  type ScreenChoice,
  type ScreenCodec,
  type ScreenMode,
  type SentScreen,
  senderEncodings,
  sentScreen,
  snapFps,
  softwareCpuBound,
  topFramerate,
  type WatchQuality,
  watchRequest,
} from './screenShare'
import { EarlyRing, SpeakingGate } from './speaking'
import type { Stat } from './streamNumbers'
import { VoiceEars } from './voiceEars'

export type VoiceStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting'

/** One person in the call, as plain data React can compare. */
export type VoicePerson = {
  identity: string
  name: string
  isLocal: boolean
  muted: boolean
  sharing: boolean
}

/** One live screen share. `audio`: it carries sound (a tab's or the system's). */
export type VoiceScreen = {
  identity: string
  name: string
  isLocal: boolean
  track: VideoTrack
  audio: boolean
}

export type VoiceSnapshot = {
  status: VoiceStatus
  channelId: string | null
  roomId: string | null
  /** The user's own choice; push-to-talk and deafen can still keep the mic closed. */
  muted: boolean
  /**
   * A manager's hold on me in this call's channel: `muted` closes my mic, `timed-out` lets me only
   * listen. The server enforces it; this keeps my side from trying what it would refuse.
   */
  held: VoiceHold
  deafened: boolean
  /** The user's choice: clean my mic. What does the cleaning is `noiseEngine`. */
  noiseSuppression: boolean
  /**
   * What is cleaning my mic right now. `model`: the noise filter (noiseFilter.ts). `browser`: the
   * browser's own suppression, while the model loads and on a device that cannot run it.
   */
  noiseEngine: NoiseEngine
  /** Whether my screen is shared. */
  screen: boolean
  /** How my screen is sent: Smooth for games and video, Crisp for text and code, or Auto. */
  screenChoice: ScreenChoice
  /** What of my screen is leaving this device right now, measured; null while nothing is. */
  sent: SentScreen | null
  /** How other people's screens are received here: Full, or Light for a slow line. */
  watchQuality: WatchQuality
  /** The browser blocked playback until the next click. */
  audioBlocked: boolean
  error: string | null
  people: VoicePerson[]
  /** Identities speaking right now, by the sound of each voice (speaking.ts). */
  speaking: ReadonlySet<string>
  screens: VoiceScreen[]
}

export type NoiseEngine = 'model' | 'browser' | 'off'

export type VoiceHold = 'muted' | 'timed-out' | null

/**
 * Something the call has to tell the person that no press of theirs explains: the noise filter
 * gave way to the browser's own suppression, because this device is too slow for it (`slow`) or
 * because it could not be loaded (`failed`).
 */
export type VoiceNotice = { kind: 'noise-filter'; reason: 'slow' | 'failed' }

type LiveKit = typeof import('livekit-client')

/** The one thing the demo call's room has that LiveKit's does not: its own events. */
type DemoRoom = { on(event: 'demo:slow-device', listener: () => void): unknown }

/**
 * livekit-client is loaded on the first join, so the app starts without it. In the demo call
 * (`pnpm dev:demo`) a stand-in takes its place; a normal build drops that branch and its file.
 */
let livekit: Promise<LiveKit> | null = null
const loadLiveKit = () => {
  livekit ??= __DEMO_CALL__
    ? (import('@/dev/demoCall') as unknown as Promise<LiveKit>)
    : import('livekit-client')
  // A failed fetch (an old tab after a release) is not kept: the next join asks again.
  livekit.catch(() => {
    livekit = null
  })
  return livekit
}

/** Lines drawn on a shared screen (ink.ts): loaded with the first call, like LiveKit itself. */
let inkModule: Promise<typeof import('./ink')> | null = null
const loadInk = () => {
  inkModule ??= import('./ink')
  inkModule.catch(() => {
    inkModule = null
  })
  return inkModule
}

const VOLUMES_KEY = 'teamspoken.volumes'
const STREAM_VOLUMES_KEY = 'teamspoken.streamVolumes'
/** How often the speaking rings take a new size, and how softly they come down from a loud one. */
const LEVEL_TICK_MS = 50
/** What the mic before the noise filter is listened to as: no person's identity. */
const RAW_MIC = ' raw mic'
const LEVEL_SMOOTHING_MS = 80
/** Every face shown for a person (see `Face`), where their speaking ring reads their level. */
const facesOf = (identity: string) =>
  document.querySelectorAll<HTMLElement>(`[data-face="${CSS.escape(identity)}"]`)
/**
 * How long the sound of a shared screen takes to come up once it starts playing. It joins in the
 * middle of whatever is playing (a match, a song), and its first packets are partly made up by
 * the decoder while the buffer fills: heard at full volume, that start crackles.
 */
const STREAM_FADE_MS = 1000
const STREAM_FADE_TICK_MS = 40
/** A sound that never starts playing (autoplay held back) is brought up anyway after this. */
const STREAM_FADE_WAIT_MS = 3000
/** How often my own share is measured, and its mode re-applied if the shared window changed size. */
const SCREEN_TICK_MS = 1000
/** Ticks in a row a software encoder must be short of CPU before Smooth is held to 30 frames. */
const SLOW_ENCODER_TICKS = 3
/** Larger than any screen: as a requested size it limits nothing (see `applyWatchQuality`). */
const NO_CEILING = { width: 7680, height: 4320 }
/** How far apart a stream's counters are read for the console's numbers (see streamNumbers.ts). */
const STATS_GAP_MS = 1000

async function readTwice(read: () => Promise<RTCStatsReport | undefined>): Promise<[Stat[], Stat[]]> {
  const before = await read()
  await new Promise((resolve) => setTimeout(resolve, STATS_GAP_MS))
  const after = await read()
  return [[...(before?.values() ?? [])], [...(after?.values() ?? [])]]
}
/**
 * How long a call that has connected waits for the noise model before it opens the mic. The model
 * starts loading with the click on Join, beside the connection, so once its files are cached it is
 * ready by now and the mic opens on it: one capture for the whole call. A first download takes
 * longer; then the mic opens on the browser's own suppression and moves to the model once (see
 * `routeMic`), rather than the call waiting silent.
 */
const NOISE_MODEL_WAIT_MS = 2500

/**
 * How the mic is captured for each route. Echo cancelling is on in all of them: it must see the
 * raw mic to remove what the speakers play back. With the model, the browser's own suppression and
 * gain are off: the model is the one denoiser (two in a row damage the voice), and gain before it
 * would raise speaker bleed and room noise to voice level first. The model levels the voice after
 * cleaning it instead (`postGain` in noiseFilter.ts). Voice isolation (a heavier denoiser of the
 * browser's or the system's, which LiveKit asks for by default) follows the browser's suppression.
 */
type MicRoute = 'model' | 'browser' | 'off'
const CAPTURE: Record<
  MicRoute,
  { noiseSuppression: boolean; autoGainControl: boolean; voiceIsolation: boolean }
> = {
  model: { noiseSuppression: false, autoGainControl: false, voiceIsolation: false },
  browser: { noiseSuppression: true, autoGainControl: true, voiceIsolation: true },
  off: { noiseSuppression: false, autoGainControl: true, voiceIsolation: false },
}

/** Does this device encode H.264 in hardware? Null when the browser cannot say. */
async function askH264(): Promise<EncoderAnswer> {
  try {
    const codecs = RTCRtpSender.getCapabilities('video')?.codecs ?? []
    const questions = h264ContentTypes(codecs).map(h264Question)
    return hardwareAnswer(
      await Promise.all(questions.map((question) => navigator.mediaCapabilities.encodingInfo(question))),
    )
  } catch {
    return null
  }
}

/** How long a capture gets to come in at its new size, and how often that is checked. */
const RESIZE_WAIT_MS = 600
const RESIZE_TICK_MS = 50

/**
 * Changes how large a live capture is, with the same screen and no new question. A browser that
 * cannot keeps the capture it has: the layers are made from whatever size comes in. Waits for the
 * new size, because the layers are scaled from it.
 */
async function resizeCapture(
  media: MediaStreamTrack,
  { width, height, frameRate }: { width: number; height: number; frameRate: number },
) {
  const before = media.getSettings()
  // Already captured this way, as at the start of a share.
  const asked = media.getConstraints?.()
  const idealOf = (value: ConstrainULong | undefined) => (typeof value === 'object' ? value.ideal : value)
  if (!asked || (idealOf(asked.width) === width && idealOf(asked.height) === height)) return
  try {
    await media.applyConstraints({ width: { ideal: width }, height: { ideal: height }, frameRate })
  } catch {
    return
  }
  // A screen that fits inside both sizes never changes: the wait then simply ends.
  for (let waited = 0; waited < RESIZE_WAIT_MS; waited += RESIZE_TICK_MS) {
    const now = media.getSettings()
    if (now.width !== before.width || now.height !== before.height) return
    await new Promise((resolve) => setTimeout(resolve, RESIZE_TICK_MS))
  }
}

/** Looks at my own shared picture through a tiny copy of it, for Auto (`autoMode`). */
class ScreenEye {
  private readonly video = document.createElement('video')
  private readonly context: CanvasRenderingContext2D | null
  private last: Uint8ClampedArray | null = null

  constructor(readonly media: MediaStreamTrack) {
    const canvas = document.createElement('canvas')
    canvas.width = LOOK.width
    canvas.height = LOOK.height
    this.context = canvas.getContext('2d', { willReadFrequently: true })
    try {
      this.video.muted = true
      this.video.srcObject = new MediaStream([media])
      void this.video.play().catch(() => {})
    } catch {
      // Nothing to look at (the demo call's drawn screen): Auto stays as it started.
    }
  }

  /** How much changed since the last look (0 to 1), or null while there is nothing to compare. */
  look(): number | null {
    if (!this.context || this.video.readyState < 2) return null
    this.context.drawImage(this.video, 0, 0, LOOK.width, LOOK.height)
    const now = this.context.getImageData(0, 0, LOOK.width, LOOK.height).data
    const changed = this.last && changedShare(this.last, now)
    this.last = now
    return changed
  }

  close() {
    this.video.srcObject = null
  }
}

/**
 * A volume the page can play: 0 to 1. Playback is an <audio> element, which takes no more than its
 * full volume (a higher value is an error, not a boost).
 */
const clampVolume = (volume: number) => (Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 1)

function readVolumes(key: string): Record<string, number> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? '{}')
    if (!parsed || typeof parsed !== 'object') return {}
    return Object.fromEntries(
      Object.entries(parsed)
        .filter((entry): entry is [string, number] => typeof entry[1] === 'number')
        .map(([identity, volume]) => [identity, clampVolume(volume)]),
    )
  } catch {
    return {}
  }
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** What to tell people when a join fails. */
function joinError(error: unknown): string {
  const message = error instanceof Error ? error.message : ''
  if (/permission|notallowed/i.test(message)) return 'Microphone access was blocked.'
  if (/cancel/i.test(message)) return 'Voice join was cancelled.'
  return 'Couldn’t reach the voice server. Try again in a moment.'
}

const IDLE: VoiceSnapshot = {
  status: 'idle',
  channelId: null,
  roomId: null,
  muted: false,
  held: null,
  deafened: false,
  noiseSuppression: true,
  noiseEngine: 'off',
  screen: false,
  screenChoice: 'auto',
  sent: null,
  watchQuality: 'full',
  audioBlocked: false,
  error: null,
  people: [],
  speaking: new Set(),
  screens: [],
}

/**
 * The one voice call of this tab, outside React. Components read it through `useVoice()`
 * (useSyncExternalStore), so a LiveKit event re-renders only what reads the snapshot.
 */
class VoiceSession {
  private room: Room | null = null
  private snapshot: VoiceSnapshot = {
    ...IDLE,
    noiseSuppression: getSettings().noiseSuppression,
    screenChoice: getSettings().screenChoice,
    watchQuality: getSettings().watchQuality,
  }
  private listeners = new Set<() => void>()
  private volumes = readVolumes(VOLUMES_KEY)
  /** The sound of each person's shared screen, apart from their voice. */
  private streamVolumes = readVolumes(STREAM_VOLUMES_KEY)
  private pttHeld = false
  private audioSink: HTMLDivElement | null = null
  private handheld: MediaQueryList | undefined
  /** Mic routing runs one change at a time: a toggle during a load waits for it. */
  private noiseWork: Promise<void> = Promise.resolve()
  /**
   * Why the mic runs without the model in this call, if it does. Both are tried again on the next
   * call: a `slow` spell is often a game's busiest minutes, not the machine.
   */
  private modelRuledOut: 'slow' | 'failed' | null = null
  /** The person was told the model fell back for slowness: once per page, not every call. */
  private slowTold = false
  /** The noise model for this call, loading or loaded (null when it failed to load). */
  private filterLoad: Promise<NoiseFilter | null> | null = null
  private noticeListeners = new Set<(notice: VoiceNotice) => void>()
  private noiseLoad: NoiseFilterLoad | null = null
  private levels = new Map<string, number>()
  private gates = new Map<string, SpeakingGate>()
  /** Who LiveKit's server says is speaking: late, so only for what this browser cannot hear. */
  private reported: ReadonlySet<string> = new Set()
  private levelFrame: number | undefined
  private ears = new VoiceEars()
  private early = new EarlyRing()
  /** How far each person's screen sound has come up (0 to 1), while it fades in. */
  private streamFades = new Map<string, { level: number; stop: () => void }>()
  private lk: LiveKit | null = null
  /** Decided when the call connects, so Share screen can go straight to the browser's picker. */
  private screenCodec: ScreenCodec = 'vp8'
  /** What the browser said about encoding H.264 on this device, kept for `screenStats()`. */
  private h264: EncoderAnswer = null
  private screenTimer: ReturnType<typeof setInterval> | undefined
  /** What Auto makes of the shared picture so far, and how it looks at it. */
  private auto: AutoState = AUTO_START
  private screenEye: ScreenEye | null = null
  /** A change of mode is on its way to the capture and the sender. */
  private applyingScreen = false
  /** The mode and source size the sender's parameters were last set for. */
  private screenApplied: { mode: ScreenMode; width: number; height: number; slow: boolean } | null = null
  /** The share's encoder is software and ran out of CPU: Smooth is held to 30 until it ends. */
  private slowEncoder = false
  private slowEncoderTicks = 0

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getSnapshot = () => this.snapshot

  /** Notices are events, not state: each is delivered once, to whoever listens at that moment. */
  onNotice = (listener: (notice: VoiceNotice) => void) => {
    this.noticeListeners.add(listener)
    return () => {
      this.noticeListeners.delete(listener)
    }
  }

  private notify(notice: VoiceNotice) {
    for (const listener of this.noticeListeners) listener(notice)
  }

  private set(patch: Partial<VoiceSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch }
    for (const listener of this.listeners) listener()
  }

  /** The state a call returns to when it ends: my own choices stay. */
  private idle(): VoiceSnapshot {
    const { muted, deafened, noiseSuppression, screenChoice, watchQuality } = this.snapshot
    return { ...IDLE, muted, deafened, noiseSuppression, screenChoice, watchQuality }
  }

  /** Re-reads what LiveKit knows: people, their mics and the screens being shared. */
  private sync = () => {
    const room = this.room
    const lk = this.lk
    if (!room || !lk) return
    const all: Participant[] = [room.localParticipant, ...room.remoteParticipants.values()]
    const people: VoicePerson[] = []
    const screens: VoiceScreen[] = []
    for (const participant of all) {
      const name = participant.name || participant.identity
      const share = participant.getTrackPublication(lk.Track.Source.ScreenShare)
      const track = share?.videoTrack
      people.push({
        identity: participant.identity,
        name,
        isLocal: participant.isLocal,
        muted: !participant.isMicrophoneEnabled,
        sharing: !!share && !share.isMuted,
      })
      if (track && !share.isMuted) {
        screens.push({
          identity: participant.identity,
          name,
          isLocal: participant.isLocal,
          track,
          audio: !!participant.getTrackPublication(lk.Track.Source.ScreenShareAudio),
        })
      }
    }
    const screen = room.localParticipant.isScreenShareEnabled
    this.set({
      people,
      screens,
      screen,
      sent: screen ? this.snapshot.sent : null,
      audioBlocked: !room.canPlaybackAudio,
    })
    this.watchScreen(screen)
  }

  async join(channelId: string, roomId: string) {
    if (this.snapshot.roomId === roomId && this.snapshot.status !== 'idle') return
    await this.leave()
    this.modelRuledOut = null
    this.set({ ...this.idle(), status: 'connecting', channelId, roomId })
    this.ears.open()
    const settings = getSettings()
    // From the click: the model loads while the call connects, so the mic can open on it.
    if (this.modelWanted()) void this.loadFilter()
    const lk = await loadLiveKit()
    this.lk = lk
    const room = new lk.Room({
      // A picture that is out of sight is paused. Where the picture's size chooses the layer (a
      // phone or tablet, see `applyWatchQuality`) it is its real pixels, not CSS pixels, so a
      // dense display is sent the full picture rather than the 720p layer scaled up.
      adaptiveStream: { pixelDensity: 'screen' },
      dynacast: true,
      audioCaptureDefaults: this.micOptions(this.snapshot.noiseSuppression ? 'browser' : 'off'),
      audioOutput: { deviceId: settings.outputDeviceId },
    })
    this.room = room
    this.bind(room, lk)
    // A newer join (or a leave) replaced this one while it was on its way.
    const superseded = () => this.room !== room
    try {
      const { token, url } = await api.voiceToken(roomId)
      if (superseded()) throw new Error('Voice join was cancelled')
      // Relay only is a test switch (see connectionPath.ts): the TURN servers still come from LiveKit.
      await room.connect(url, token, relayOnly() ? { rtcConfig: { iceTransportPolicy: 'relay' } } : undefined)
      if (superseded()) throw new Error('Voice join was cancelled')
      // Joining is a click, so playback is allowed now.
      await room.startAudio()
      // The mic opens on the model when it is ready in time (`NOISE_MODEL_WAIT_MS`).
      if (this.modelWanted()) await this.filterWithin(NOISE_MODEL_WAIT_MS)
      if (superseded()) throw new Error('Voice join was cancelled')
      this.set({ status: 'connected' })
      void askH264().then((answer) => {
        this.h264 = answer
        this.screenCodec = chooseCodec(answer)
      })
      // Ready before the first line someone draws.
      void loadInk()
      this.startLevels()
      await this.applyMic()
      this.sync()
    } catch (error) {
      if (!superseded()) {
        this.room = null
        this.ears.close()
        await room.disconnect()
      }
      // A failed connect also fires Disconnected (which already went idle): still say why.
      if (this.room === null) this.set({ ...this.idle(), error: joinError(error) })
      throw new Error(joinError(error))
    }
  }

  async leave() {
    const room = this.room
    this.room = null
    this.pttHeld = false
    // The model goes with the mic it runs on; one that never got a mic is freed here.
    const load = this.filterLoad
    this.filterLoad = null
    const source = this.lk?.Track.Source.Microphone
    const running = source && room?.localParticipant.getTrackPublication(source)?.audioTrack?.getProcessor()
    void load?.then((filter) => {
      if (filter && filter !== running) void filter.destroy()
    })
    this.stopLevels()
    this.ears.close()
    this.watchScreen(false)
    for (const fade of this.streamFades.values()) fade.stop()
    this.streamFades.clear()
    if (room) await room.disconnect()
    this.audioSink?.replaceChildren()
    void inkModule?.then(({ ink }) => ink.clear())
    this.set(this.idle())
  }

  /**
   * Sends small packets to everyone in the call, on a topic of their own. What I draw on a shared
   * screen travels this way (ink.ts). `reliable` packets arrive in order and are sent again if
   * lost; the others go once.
   */
  sendData(packets: Uint8Array<ArrayBuffer>[], topic: string, reliable: boolean) {
    const local = this.room?.localParticipant
    if (!local) return
    for (const packet of packets) void local.publishData(packet, { reliable, topic }).catch(() => {})
  }

  private bind(room: Room, { RoomEvent, Track }: LiveKit) {
    room
      .on(RoomEvent.ParticipantConnected, (participant) => {
        this.applyVolume(participant)
        this.sync()
      })
      .on(RoomEvent.ParticipantDisconnected, this.sync)
      .on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
        if (track.kind === Track.Kind.Audio) {
          const element = this.attachAudio(track)
          if (publication.source === Track.Source.ScreenShareAudio) this.fadeInStream(participant, element)
        }
        this.applyVolume(participant)
        // A screen that has just arrived is received the way this device watches screens.
        if (publication.source === Track.Source.ScreenShare) this.applyWatchQuality()
        this.sync()
      })
      .on(RoomEvent.TrackUnsubscribed, (track, publication, participant) => {
        if (publication.source === Track.Source.ScreenShareAudio) this.endStreamFade(participant.identity)
        for (const element of track.detach()) element.remove()
        this.sync()
      })
      .on(RoomEvent.TrackPublished, this.sync)
      .on(RoomEvent.TrackUnpublished, this.sync)
      .on(RoomEvent.TrackMuted, this.sync)
      .on(RoomEvent.TrackUnmuted, this.sync)
      .on(RoomEvent.LocalTrackPublished, (publication) => {
        // A new mic: on the model if it opened on it, else moved to it once it is ready.
        if (publication.source === Track.Source.Microphone) void this.applyNoise()
        this.sync()
      })
      .on(RoomEvent.LocalTrackUnpublished, this.sync)
      .on(RoomEvent.AudioPlaybackStatusChanged, this.sync)
      .on(RoomEvent.ParticipantNameChanged, this.sync)
      .on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
        this.reported = new Set(speakers.map((speaker) => speaker.identity))
        // In a hidden tab nobody is listened to, and a call popped out of it still shows its rings.
        if (document.hidden) this.setSpeaking(this.reported)
      })
      .on(RoomEvent.Reconnecting, () => this.set({ status: 'reconnecting' }))
      .on(RoomEvent.Reconnected, () => this.set({ status: 'connected' }))
      .on(RoomEvent.Disconnected, () => {
        if (this.room === room) void this.leave()
      })
      // What other people draw on a shared screen. Whoever turned drawings off takes none in.
      .on(RoomEvent.DataReceived, (payload, participant, _kind, topic) => {
        if (!participant || !getSettings().drawings) return
        const now = performance.now()
        void loadInk().then(({ INK_TOPIC, ink }) => {
          if (topic === INK_TOPIC && this.room === room) ink.receive(participant.identity, payload, now)
        })
      })
    // The demo call has no mic to measure, so it reports a device too slow for the model itself
    // (`demoCall.slowDevice()`). A normal build drops this line.
    if (__DEMO_CALL__) (room as unknown as DemoRoom).on('demo:slow-device', () => this.ruleOutModel('slow'))
  }

  /**
   * Follows every voice in the call, every frame: who is speaking (speaking.ts), so a ring lights
   * in the frame its voice is heard. The rings' size (0–1) follows more slowly, `LEVEL_TICK_MS`
   * apart: up at once, down softly. It is written to a CSS variable on the person's faces
   * (`[data-face]`), so the rings breathe without a React render. Under reduced motion the ring is
   * a static on, so the level stays at 1.
   *
   * Not on the document: a style change there restyles the whole page and makes every piece of
   * glass read its colours and draw again (the glass engine watches the root's style for theme
   * changes), 20 times a second for as long as the call lasts. That kept the graphics card busy
   * beside a game. A hidden tab shows no rings and gets no frames, so the work stops there.
   */
  private startLevels() {
    this.stopLevels()
    let sizedAt = 0
    const frame = (now: number) => {
      const room = this.room
      if (!room) return
      this.levelFrame = requestAnimationFrame(frame)
      const people = [room.localParticipant, ...room.remoteParticipants.values()]
      const heard = new Map(people.map((person) => [person.identity, this.hearVoice(person)]))
      const raw = this.rawMic()
      this.ears.keep(new Set([...heard.keys(), ...(raw ? [RAW_MIC] : [])]))
      const speaking = new Set<string>()
      for (const [identity, level] of heard)
        if (level === undefined ? this.reported.has(identity) : this.gateOf(identity).hear(level, now))
          speaking.add(identity)
      const me = room.localParticipant.identity
      const level = raw ? this.ears.level(RAW_MIC, raw) : undefined
      if (level !== undefined && this.early.hear(level, this.ears.voiced, speaking.has(me), now))
        speaking.add(me)
      const started = [...speaking].some((identity) => !this.snapshot.speaking.has(identity))
      if (started || now - sizedAt >= LEVEL_TICK_MS) {
        this.sizeRings(people, heard, now - sizedAt)
        sizedAt = now
      }
      this.setSpeaking(speaking)
    }
    this.levelFrame = requestAnimationFrame(frame)
  }

  private sizeRings(people: Participant[], heard: ReadonlyMap<string, number | undefined>, passed: number) {
    const still = reducedMotion()
    const fall = Math.exp(-passed / LEVEL_SMOOTHING_MS)
    for (const { identity, audioLevel } of people) {
      const loud = heard.get(identity)
      // Speech sits low on both scales: lift it so normal talk reads. Heard here it is the peak of
      // the sound, LiveKit gives something near its average, which needs more.
      const target = Math.min(1, loud === undefined ? Math.sqrt(audioLevel) * 1.4 : Math.sqrt(loud))
      const level = Math.max(target, target + ((this.levels.get(identity) ?? 0) - target) * fall)
      this.levels.set(identity, level)
      const name = levelVar(identity)
      const value = still ? '1' : level.toFixed(2)
      for (const face of facesOf(identity))
        if (face.style.getPropertyValue(name) !== value) face.style.setProperty(name, value)
    }
  }

  /** How loud a person's voice is right now (0 to 1). Undefined where it can't be heard here. */
  private hearVoice(participant: Participant): number | undefined {
    const source = this.lk?.Track.Source.Microphone
    const mic = source && participant.getTrackPublication(source)
    if (!mic?.audioTrack) return undefined
    // My own mic is heard after the noise filter, as everyone else hears it.
    return mic.isMuted ? 0 : this.ears.level(participant.identity, mic.audioTrack.mediaStreamTrack)
  }

  /** My open mic before the noise filter, while the filter is on it. */
  private rawMic(): MediaStreamTrack | null {
    const mic = this.micTrack()
    if (!mic || mic.isMuted) return null
    const filter = mic.getProcessor()
    return filter instanceof NoiseFilter ? filter.input : null
  }

  private gateOf(identity: string) {
    let gate = this.gates.get(identity)
    if (!gate) {
      gate = new SpeakingGate()
      this.gates.set(identity, gate)
    }
    return gate
  }

  /** Listened for every frame, told to React only when someone starts or stops. */
  private setSpeaking(speaking: ReadonlySet<string>) {
    const before = this.snapshot.speaking
    if (before.size === speaking.size && [...speaking].every((identity) => before.has(identity))) return
    this.set({ speaking })
  }

  private stopLevels() {
    if (this.levelFrame !== undefined) cancelAnimationFrame(this.levelFrame)
    for (const identity of this.levels.keys())
      for (const face of facesOf(identity)) face.style.removeProperty(levelVar(identity))
    this.levels.clear()
    this.gates.clear()
    this.early = new EarlyRing()
    this.reported = new Set()
  }

  private attachAudio(track: RemoteTrack) {
    if (!this.audioSink) {
      this.audioSink = document.createElement('div')
      this.audioSink.hidden = true
      document.body.append(this.audioSink)
    }
    const element = track.attach()
    this.audioSink.append(element)
    return element
  }

  /** Brings a shared screen's sound up from silence once it plays (`STREAM_FADE_MS`), easing in. */
  private fadeInStream(participant: RemoteParticipant, element: HTMLMediaElement) {
    const { identity } = participant
    this.endStreamFade(identity)
    let timer: ReturnType<typeof setInterval> | undefined
    const start = () => {
      clearTimeout(wait)
      element.removeEventListener('playing', start)
      if (timer !== undefined || this.streamFades.get(identity) !== fade) return
      const began = performance.now()
      timer = setInterval(() => {
        const progress = Math.min(1, (performance.now() - began) / STREAM_FADE_MS)
        fade.level = progress * progress
        if (progress === 1) this.endStreamFade(identity)
        this.applyVolume(participant)
      }, STREAM_FADE_TICK_MS)
    }
    const wait = setTimeout(start, STREAM_FADE_WAIT_MS)
    const fade = {
      level: 0,
      stop: () => {
        clearTimeout(wait)
        clearInterval(timer)
        element.removeEventListener('playing', start)
      },
    }
    this.streamFades.set(identity, fade)
    element.addEventListener('playing', start)
  }

  private endStreamFade(identity: string) {
    this.streamFades.get(identity)?.stop()
    this.streamFades.delete(identity)
  }

  /**
   * A person's voice, and the sound of their shared screen, each at the volume chosen for it.
   * Deafen silences both.
   */
  private applyVolume(participant: RemoteParticipant) {
    const { deafened } = this.snapshot
    const { identity } = participant
    participant.setVolume(deafened ? 0 : (this.volumes[identity] ?? 1))
    const streamAudio = this.lk?.Track.Source.ScreenShareAudio
    const fade = this.streamFades.get(identity)?.level ?? 1
    if (streamAudio)
      participant.setVolume(deafened ? 0 : (this.streamVolumes[identity] ?? 1) * fade, streamAudio)
  }

  /** The mic is open when not muted, not deafened, and (with push-to-talk) while the key is held. */
  private async applyMic() {
    const room = this.room
    if (!room || this.snapshot.status === 'idle' || this.snapshot.status === 'connecting') return
    const { muted, deafened, held } = this.snapshot
    const open = !held && !muted && !deafened && (!getSettings().pushToTalk || this.pttHeld)
    if (room.localParticipant.isMicrophoneEnabled !== open) {
      try {
        if (!open || !(await this.openOnModel(room))) await room.localParticipant.setMicrophoneEnabled(open)
      } catch (error) {
        this.set({ error: error instanceof Error ? error.message : 'Microphone unavailable', muted: true })
      }
    }
    this.sync()
  }

  /**
   * A manager muted me or timed me out in this channel, or let me go again. A time-out ends my
   * screen share too. Lifting it opens the mic again as I had it.
   */
  setHeld(held: VoiceHold) {
    if (held === this.snapshot.held) return
    this.set({ held })
    if (held === 'timed-out' && this.snapshot.screen) void this.setScreen(false).catch(() => {})
    void this.applyMic()
  }

  setMuted(muted: boolean) {
    this.set({ muted, deafened: muted ? this.snapshot.deafened : false })
    if (!muted) this.applyDeafen()
    void this.applyMic()
  }

  setDeafened(deafened: boolean) {
    this.set({ deafened })
    this.applyDeafen()
    void this.applyMic()
  }

  /**
   * Turns the noise model on or off on this device (a console switch, see `ownNoiseModel` in
   * the settings), applied to the live mic. Off, the browser's own suppression does the work.
   */
  async setNoiseModel(on: boolean) {
    updateSettings({ ownNoiseModel: on })
    // Asked for by hand: tried again, whatever ruled it out earlier in this call.
    if (on) this.modelRuledOut = null
    await this.applyNoise()
  }

  /** Turns noise suppression on or off: remembered on this device and applied to the live mic. */
  async setNoiseSuppression(on: boolean) {
    updateSettings({ noiseSuppression: on })
    this.set({ noiseSuppression: on })
    await this.applyNoise()
  }

  private micTrack(): LocalAudioTrack | undefined {
    const source = this.lk?.Track.Source.Microphone
    return (source && this.room?.localParticipant.getTrackPublication(source)?.audioTrack) || undefined
  }

  private micOptions(route: MicRoute): AudioCaptureOptions {
    return { deviceId: getSettings().inputDeviceId, echoCancellation: true, ...CAPTURE[route] }
  }

  /**
   * Opens this call's first mic on the model, when it is loaded: captured for it (`CAPTURE`) and
   * published with the model already in place, so it never has to reopen. False when there is a
   * mic already (it is just unmuted) or no model to open on; the caller opens it the usual way.
   * (LiveKit cannot take the model in the capture options: it sets processors before the track
   * has the room's audio context, and refuses.)
   */
  private async openOnModel(room: Room): Promise<boolean> {
    const lk = this.lk
    if (!lk || room.localParticipant.getTrackPublication(lk.Track.Source.Microphone)) return false
    const filter = this.modelWanted() ? await this.filterWithin(0) : null
    if (!filter) return false
    const [track] = await room.localParticipant.createTracks({ audio: this.micOptions('model') })
    if (!track || !(track instanceof lk.LocalAudioTrack)) {
      track?.stop()
      return false
    }
    try {
      await track.setProcessor(filter)
    } catch {
      // A model that does not take: this mic goes out on the browser's own suppression instead.
      this.modelRuledOut = 'failed'
      this.notify({ kind: 'noise-filter', reason: 'failed' })
      await track.restartTrack(this.micOptions('browser')).catch(() => {})
    }
    if (this.room !== room) {
      track.stop()
      return true
    }
    await room.localParticipant.publishTrack(track)
    return true
  }

  /** Brings the live mic in line with the noise suppression choice, after any change under way. */
  private applyNoise() {
    this.noiseWork = this.noiseWork.then(() => this.routeMic()).catch(() => {})
    return this.noiseWork
  }

  /**
   * Noise suppression on: the model, DeepFilterNet3 (noiseFilter.ts), when it is switched on for
   * this device (`ownNoiseModel`). The mic normally opens on it (`openOnModel`) and this only checks
   * it. A mic that opened before the model was ready (its first download) moves to it here, once.
   * A device that cannot load or keep up with the model goes to the browser's own suppression,
   * and the person is told once. Model off: the browser's own suppression. Noise suppression off:
   * neither. Echo cancelling stays on in every route (`CAPTURE`).
   */
  private async routeMic() {
    const track = this.micTrack()
    if (!track) return
    const on = this.snapshot.noiseSuppression
    if (on && this.modelWanted()) {
      const running = track.getProcessor()?.name === NOISE_FILTER_NAME
      const filter = running ? null : await this.liveFilter()
      // The call ended or the choice changed meanwhile: whatever asked for that is next in line.
      if (this.micTrack() !== track || !this.modelWanted()) return
      try {
        if (filter) await track.setProcessor(filter)
        if (running || filter) {
          await this.captureFor(track, 'model')
          this.set({ noiseEngine: 'model' })
          return
        }
      } catch {
        // Falls through to the browser's own suppression, below.
      }
      if (!this.modelRuledOut) {
        this.modelRuledOut = 'failed'
        this.notify({ kind: 'noise-filter', reason: 'failed' })
      }
    }
    try {
      if (track.getProcessor()) {
        await track.stopProcessor()
        // stopProcessor destroyed it: the next call loads a fresh one.
        this.filterLoad = null
      }
      await this.captureFor(track, on ? 'browser' : 'off')
    } catch {
      // The choice still applies from the next join.
    }
    this.set({ noiseEngine: on ? 'browser' : 'off' })
  }

  private modelWanted() {
    return (
      this.snapshot.noiseSuppression &&
      getSettings().ownNoiseModel &&
      !this.modelRuledOut &&
      noiseFilterSupported()
    )
  }

  /** The model for this call: loads it the first time it is asked for. Null when it cannot load. */
  private loadFilter() {
    this.filterLoad ??= (async () => {
      const filter = new NoiseFilter({
        onOverload: () => this.ruleOutModel('slow'),
        onLoad: (load) => {
          this.noiseLoad = load
        },
      })
      try {
        await filter.prepare()
        return filter
      } catch {
        await filter.destroy()
        return null
      }
    })()
    return this.filterLoad
  }

  /** The model for this call, loading a new one if LiveKit destroyed the last with its mic. */
  private async liveFilter() {
    const filter = await this.loadFilter()
    if (!filter?.destroyed) return filter
    this.filterLoad = null
    return this.loadFilter()
  }

  /** The model if it is ready within `ms`, else null (it keeps loading). */
  private filterWithin(ms: number) {
    let timer: ReturnType<typeof setTimeout> | undefined
    const late = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), ms)
    })
    return Promise.race([this.liveFilter(), late]).finally(() => clearTimeout(timer))
  }

  /** Reopens the mic with the capture its route needs (`CAPTURE`), unless it already has it. */
  private async captureFor(track: LocalAudioTrack, route: MicRoute) {
    const want = CAPTURE[route]
    const { noiseSuppression, autoGainControl } = track.constraints
    if (noiseSuppression === want.noiseSuppression && autoGainControl === want.autoGainControl) return
    await track.restartTrack(this.micOptions(route))
  }

  /** The model is out for this mic: say so once and fall back to the browser's own suppression. */
  private ruleOutModel(reason: 'slow' | 'failed') {
    if (this.modelRuledOut) return
    this.modelRuledOut = reason
    if (reason !== 'slow' || !this.slowTold) this.notify({ kind: 'noise-filter', reason })
    if (reason === 'slow') this.slowTold = true
    void this.applyNoise()
  }

  /**
   * For checking the noise filter on a real call (`teamspoken.noiseStats()` in the console of a
   * dev build): what is cleaning the mic, and what the model costs on this device.
   */
  noiseStats() {
    return {
      engine: this.snapshot.noiseEngine,
      ruledOut: this.modelRuledOut,
      addedDelayMs: this.snapshot.noiseEngine === 'model' ? NOISE_FILTER_DELAY_MS : 0,
      load: this.noiseLoad,
    }
  }

  private applyDeafen() {
    for (const participant of this.room?.remoteParticipants.values() ?? []) this.applyVolume(participant)
  }

  setPushToTalkHeld(held: boolean) {
    if (this.pttHeld === held) return
    this.pttHeld = held
    void this.applyMic()
  }

  /** Re-applies the mic after the push-to-talk setting changes. */
  refreshMic() {
    void this.applyMic()
  }

  getVolume(identity: string) {
    return this.volumes[identity] ?? 1
  }

  /** How loud one person is for me, 0 (silent) to 1 (as sent): remembered on this device. */
  setVolume(identity: string, volume: number) {
    this.volumes = { ...this.volumes, [identity]: clampVolume(volume) }
    localStorage.setItem(VOLUMES_KEY, JSON.stringify(this.volumes))
    const participant = this.room?.remoteParticipants.get(identity)
    if (participant) this.applyVolume(participant)
  }

  getStreamVolume(identity: string) {
    return this.streamVolumes[identity] ?? 1
  }

  /**
   * How loud one person's shared screen is for me, 0 (silent) to 1 (as sent): remembered on this
   * device, like their voice.
   */
  setStreamVolume(identity: string, volume: number) {
    this.streamVolumes = { ...this.streamVolumes, [identity]: clampVolume(volume) }
    localStorage.setItem(STREAM_VOLUMES_KEY, JSON.stringify(this.streamVolumes))
    const participant = this.room?.remoteParticipants.get(identity)
    if (participant) this.applyVolume(participant)
  }

  /**
   * Starts or stops sharing my screen. The mode (screenShare.ts) decides how large it is captured
   * and what is encoded from it, and can change while sharing.
   * Tab or system audio comes along where the browser offers it (Chrome and Edge).
   */
  async setScreen(enabled: boolean) {
    const room = this.room
    const lk = this.lk
    if (!room || !lk) return
    if (!enabled) {
      await room.localParticipant.setScreenShareEnabled(false)
      this.sync()
      return
    }
    this.auto = AUTO_START
    const profile = SCREEN_PROFILES[this.sendingMode()]
    const capture: ScreenShareCaptureOptions = {
      // What a tab or the system plays is music and film: no voice processing on it. Without
      // this call's own sound, where the browser can leave it out, so nobody hears an echo.
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: 2,
        restrictOwnAudio: true,
      },
      selfBrowserSurface: 'exclude',
      resolution: { ...profile.capture },
      contentHint: profile.hint,
    }
    const publish: TrackPublishOptions = {
      videoCodec: this.screenCodec,
      screenShareEncoding: { maxBitrate: profile.top.maxBitrate, maxFramerate: profile.top.maxFramerate },
      // One fallback and no more: a viewer on Full asks for the top by a name that only a share
      // of two layers leaves free (see `applyWatchQuality`).
      screenShareSimulcastLayers: [
        new lk.VideoPreset(
          LOW_LAYER_FRAME.width,
          LOW_LAYER_FRAME.height,
          profile.low.maxBitrate,
          profile.low.maxFramerate,
        ),
      ],
      degradationPreference: profile.degradation,
      audioPreset: { maxBitrate: SCREEN_AUDIO_BITRATE },
      forceStereo: true,
      dtx: false,
      red: false,
    }
    // No await before this one: the browser's picker needs the click that got us here.
    await room.localParticipant.setScreenShareEnabled(true, capture, publish)
    await this.applyScreenMode()
    this.sync()
  }

  /** Full or Light: remembered on this device, and applied to the screens being watched now. */
  setWatchQuality(quality: WatchQuality) {
    if (quality === this.snapshot.watchQuality) return
    updateSettings({ watchQuality: quality })
    this.set({ watchQuality: quality })
    this.applyWatchQuality()
  }

  /**
   * Tells LiveKit which layer of each shared screen this viewer takes (`watchRequest`).
   *
   * - The fallback, for Light: the low layer and nothing above it. Once nobody watches the larger
   *   layer, the sharer's browser stops encoding it (dynacast).
   * - The top, for Full on a computer: asked for as LiveKit's highest quality by name. Under
   *   adaptive stream the client trims a named quality to the picture's size only when the share
   *   has a layer of that name. A share of ours has two, which LiveKit names low and medium (see
   *   `setScreen`), so "high" goes out as it is and the server answers with the largest layer
   *   there is. Should a share ever get a third layer, this falls back to the picture's size.
   * - What fits, for Full on a phone or tablet: no ceiling, so adaptive stream's own request (the
   *   size of the picture on this screen) stands. LiveKit has no call that takes a ceiling back;
   *   a size no screen reaches does it, because the smaller of the two requests is the one sent.
   */
  private applyWatchQuality() {
    const room = this.room
    const lk = this.lk
    if (!room || !lk) return
    const request = watchRequest(this.snapshot.watchQuality, this.isHandheld())
    for (const participant of room.remoteParticipants.values()) {
      const share = participant.getTrackPublication(lk.Track.Source.ScreenShare)
      if (request === 'fallback') share?.setVideoQuality(lk.VideoQuality.LOW)
      else if (request === 'top') share?.setVideoQuality(lk.VideoQuality.HIGH)
      else share?.setVideoDimensions(NO_CEILING)
    }
  }

  /** Read when it is needed, and followed: a tablet can gain or lose a mouse during a call. */
  private isHandheld() {
    if (!this.handheld) {
      this.handheld = window.matchMedia(HANDHELD)
      this.handheld.addEventListener('change', () => this.applyWatchQuality())
    }
    return this.handheld.matches
  }

  /** Auto, Smooth or Crisp: remembered on this device, and applied to a share already live. */
  setScreenChoice(choice: ScreenChoice) {
    if (choice === this.snapshot.screenChoice) return
    // Auto goes on from the mode that is live, so choosing it changes nothing by itself.
    this.auto = { mode: this.sendingMode(), against: 0 }
    updateSettings({ screenChoice: choice })
    this.set({ screenChoice: choice })
    void this.applyScreenMode()
  }

  /** The mode my screen is sent in: the one chosen, or Auto's. */
  private sendingMode(): ScreenMode {
    const { screenChoice } = this.snapshot
    return screenChoice === 'auto' ? this.auto.mode : screenChoice
  }

  /** Auto's look at the shared picture, once a second (`autoMode`). */
  private lookAtScreen(media: MediaStreamTrack) {
    if (this.snapshot.screenChoice !== 'auto') return
    if (this.screenEye?.media !== media) {
      this.screenEye?.close()
      this.screenEye = new ScreenEye(media)
    }
    const changed = this.screenEye.look()
    if (changed !== null) this.auto = autoMode(this.auto, changed)
  }

  private screenTrack(): LocalVideoTrack | undefined {
    const source = this.lk?.Track.Source.ScreenShare
    return source && this.room?.localParticipant.getTrackPublication(source)?.videoTrack
  }

  /**
   * Puts the mode on the live share without a new pick of the screen or a new publish, so nobody
   * watching sees a break: the size of the capture, the encoder's hint, what gives way first, and
   * each layer's size, rate and bitrate. LiveKit only switches layers on and off after this, it
   * does not put these back.
   */
  private async applyScreenMode() {
    const track = this.screenTrack()
    // One change at a time: what is asked for meanwhile, the next tick finds and applies.
    if (!track || this.applyingScreen) return
    this.applyingScreen = true
    const mode = this.sendingMode()
    const profile = SCREEN_PROFILES[mode]
    const media = track.mediaStreamTrack
    try {
      if (this.screenApplied?.mode !== mode) await resizeCapture(media, profile.capture)
      const { width = 0, height = 0 } = media.getSettings()
      if ('contentHint' in media) media.contentHint = profile.hint
      await track.setDegradationPreference(profile.degradation)
      const sender = track.sender
      if (!sender) return
      const parameters = sender.getParameters()
      const slow = this.slowEncoder
      const next = senderEncodings(
        mode,
        { width, height },
        parameters.encodings.length,
        topFramerate(mode, slow),
      )
      parameters.encodings.forEach((encoding, index) => {
        Object.assign(encoding, next[index])
      })
      await sender.setParameters(parameters)
      this.screenApplied = { mode, width, height, slow }
    } catch {
      // The sender was busy with a change of LiveKit's own: the next tick tries again.
    } finally {
      this.applyingScreen = false
    }
  }

  /**
   * While my screen is shared: once a second, reads what is really being sent (for the label
   * above my own stream, which would otherwise show what is captured), and sets the mode again
   * when the shared window changed size or an earlier try did not go through.
   */
  private watchScreen(on: boolean) {
    if (!on) {
      clearInterval(this.screenTimer)
      this.screenTimer = undefined
      this.screenApplied = null
      this.screenEye?.close()
      this.screenEye = null
      this.slowEncoder = false
      this.slowEncoderTicks = 0
      return
    }
    if (this.screenTimer !== undefined) return
    this.screenTimer = setInterval(() => void this.measureScreen(), SCREEN_TICK_MS)
  }

  private async measureScreen() {
    const track = this.screenTrack()
    if (!track) return
    this.lookAtScreen(track.mediaStreamTrack)
    const { width = 0, height = 0 } = track.mediaStreamTrack.getSettings()
    const applied = this.screenApplied
    if (
      applied?.mode !== this.sendingMode() ||
      applied.width !== width ||
      applied.height !== height ||
      applied.slow !== this.slowEncoder
    )
      await this.applyScreenMode()
    const reports: OutboundVideo[] = []
    try {
      const stats = await track.sender?.getStats()
      stats?.forEach((report: OutboundVideo & { type: string }) => {
        if (report.type === 'outbound-rtp') reports.push(report)
      })
    } catch {
      return
    }
    if (this.screenTrack() !== track) return
    this.noteSlowEncoder(reports)
    const sent = sentScreen(reports)
    const next = sent && { ...sent, fps: sent.fps ? snapFps(sent.fps) : null }
    const previous = this.snapshot.sent
    if (previous?.width !== next?.width || previous?.height !== next?.height || previous?.fps !== next?.fps)
      this.set({ sent: next })
  }

  /**
   * Holds Smooth to 30 frames once the encoder has been software and short of CPU for a few
   * seconds in a row, so the picture keeps its full size (`topFramerate`). It stays so until the
   * share ends: let back up to 60, the same CPU would run out again and the size would drop.
   */
  private noteSlowEncoder(reports: OutboundVideo[]) {
    if (this.slowEncoder) return
    this.slowEncoderTicks = softwareCpuBound(reports) ? this.slowEncoderTicks + 1 : 0
    if (this.slowEncoderTicks < SLOW_ENCODER_TICKS) return
    this.slowEncoder = true
    void this.applyScreenMode()
  }

  /**
   * For checking a share on a real call (`teamspoken.screenStats()` in the browser console):
   * what was asked for, one row per layer as it left over the last second, and a sentence saying
   * what holds it back, if anything does. Whether the capture, the encoder and the upload keep up
   * is something no test without a real screen and a real encoder can say.
   */
  async screenStats() {
    const track = this.screenTrack()
    if (!track) return null
    const [{ readShare, shareNumbers }, reads] = await Promise.all([
      import('./streamNumbers'),
      readTwice(async () => track.sender?.getStats()),
    ])
    const { layers, ...share } = shareNumbers(...reads)
    const { width, height, frameRate } = track.mediaStreamTrack.getSettings()
    const mode = this.sendingMode()
    return {
      chosen: this.snapshot.screenChoice,
      mode,
      codecAskedFor: this.screenCodec,
      h264OnThisDevice: describeEncoder(this.h264),
      hint: track.mediaStreamTrack.contentHint,
      capture: `${width ?? 0}x${height ?? 0}, up to ${Math.round(frameRate ?? 0)} fps`,
      topFps: topFramerate(mode, this.slowEncoder),
      ...share,
      reading: readShare({ layers, ...share }, topFramerate(mode, this.slowEncoder)),
      layers,
    }
  }

  /**
   * The same for the screens I watch (`teamspoken.watchStats()`): one row per stream as it
   * arrived over the last second. Between this and the sharer's numbers, a choppy stream shows
   * where its frames go missing.
   */
  async watchStats() {
    const room = this.room
    const lk = this.lk
    if (!room || !lk) return null
    const { readWatch, watchNumbers } = await import('./streamNumbers')
    const streams = [...room.remoteParticipants.values()].map(async (participant) => {
      const share = participant.getTrackPublication(lk.Track.Source.ScreenShare)
      const track = share?.videoTrack
      if (!share || !track) return null
      const receiver = 'receiver' in track ? track.receiver : undefined
      const numbers = watchNumbers(...(await readTwice(async () => receiver?.getStats())))
      if (!numbers) return null
      // The sharer's layers as LiveKit was told them: the largest is the top one, the smallest the
      // fallback, each in its real size (a wide screen's are wide too).
      const layers = (share.trackInfo?.layers ?? []).map((layer) => layer.width * layer.height)
      const pixels = layers.length ? Math.max(...layers) : 0
      const picture = track.attachedElements[0]?.getBoundingClientRect()
      const dense = window.devicePixelRatio
      return {
        from: participant.name || participant.identity,
        taking: this.snapshot.watchQuality,
        // The stream's size on this screen in real pixels: what LiveKit is told a picture needs.
        picture: picture
          ? `${Math.round(picture.width * dense)}x${Math.round(picture.height * dense)}`
          : 'none',
        ...numbers,
        reading: readWatch(numbers, pixels ? { pixels, fallbackPixels: Math.min(...layers) } : undefined),
      }
    })
    return (await Promise.all(streams)).filter((stream) => stream !== null)
  }

  /**
   * Which way this call's media travels (`teamspoken.connection()` in the console): direct or
   * through the relay, over which protocol, and the round trip. Read from the microphone's sender.
   */
  async connectionPath(): Promise<ConnectionPath | null> {
    const stats = await this.micTrack()?.sender?.getStats()
    return stats ? describePath(stats) : null
  }

  async startAudio() {
    await this.room?.startAudio()
    this.sync()
  }

  async switchDevice(kind: 'audioinput' | 'audiooutput', deviceId: string) {
    await this.room?.switchActiveDevice(kind, deviceId)
  }

  clearError() {
    this.set({ error: null })
  }
}

export const voice = new VoiceSession()
