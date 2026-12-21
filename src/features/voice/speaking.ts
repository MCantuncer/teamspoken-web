/**
 * Who is speaking, judged on this device from the sound itself, so the ring lights with the voice.
 *
 * LiveKit's own answer comes from its server: it weighs 400 ms windows, wants 40% of a window loud
 * and looks every 400 ms. Measured against the sound arriving, that is about half a second late
 * (0.7 s at worst), and a short or quiet "OK" never counts at all. The browser already measures
 * every voice it plays, about ten times a second, in the call's own counters: reading them adds
 * nothing to the audio path.
 */

/** The loudest a voice got, 0 to 1, that counts as speaking (about -30 dB: a quiet voice). */
export const SPEAKING_LEVEL = 0.03
/** Once speaking, a voice this loud still is: the tail of a word does not end it. */
export const STILL_SPEAKING_LEVEL = 0.015
/** The ring stays through the gaps between words. */
export const SPEAKING_HOLD_MS = 350

/** The level of the voice a track carries (0 to 1). Undefined where the browser does not say. */
export function voiceLevel(stats: Iterable<Record<string, unknown>>): number | undefined {
  for (const stat of stats) {
    // Received: what is played here. Sent: my mic, after the noise filter.
    if (stat.type !== 'inbound-rtp' && stat.type !== 'media-source') continue
    if (typeof stat.audioLevel === 'number' && Number.isFinite(stat.audioLevel)) return stat.audioLevel
  }
  return undefined
}

/** One person's voice: on at the first loud reading, off once it has been quiet for a moment. */
export class SpeakingGate {
  private heardAt: number | null = null

  hear(level: number, now: number): boolean {
    if (level >= (this.heardAt === null ? SPEAKING_LEVEL : STILL_SPEAKING_LEVEL)) this.heardAt = now
    else if (this.heardAt !== null && now - this.heardAt >= SPEAKING_HOLD_MS) this.heardAt = null
    return this.heardAt !== null
  }
}
