import { soundsVoiced } from './speaking'

/**
 * Hears how loud each voice in the call is at this very moment, for the speaking rings.
 *
 * Each track is listened to beside the way it takes to the speakers or to the call, never in it:
 * an analyser that nothing is connected to makes no sound and changes none. Playback stays with
 * the <audio> elements, so echo cancelling still knows what is played.
 *
 * The browser's own counters (`getStats`) carry a level too, but refresh it about ten times a
 * second: a ring driven by them trailed the voice by up to 0.15 s, which people see.
 */

/** Samples looked at per reading: about 21 ms, a little more than the time between two frames. */
const WINDOW = 1024

type Ear = { track: MediaStreamTrack; source: MediaStreamAudioSourceNode; analyser: AnalyserNode }

export class VoiceEars {
  private context: AudioContext | null = null
  private ears = new Map<string, Ear>()
  private samples = new Float32Array(WINDOW)

  /** Called from the click on Join, which is what lets a page start its audio. */
  open() {
    if (this.context || typeof AudioContext === 'undefined') return
    try {
      this.context = new AudioContext()
      void this.context.resume().catch(() => {})
    } catch {
      // No audio device: the rings follow the server's word instead.
    }
  }

  /** The peak of a voice over the last moment, 0 to 1. Undefined while it can't be heard. */
  level(name: string, track: MediaStreamTrack): number | undefined {
    const { context, samples } = this
    if (context?.state !== 'running') return undefined
    let ear = this.ears.get(name)
    // A new mic, or the noise filter coming in or out: the voice is on another track now.
    if (ear?.track !== track) {
      this.drop(name)
      if (track.readyState !== 'live') return undefined
      const source = context.createMediaStreamSource(new MediaStream([track]))
      const analyser = context.createAnalyser()
      analyser.fftSize = WINDOW
      source.connect(analyser)
      ear = { track, source, analyser }
      this.ears.set(name, ear)
    }
    ear.analyser.getFloatTimeDomainData(samples)
    let peak = 0
    for (const sample of samples) peak = Math.max(peak, Math.abs(sample))
    return peak
  }

  /** Whether the sound last measured by `level` has the pitch of a voice. */
  voiced = () => !!this.context && soundsVoiced(this.samples, this.context.sampleRate)

  /** Stops listening to everyone who is no longer in the call. */
  keep(identities: ReadonlySet<string>) {
    for (const identity of this.ears.keys()) if (!identities.has(identity)) this.drop(identity)
  }

  close() {
    for (const identity of [...this.ears.keys()]) this.drop(identity)
    void this.context?.close().catch(() => {})
    this.context = null
  }

  private drop(identity: string) {
    const ear = this.ears.get(identity)
    ear?.source.disconnect()
    ear?.analyser.disconnect()
    this.ears.delete(identity)
  }
}
