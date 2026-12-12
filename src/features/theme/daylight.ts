/**
 * The theme's light follows the day. From 06:00 to 20:00 it crosses the top of the canvas the way
 * daylight crosses a room, from the left in the morning to the right in the evening, strongest at
 * one o'clock; at night it rests in the middle, low. Both ends meet the night's values, so nothing
 * ever jumps.
 */

const DAWN = 6
const DUSK = 20
const NIGHT = 0.6
const NOON = 1.25
/** How far the light leans to a side at most, in parts in a hundred of the canvas's width. */
const LEAN = 14

export type Daylight = {
  /** Where the light sits: parts in a hundred of the width, left (negative) to right. */
  shift: number
  /** Its strength, times the theme's own. */
  strength: number
}

/** The light at `hours` of the person's own clock (13.5 is half past one). */
export function daylightAt(hours: number): Daylight {
  if (hours <= DAWN || hours >= DUSK) return { shift: 0, strength: NIGHT }
  const p = (hours - DAWN) / (DUSK - DAWN)
  return {
    shift: -LEAN * Math.sin(2 * Math.PI * p),
    strength: NIGHT + (NOON - NIGHT) * Math.sin(Math.PI * p),
  }
}

/** A glow (`hsl(h s% l% / a)`) at a strength: its own colour, its alpha scaled. */
export const lit = (glow: string, strength: number) =>
  glow.replace(/\/\s*([\d.]+)\)/, (_, alpha) => `/ ${(Number(alpha) * strength).toFixed(3)})`)
