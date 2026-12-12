import { getSettings } from '@/features/settings/settingsStore'

/**
 * The app's sounds: a few soft notes each, made here from sine waves instead of shipped as files,
 * so they cost nothing to load and all come from one voice. Every note is a sine with a quiet
 * octave over it, struck fast and left to ring out, like a small bell heard from the next room.
 */
export type SoundId = 'join' | 'leave' | 'message' | 'mention' | 'stream'

/** A note: its pitch (Hz), when it starts (s), how long it rings (s) and how loud (0 to 1). */
type Note = { hz: number; at: number; ring: number; level: number }

const note = (hz: number, at: number, ring = 0.32, level = 1): Note => ({ hz, at, ring, level })

/* Pitches from one pentatonic set (D major: D E F# A B), so any two sounds agree when they overlap. */
const D5 = 587.33
const E5 = 659.25
const FS5 = 739.99
const A5 = 880
const B5 = 987.77
const D6 = 1174.66

export const SOUNDS: Record<SoundId, Note[]> = {
  // Someone arrives: two notes, rising.
  join: [note(FS5, 0, 0.26, 0.8), note(B5, 0.085, 0.36)],
  // Someone goes: the same two, falling.
  leave: [note(B5, 0, 0.24, 0.8), note(FS5, 0.085, 0.34, 0.9)],
  // A message in a room that is not in sight: one low, short note.
  message: [note(A5, 0, 0.22, 0.7)],
  // A message that names me: two quick notes, a fourth apart, brighter than a plain message.
  mention: [note(A5, 0, 0.2, 0.8), note(D6, 0.07, 0.4)],
  // A screen share starts in my call: three notes, opening upward.
  stream: [note(D5, 0, 0.24, 0.7), note(A5, 0.08, 0.26, 0.8), note(E5 * 2, 0.16, 0.42, 0.9)],
}

/** The loudest the sounds get: well under a voice in a call. */
const MASTER = 0.16

/** Schedules a sound's notes on a context, from `start`. Shared by the app and the preview files. */
export function schedule(context: BaseAudioContext, notes: Note[], start: number, master = MASTER) {
  for (const { hz, at, ring, level } of notes) {
    const from = start + at
    const envelope = context.createGain()
    envelope.gain.setValueAtTime(0, from)
    envelope.gain.linearRampToValueAtTime(master * level, from + 0.008)
    envelope.gain.exponentialRampToValueAtTime(0.0001, from + ring)
    envelope.connect(context.destination)
    for (const [partial, share] of [
      [1, 1],
      [2, 0.18],
    ] as const) {
      const tone = context.createOscillator()
      const gain = context.createGain()
      tone.type = 'sine'
      tone.frequency.value = hz * partial
      gain.gain.value = share
      tone.connect(gain).connect(envelope)
      tone.start(from)
      tone.stop(from + ring + 0.02)
    }
  }
}

let context: AudioContext | null = null
let sink = ''

/** Sounds go to the speaker picked in Settings, where the browser can send them there. */
function follow(audio: AudioContext) {
  const wanted = getSettings().outputDeviceId
  const id = wanted === 'default' ? '' : wanted
  if (id === sink) return
  sink = id
  const withSink = audio as AudioContext & { setSinkId?: (id: string) => Promise<void> }
  void withSink.setSinkId?.(id).catch(() => {})
}

/**
 * Plays a sound, unless sounds are off in Settings. A browser lets a page make sound only after
 * the person has pressed something in it: before that, nothing plays and nothing is queued.
 */
export function play(id: SoundId) {
  if (!getSettings().sounds || typeof AudioContext === 'undefined') return
  try {
    context ??= new AudioContext({ latencyHint: 'interactive' })
    const audio = context
    follow(audio)
    const go = () => schedule(audio, SOUNDS[id], audio.currentTime + 0.01)
    if (audio.state === 'running') go()
    else void audio.resume().then(go, () => {})
  } catch {
    // No sound is never worth an error.
  }
}
