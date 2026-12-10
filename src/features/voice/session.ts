import type {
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
import {
  chooseCodec,
  type EncoderAnswer,
  H264_QUESTION,
  LOW_LAYER_FRAME,
  type OutboundVideo,
  SCREEN_AUDIO_BITRATE,
  SCREEN_CAPTURE,
  SCREEN_PROFILES,
  type ScreenCodec,
  type ScreenMode,
  type SentScreen,
  senderEncodings,
  sentScreen,
  snapFps,
} from './screenShare'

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
  deafened: boolean
  /** Placeholder for the ML filter (ARCHITECTURE.md, step 3): today the browser's own suppression. */
  noiseSuppression: boolean
  /** Whether my screen is shared. */
  screen: boolean
  /** How my screen is sent: Smooth for games and video, Crisp for text and code. */
  screenMode: ScreenMode
  /** What of my screen is leaving this device right now, measured; null while nothing is. */
  sent: SentScreen | null
  /** The browser blocked playback until the next click. */
  audioBlocked: boolean
  error: string | null
  people: VoicePerson[]
  /** Identities speaking right now (LiveKit's active speakers). */
  speaking: ReadonlySet<string>
  screens: VoiceScreen[]
}

type LiveKit = typeof import('livekit-client')

/**
 * livekit-client is loaded on the first join, so the app starts without it. In the demo call
 * (`pnpm dev:demo`) a stand-in takes its place; a normal build drops that branch and its file.
 */
let livekit: Promise<LiveKit> | null = null
const loadLiveKit = () => {
  livekit ??= __DEMO_CALL__
    ? (import('@/dev/demoCall') as unknown as Promise<LiveKit>)
    : import('livekit-client')
  return livekit
}

const VOLUMES_KEY = 'teamspoken.volumes'
const STREAM_VOLUMES_KEY = 'teamspoken.streamVolumes'
/** How often the speaking rings read the audio levels, and how much they smooth them. */
const LEVEL_TICK_MS = 50
const LEVEL_SMOOTHING_MS = 80
/** How often my own share is measured, and its mode re-applied if the shared window changed size. */
const SCREEN_TICK_MS = 1000

/** Does this device encode H.264 in hardware? Null when the browser cannot say. */
async function askH264(): Promise<EncoderAnswer> {
  try {
    return await navigator.mediaCapabilities.encodingInfo(H264_QUESTION)
  } catch {
    return null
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
  deafened: false,
  noiseSuppression: true,
  screen: false,
  screenMode: 'smooth',
  sent: null,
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
    screenMode: getSettings().screenMode,
  }
  private listeners = new Set<() => void>()
  private volumes = readVolumes(VOLUMES_KEY)
  /** The sound of each person's shared screen, apart from their voice. */
  private streamVolumes = readVolumes(STREAM_VOLUMES_KEY)
  private pttHeld = false
  private audioSink: HTMLDivElement | null = null
  private levels = new Map<string, number>()
  private levelTimer: ReturnType<typeof setInterval> | undefined
  private lk: LiveKit | null = null
  /** Decided when the call connects, so Share screen can go straight to the browser's picker. */
  private screenCodec: ScreenCodec = 'vp8'
  private screenTimer: ReturnType<typeof setInterval> | undefined
  /** The mode and source height the sender's parameters were last set for. */
  private screenApplied: { mode: ScreenMode; lines: number } | null = null

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getSnapshot = () => this.snapshot

  private set(patch: Partial<VoiceSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch }
    for (const listener of this.listeners) listener()
  }

  /** The state a call returns to when it ends: my own choices stay. */
  private idle(): VoiceSnapshot {
    const { muted, deafened, noiseSuppression, screenMode } = this.snapshot
    return { ...IDLE, muted, deafened, noiseSuppression, screenMode }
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
    this.set({ ...this.idle(), status: 'connecting', channelId, roomId })
    const settings = getSettings()
    const lk = await loadLiveKit()
    this.lk = lk
    const room = new lk.Room({
      // Each viewer gets the layer their own screen can show: its real pixels, not CSS pixels, so
      // a Retina display is sent the full picture rather than the 720p layer scaled up.
      adaptiveStream: { pixelDensity: 'screen' },
      dynacast: true,
      audioCaptureDefaults: {
        deviceId: settings.inputDeviceId,
        echoCancellation: true,
        noiseSuppression: this.snapshot.noiseSuppression,
        autoGainControl: true,
      },
      audioOutput: { deviceId: settings.outputDeviceId },
    })
    this.room = room
    this.bind(room, lk)
    // A newer join (or a leave) replaced this one while it was on its way.
    const superseded = () => this.room !== room
    try {
      const { token, url } = await api.voiceToken(roomId)
      if (superseded()) throw new Error('Voice join was cancelled')
      await room.connect(url, token)
      if (superseded()) throw new Error('Voice join was cancelled')
      // Joining is a click, so playback is allowed now.
      await room.startAudio()
      this.set({ status: 'connected' })
      void askH264().then((answer) => {
        this.screenCodec = chooseCodec(answer)
      })
      this.startLevels()
      await this.applyMic()
      this.sync()
    } catch (error) {
      if (!superseded()) {
        this.room = null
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
    this.stopLevels()
    this.watchScreen(false)
    if (room) await room.disconnect()
    this.audioSink?.replaceChildren()
    this.set(this.idle())
  }

  private bind(room: Room, { RoomEvent, Track }: LiveKit) {
    room
      .on(RoomEvent.ParticipantConnected, (participant) => {
        this.applyVolume(participant)
        this.sync()
      })
      .on(RoomEvent.ParticipantDisconnected, this.sync)
      .on(RoomEvent.TrackSubscribed, (track, _publication, participant) => {
        if (track.kind === Track.Kind.Audio) this.attachAudio(track)
        this.applyVolume(participant)
        this.sync()
      })
      .on(RoomEvent.TrackUnsubscribed, (track) => {
        for (const element of track.detach()) element.remove()
        this.sync()
      })
      .on(RoomEvent.TrackPublished, this.sync)
      .on(RoomEvent.TrackUnpublished, this.sync)
      .on(RoomEvent.TrackMuted, this.sync)
      .on(RoomEvent.TrackUnmuted, this.sync)
      .on(RoomEvent.LocalTrackPublished, this.sync)
      .on(RoomEvent.LocalTrackUnpublished, this.sync)
      .on(RoomEvent.AudioPlaybackStatusChanged, this.sync)
      .on(RoomEvent.ParticipantNameChanged, this.sync)
      .on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
        this.set({ speaking: new Set(speakers.map((speaker) => speaker.identity)) })
      })
      .on(RoomEvent.Reconnecting, () => this.set({ status: 'reconnecting' }))
      .on(RoomEvent.Reconnected, () => this.set({ status: 'connected' }))
      .on(RoomEvent.Disconnected, () => {
        if (this.room === room) void this.leave()
      })
  }

  /**
   * Writes each person's audio level (0–1, ~80 ms smoothing) to a CSS variable on the document,
   * so the speaking rings breathe without a React render. Under reduced motion the ring is a
   * static on, so the level stays at 1.
   */
  private startLevels() {
    this.stopLevels()
    const root = document.documentElement
    this.levelTimer = setInterval(() => {
      const room = this.room
      if (!room) return
      const still = reducedMotion()
      const blend = 1 - Math.exp(-LEVEL_TICK_MS / LEVEL_SMOOTHING_MS)
      for (const participant of [room.localParticipant, ...room.remoteParticipants.values()]) {
        // Speech sits low on LiveKit's scale: lift it so normal talk reads.
        const target = Math.min(1, Math.sqrt(participant.audioLevel) * 1.4)
        const previous = this.levels.get(participant.identity) ?? 0
        const level = previous + (target - previous) * blend
        this.levels.set(participant.identity, level)
        root.style.setProperty(levelVar(participant.identity), still ? '1' : level.toFixed(3))
      }
    }, LEVEL_TICK_MS)
  }

  private stopLevels() {
    clearInterval(this.levelTimer)
    for (const identity of this.levels.keys())
      document.documentElement.style.removeProperty(levelVar(identity))
    this.levels.clear()
  }

  private attachAudio(track: RemoteTrack) {
    if (!this.audioSink) {
      this.audioSink = document.createElement('div')
      this.audioSink.hidden = true
      document.body.append(this.audioSink)
    }
    this.audioSink.append(track.attach())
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
    if (streamAudio) participant.setVolume(deafened ? 0 : (this.streamVolumes[identity] ?? 1), streamAudio)
  }

  /** The mic is open when not muted, not deafened, and (with push-to-talk) while the key is held. */
  private async applyMic() {
    const room = this.room
    if (!room || this.snapshot.status === 'idle' || this.snapshot.status === 'connecting') return
    const { muted, deafened } = this.snapshot
    const open = !muted && !deafened && (!getSettings().pushToTalk || this.pttHeld)
    if (room.localParticipant.isMicrophoneEnabled !== open) {
      try {
        await room.localParticipant.setMicrophoneEnabled(open)
      } catch (error) {
        this.set({ error: error instanceof Error ? error.message : 'Microphone unavailable', muted: true })
      }
    }
    this.sync()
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
   * Turns noise suppression on or off: remembered on this device and applied to the live mic.
   * Today it is the browser's own suppression; DeepFilterNet replaces it in step 3.
   */
  async setNoiseSuppression(on: boolean) {
    updateSettings({ noiseSuppression: on })
    this.set({ noiseSuppression: on })
    const source = this.lk?.Track.Source.Microphone
    const track = source && this.room?.localParticipant.getTrackPublication(source)?.audioTrack
    try {
      await track?.restartTrack({
        deviceId: getSettings().inputDeviceId,
        echoCancellation: true,
        autoGainControl: true,
        noiseSuppression: on,
      })
    } catch {
      // The flag still applies from the next join.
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
   * Starts or stops sharing my screen. The browser captures the same thing in both modes
   * (screenShare.ts); the mode decides what is encoded from it, and can change while sharing.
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
    const profile = SCREEN_PROFILES[this.snapshot.screenMode]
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
      resolution: { ...SCREEN_CAPTURE },
      contentHint: profile.hint,
    }
    const publish: TrackPublishOptions = {
      videoCodec: this.screenCodec,
      screenShareEncoding: { maxBitrate: profile.top.maxBitrate, maxFramerate: profile.top.maxFramerate },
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

  /** Smooth or Crisp: remembered on this device, and applied to a share that is already live. */
  setScreenMode(mode: ScreenMode) {
    if (mode === this.snapshot.screenMode) return
    updateSettings({ screenMode: mode })
    this.set({ screenMode: mode })
    void this.applyScreenMode()
  }

  private screenTrack(): LocalVideoTrack | undefined {
    const source = this.lk?.Track.Source.ScreenShare
    return source && this.room?.localParticipant.getTrackPublication(source)?.videoTrack
  }

  /**
   * Puts the mode on the live share without a new capture or a new publish, so nobody watching
   * sees a break: the encoder's hint, what gives way first, and each layer's size, rate and
   * bitrate. LiveKit only switches layers on and off after this, it does not put these back.
   */
  private async applyScreenMode() {
    const track = this.screenTrack()
    if (!track) return
    const mode = this.snapshot.screenMode
    const profile = SCREEN_PROFILES[mode]
    const media = track.mediaStreamTrack
    const { width = 0, height = 0 } = media.getSettings()
    const lines = Math.min(width, height)
    try {
      if ('contentHint' in media) media.contentHint = profile.hint
      await track.setDegradationPreference(profile.degradation)
      const sender = track.sender
      if (!sender) return
      const parameters = sender.getParameters()
      const next = senderEncodings(mode, lines, parameters.encodings.length)
      parameters.encodings.forEach((encoding, index) => {
        Object.assign(encoding, next[index])
      })
      await sender.setParameters(parameters)
      this.screenApplied = { mode, lines }
    } catch {
      // The sender was busy with a change of LiveKit's own: the next tick tries again.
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
      return
    }
    if (this.screenTimer !== undefined) return
    this.screenTimer = setInterval(() => void this.measureScreen(), SCREEN_TICK_MS)
  }

  private async measureScreen() {
    const track = this.screenTrack()
    if (!track) return
    const { width = 0, height = 0 } = track.mediaStreamTrack.getSettings()
    const applied = this.screenApplied
    if (applied?.mode !== this.snapshot.screenMode || applied.lines !== Math.min(width, height))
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
    const sent = sentScreen(reports)
    const next = sent && { ...sent, fps: sent.fps ? snapFps(sent.fps) : null }
    const previous = this.snapshot.sent
    if (previous?.width !== next?.width || previous?.height !== next?.height || previous?.fps !== next?.fps)
      this.set({ sent: next })
  }

  /**
   * For checking a share on a real call (`teamspoken.screenStats()` in the console of a dev
   * build): what was asked for, and one row per layer as the browser reports it. `hardware` and
   * `limitedBy` say whether the encoder keeps up, which no test without a real encoder can.
   */
  async screenStats() {
    const track = this.screenTrack()
    if (!track) return null
    const stats = await track.sender?.getStats()
    const layers: Record<string, unknown>[] = []
    stats?.forEach((report) => {
      if (report.type !== 'outbound-rtp') return
      layers.push({
        layer: report.rid ?? 'only',
        active: report.active,
        codec: stats.get(report.codecId)?.mimeType,
        encoder: report.encoderImplementation,
        hardware: report.powerEfficientEncoder,
        size: `${report.frameWidth ?? 0}x${report.frameHeight ?? 0}`,
        fps: report.framesPerSecond,
        targetKbps: Math.round((report.targetBitrate ?? 0) / 1000),
        limitedBy: report.qualityLimitationReason,
      })
    })
    const { width, height, frameRate } = track.mediaStreamTrack.getSettings()
    return {
      mode: this.snapshot.screenMode,
      codecAskedFor: this.screenCodec,
      hint: track.mediaStreamTrack.contentHint,
      captured: `${width ?? 0}x${height ?? 0} at ${Math.round(frameRate ?? 0)} fps`,
      layers,
    }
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
