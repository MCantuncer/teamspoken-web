import type { Participant, RemoteParticipant, RemoteTrack, Room, VideoTrack } from 'livekit-client'
import { api } from '@/api/endpoints'
import { levelVar } from '@/components/Face'
import { getSettings, updateSettings } from '@/features/settings/settingsStore'

export type VoiceStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting'

/** One person in the call, as plain data React can compare. */
export type VoicePerson = {
  identity: string
  name: string
  isLocal: boolean
  muted: boolean
  sharing: boolean
}

/** One live screen share. */
export type VoiceScreen = { identity: string; name: string; isLocal: boolean; track: VideoTrack }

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
/** How often the speaking rings read the audio levels, and how much they smooth them. */
const LEVEL_TICK_MS = 50
const LEVEL_SMOOTHING_MS = 80

/**
 * A volume the page can play: 0 to 1. Playback is an <audio> element, which takes no more than its
 * full volume (a higher value is an error, not a boost).
 */
const clampVolume = (volume: number) => (Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 1)

function readVolumes(): Record<string, number> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(VOLUMES_KEY) ?? '{}')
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
  private snapshot: VoiceSnapshot = { ...IDLE, noiseSuppression: getSettings().noiseSuppression }
  private listeners = new Set<() => void>()
  private volumes = readVolumes()
  private pttHeld = false
  private audioSink: HTMLDivElement | null = null
  private levels = new Map<string, number>()
  private levelTimer: ReturnType<typeof setInterval> | undefined
  private lk: LiveKit | null = null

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
    const { muted, deafened, noiseSuppression } = this.snapshot
    return { ...IDLE, muted, deafened, noiseSuppression }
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
        screens.push({ identity: participant.identity, name, isLocal: participant.isLocal, track })
      }
    }
    this.set({
      people,
      screens,
      screen: room.localParticipant.isScreenShareEnabled,
      audioBlocked: !room.canPlaybackAudio,
    })
  }

  async join(channelId: string, roomId: string) {
    if (this.snapshot.roomId === roomId && this.snapshot.status !== 'idle') return
    await this.leave()
    this.set({ ...this.idle(), status: 'connecting', channelId, roomId })
    const settings = getSettings()
    const lk = await loadLiveKit()
    this.lk = lk
    const room = new lk.Room({
      adaptiveStream: true,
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

  private applyVolume(participant: RemoteParticipant) {
    participant.setVolume(this.snapshot.deafened ? 0 : (this.volumes[participant.identity] ?? 1))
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

  async setScreen(enabled: boolean) {
    // TODO(step 2): Smooth (motion, maintain-framerate, 1080p60, H.264/AV1) and Crisp (detail,
    // maintain-resolution, AV1, 5–15 fps) modes, system/tab audio, simulcast layers. See
    // ARCHITECTURE.md "Media settings". For now: 1080p at up to 60 fps with tab audio where offered.
    await this.room?.localParticipant.setScreenShareEnabled(enabled, {
      audio: true,
      selfBrowserSurface: 'exclude',
      resolution: { width: 1920, height: 1080, frameRate: 60 },
      contentHint: 'motion',
    })
    this.sync()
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
