/**
 * Who is speaking, judged on this device from the sound itself, so the ring lights with the voice.
 *
 * LiveKit's own answer comes from its server: it weighs 400 ms windows, wants 40% of a window loud
 * and looks every 400 ms. Measured against the sound arriving, that is about half a second late
 * (0.7 s at worst), and a short or quiet "OK" never counts at all. So every voice is listened to
 * here, frame by frame (voiceEars.ts).
 */

/** The loudest a voice got, 0 to 1, that counts as speaking (about -30 dB: a quiet voice). */
export const SPEAKING_LEVEL = 0.03
/** Once speaking, a voice this loud still is: the tail of a word does not end it. */
export const STILL_SPEAKING_LEVEL = 0.015
/** The ring stays through the gaps between words. */
export const SPEAKING_HOLD_MS = 350

/** One person's voice: on at the first loud reading, off once it has been quiet for a moment. */
export class SpeakingGate {
  private heardAt: number | null = null

  hear(level: number, now: number): boolean {
    if (level >= (this.heardAt === null ? SPEAKING_LEVEL : STILL_SPEAKING_LEVEL)) this.heardAt = now
    else if (this.heardAt !== null && now - this.heardAt >= SPEAKING_HOLD_MS) this.heardAt = null
    return this.heardAt !== null
  }
}

/** A sound counts as voiced when it repeats itself this closely from one pitch period to the next. */
const VOICED = 0.7
/** The pitch of a speaking voice, in Hz. */
const PITCH = { from: 80, to: 400 }
/** Looked at in coarse steps: enough for a pitch, and a sixth of the samples at 48 kHz. */
const COARSE_HZ = 8000

/**
 * Whether a moment of sound has the pitch of a voice. A vowel repeats itself 80 to 400 times a
 * second; a key press, a click or a fan does not.
 */
export function soundsVoiced(samples: ArrayLike<number>, sampleRate: number): boolean {
  const step = Math.max(1, Math.round(sampleRate / COARSE_HZ))
  const coarse: number[] = []
  for (let at = 0; at + step <= samples.length; at += step) {
    let sum = 0
    for (let i = 0; i < step; i++) sum += samples[at + i] ?? 0
    coarse.push(sum / step)
  }
  const rate = sampleRate / step
  for (let lag = Math.floor(rate / PITCH.to); lag <= Math.ceil(rate / PITCH.from); lag++) {
    let both = 0
    let first = 0
    let second = 0
    for (let i = 0; i + lag < coarse.length; i++) {
      const a = coarse[i] ?? 0
      const b = coarse[i + lag] ?? 0
      both += a * b
      first += a * a
      second += b * b
    }
    // Loud against quiet is the edge of a click, not two periods of a voice.
    if (first === 0 || second === 0 || Math.min(first, second) < 0.1 * Math.max(first, second)) continue
    if (both / Math.sqrt(first * second) >= VOICED) return true
  }
  return false
}

/** How long my ring may run ahead of the noise filter before the filter has to agree. */
export const AHEAD_MS = 250

/**
 * My own ring, a little ahead of the noise filter. The filter needs about a tenth of a second to
 * clean a voice, and I notice that on my own ring. So a voiced sound at the mic lights it at once,
 * and the cleaned sound has to follow within `AHEAD_MS`. If it does not (music, a voice from the
 * speakers), the ring goes off and stays off until the mic has been quiet.
 */
export class EarlyRing {
  private since: number | null = null
  private wrong = false

  hear(level: number, voiced: () => boolean, confirmed: boolean, now: number): boolean {
    if (confirmed) {
      this.since = null
      this.wrong = false
      return true
    }
    if (this.wrong) {
      if (level < STILL_SPEAKING_LEVEL) this.wrong = false
      return false
    }
    if (this.since === null) {
      if (level < SPEAKING_LEVEL || !voiced()) return false
      this.since = now
    }
    if (now - this.since < AHEAD_MS) return true
    this.since = null
    this.wrong = true
    return false
  }
}
