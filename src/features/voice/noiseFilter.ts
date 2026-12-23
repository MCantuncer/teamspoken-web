import {
  createDeepFilterNetAudioWorklet,
  DEEPFILTERNET_SAMPLE_RATE,
  type DeepFilterNetAudioWorkletHandle,
  type LoadReport,
} from '@workadventure/noise-suppression/deepfilternet'
import type { AudioProcessorOptions, Track, TrackProcessor } from 'livekit-client'

/**
 * The noise filter: DeepFilterNet3, a speech model that runs on this device, between the mic and
 * the call. Nothing leaves the machine unfiltered and nothing is sent anywhere else. It removes
 * what the browser's own suppression lets through: a keyboard, a tap on the desk, a fan, a street.
 *
 * It is a LiveKit track processor: the call sends `processedTrack`, and LiveKit hands over the new
 * mic whenever it is reopened (another device, an unmute after the device was released).
 *
 * The model and its engine (about 12 MB over the wire, cached by the browser afterwards) come from
 * this app's own files, through `@workadventure/noise-suppression`. Everything here loads on the
 * first join with noise suppression on, not with the app.
 */

/** What the filter adds to the voice's way out, in milliseconds: the model, reframing, the gate. */
export const NOISE_FILTER_DELAY_MS = 71

export const NOISE_FILTER_NAME = 'deepfilternet3'

/** What the model costs on this device: the share of real time it takes, per 2 s of audio. */
export type NoiseFilterLoad = LoadReport

export type NoiseFilterOptions = {
  /** The device cannot run the model in real time (the share of real time it took). */
  onOverload: (load: number) => void
  /** Once, after ten seconds of audio: what the model costs on this device. */
  onLoad?: (load: NoiseFilterLoad) => void
}

/** An AudioWorklet and WebAssembly are all it needs: every current browser has both. */
export const noiseFilterSupported = () =>
  typeof AudioContext !== 'undefined' &&
  typeof AudioWorkletNode !== 'undefined' &&
  typeof WebAssembly !== 'undefined'

export class NoiseFilter implements TrackProcessor<Track.Kind.Audio, AudioProcessorOptions> {
  name = NOISE_FILTER_NAME
  processedTrack?: MediaStreamTrack
  /** The mic as it comes in, before the filter. */
  input: MediaStreamTrack | null = null

  private context: AudioContext | null = null
  private worklet: DeepFilterNetAudioWorkletHandle | null = null
  private source: MediaStreamAudioSourceNode | null = null
  private preparing: Promise<void> | null = null
  /** Destroyed (by LiveKit with its mic, or by the call ending): it cannot run again. */
  destroyed = false

  constructor(private options: NoiseFilterOptions) {}

  /**
   * Downloads and compiles the model and builds the audio graph, ready for a mic. Separate from
   * `init` so the mic keeps its current route until this has worked: a failure here (offline, a
   * blocked file, no memory) costs nothing.
   */
  prepare() {
    this.preparing ??= this.build()
    return this.preparing
  }

  private async build() {
    // The model works at 48 kHz, whatever the mic's own rate: the context resamples.
    const context = new AudioContext({ sampleRate: DEEPFILTERNET_SAMPLE_RATE, latencyHint: 'interactive' })
    this.context = context
    try {
      const worklet = await createDeepFilterNetAudioWorklet(context, {
        // Two speech frames in a row before the gate opens: a single tap the model let through
        // does not open it. The gate's 30 ms of lookahead keeps the start of every word.
        minSpeechFrames: 2,
        // The mic comes in without the browser's gain (see CAPTURE in session.ts): the voice is
        // levelled here, after the model, so noise and speaker bleed are not raised with it.
        postGain: true,
        // Out only when it truly cannot keep up: two 2 s windows over 85% of real time. At 50% a
        // friend's Mac beside a game fell back with a median of 28% and spikes to 60%, which the
        // audio thread absorbs.
        maxLoad: 0.85,
        onOverload: (load) => this.options.onOverload(load),
        onLoadReport: this.options.onLoad,
        loadReportAfterMs: 10_000,
      })
      this.worklet = worklet
      const destination = context.createMediaStreamDestination()
      worklet.node.connect(destination)
      await worklet.ready
      this.processedTrack = destination.stream.getAudioTracks()[0]
      if (!this.processedTrack) throw new Error('The noise filter produced no audio track')
    } catch (error) {
      await this.destroy()
      throw error
    }
  }

  init = async ({ track }: AudioProcessorOptions) => {
    await this.prepare()
    this.listenTo(track)
  }

  restart = async ({ track }: AudioProcessorOptions) => {
    this.listenTo(track)
  }

  private listenTo(track: MediaStreamTrack) {
    const { context, worklet } = this
    if (!context || !worklet) throw new Error('The noise filter is not ready')
    this.input = track
    this.source?.disconnect()
    this.source = context.createMediaStreamSource(new MediaStream([track]))
    this.source.connect(worklet.node)
    // A context made after the click that started the call may wait for this.
    if (context.state === 'suspended') void context.resume().catch(() => {})
  }

  destroy = async () => {
    this.destroyed = true
    this.input = null
    this.source?.disconnect()
    this.source = null
    this.worklet?.dispose()
    this.worklet = null
    this.processedTrack?.stop()
    this.processedTrack = undefined
    const context = this.context
    this.context = null
    // Closing the context is what frees the model's memory.
    if (context && context.state !== 'closed') await context.close().catch(() => {})
  }
}
