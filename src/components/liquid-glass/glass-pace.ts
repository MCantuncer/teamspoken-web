/** A frame this late (ms) is a freeze: the page was busy, nothing was drawn. */
const FREEZE_FROM = 60
/** What a freeze counts for: one ordinary frame. */
const ONE_FRAME = 1000 / 60
/** The most a turn may be put off by freezes (ms). A device that is slow all along keeps the real time from there. */
const MOST_HELD = 800

/**
 * The time a page turn is drawn by. On the wall's clock a turn that froze for 200 ms came back
 * 200 ms further on: the ring stood still, then was somewhere else. On this one a freeze counts
 * for one frame, so the ring goes on from where it stood.
 */
export function pacedClock(start: number) {
  let seen = start
  let now = start
  let held = 0
  return {
    /** The turn's own time. */
    get now() {
      return now
    },
    /** A frame is drawn at `real`: the turn's time for it. */
    frame(real: number) {
      const gap = Math.max(0, real - seen)
      seen = real
      if (gap < FREEZE_FROM || held >= MOST_HELD) now += gap
      else {
        now += ONE_FRAME
        held += gap - ONE_FRAME
      }
      return now
    },
    /** A new stretch of the turn: what earlier freezes took no longer counts. */
    fresh() {
      held = 0
    },
  }
}
