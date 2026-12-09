import type { Participant, RemoteParticipant, RemoteTrack, Room } from 'livekit-client'
import { api } from '@/api/endpoints'
import { getSettings } from '@/features/settings/settingsStore'

export type VoiceStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting'

export type VoiceSnapshot = {
  status: VoiceStatus
  roomId: string | null
  /** The user's own choice; push-to-talk and deafen can still keep the mic closed. */
  muted: boolean
  deafened: boolean
  /** Whether the mic is sending right now. */
  live: boolean
  camera: boolean
  screen: boolean
  /** The browser blocked playback until the next click. */
  audioBlocked: boolean
  error: string | null
  participants: Participant[]
}

type LiveKit = typeof import('livekit-client')

/** livekit-client is loaded on the first join, so the app starts without it. */
let livekit: Promise<LiveKit> | null = null
const loadLiveKit = () => {
  livekit ??= import('livekit-client')
  return livekit
}

const VOLUMES_KEY = 'teamspoken.volumes'

function readVolumes(): Record<string, number> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(VOLUMES_KEY) ?? '{}')
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {}
  } catch {
    return {}
  }
}

const IDLE: VoiceSnapshot = {
  status: 'idle',
  roomId: null,
  muted: false,
  deafened: false,
  live: false,
  camera: false,
  screen: false,
  audioBlocked: false,
  error: null,
  participants: [],
}

/**
 * The one voice call of this tab, outside React. Components read it through `useVoice()`
 * (useSyncExternalStore), so a LiveKit event re-renders only what reads the snapshot.
 */
class VoiceSession {
  private room: Room | null = null
  private snapshot: VoiceSnapshot = IDLE
  private listeners = new Set<() => void>()
  private volumes = readVolumes()
  private pttHeld = false
  private audioSink: HTMLDivElement | null = null

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getSnapshot = () => this.snapshot

  get currentRoom() {
    return this.room
  }

  private set(patch: Partial<VoiceSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch }
    for (const listener of this.listeners) listener()
  }

  /** Re-reads what LiveKit knows: participants and the local tracks. */
  private sync = () => {
    const room = this.room
    if (!room) return
    const local = room.localParticipant
    this.set({
      participants: [local, ...room.remoteParticipants.values()],
      camera: local.isCameraEnabled,
      screen: local.isScreenShareEnabled,
      live: local.isMicrophoneEnabled,
      audioBlocked: !room.canPlaybackAudio,
    })
  }

  async join(roomId: string) {
    if (this.snapshot.roomId === roomId && this.snapshot.status !== 'idle') return
    await this.leave()
    this.set({ ...IDLE, status: 'connecting', roomId, muted: this.snapshot.muted })
    const settings = getSettings()
    const lk = await loadLiveKit()
    const room = new lk.Room({
      adaptiveStream: true,
      dynacast: true,
      audioCaptureDefaults: {
        deviceId: settings.inputDeviceId,
        echoCancellation: true,
        noiseSuppression: true,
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
      await this.applyMic()
      this.sync()
    } catch (error) {
      if (!superseded()) {
        this.room = null
        await room.disconnect()
      }
      // A failed connect also fires Disconnected (which already went idle): still say why.
      if (this.room === null) {
        this.set({
          ...IDLE,
          muted: this.snapshot.muted,
          error: error instanceof Error ? error.message : 'Could not join voice',
        })
      }
      throw error
    }
  }

  async leave() {
    const room = this.room
    this.room = null
    this.pttHeld = false
    if (room) await room.disconnect()
    this.audioSink?.replaceChildren()
    this.set({ ...IDLE, muted: this.snapshot.muted, deafened: this.snapshot.deafened })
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
      .on(RoomEvent.TrackMuted, this.sync)
      .on(RoomEvent.TrackUnmuted, this.sync)
      .on(RoomEvent.LocalTrackPublished, this.sync)
      .on(RoomEvent.LocalTrackUnpublished, this.sync)
      .on(RoomEvent.AudioPlaybackStatusChanged, this.sync)
      .on(RoomEvent.Reconnecting, () => this.set({ status: 'reconnecting' }))
      .on(RoomEvent.Reconnected, () => this.set({ status: 'connected' }))
      .on(RoomEvent.Disconnected, () => {
        if (this.room === room) void this.leave()
      })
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

  setVolume(identity: string, volume: number) {
    this.volumes = { ...this.volumes, [identity]: volume }
    localStorage.setItem(VOLUMES_KEY, JSON.stringify(this.volumes))
    const participant = this.room?.remoteParticipants.get(identity)
    if (participant) this.applyVolume(participant)
  }

  async setCamera(enabled: boolean) {
    await this.room?.localParticipant.setCameraEnabled(enabled, { resolution: { width: 1280, height: 720 } })
    this.sync()
  }

  async setScreen(enabled: boolean) {
    // TODO(step 2): Smooth (motion, maintain-framerate, 1080p60, H.264/AV1) and Crisp (detail,
    // maintain-resolution, AV1, 5–15 fps) modes, system/tab audio, simulcast layers. See
    // ARCHITECTURE.md "Media settings". For now: the browser's defaults with tab audio where offered.
    await this.room?.localParticipant.setScreenShareEnabled(enabled, {
      audio: true,
      selfBrowserSurface: 'exclude',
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
