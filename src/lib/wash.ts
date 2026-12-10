import { useEffect, useSyncExternalStore } from 'react'
import { hueOf as hueOfHex } from '@/lib/portrait/portrait'

/**
 * The light laid behind the stage. A room is lit by who is in it: with people in its call and no
 * screen live, the canvas takes two soft lights from their hues (12%). While a screen is live,
 * its picture lights the canvas instead: a frame of the shared video is read once a second through
 * a tiny canvas, and its two main colours become the two lights, at 18% at most. An empty room is
 * the neutral near-black. The canvas crossfades every change over 1.2 s (CSS, off under reduced
 * motion), and the glass controls refract whatever light is there.
 */

/** What the canvas shows when the wash has nothing to read. */
export const neutralWash = 'rgb(11 11 12 / 0)'

export type Wash = { left: string; right: string }
const neutral: Wash = { left: neutralWash, right: neutralWash }

let current: Wash = neutral
const listeners = new Set<() => void>()

function setWash(next: Wash) {
  if (next.left === current.left && next.right === current.right) return
  current = next
  for (const listener of listeners) listener()
}

/** The current wash, for the app's root to paint. */
export function useWash(): Wash {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => current,
  )
}

const W = 48
const H = 27

/**
 * A hue as one of the canvas's two soft lights: quieter than a stream's (12%, not 18%). Dimmed
 * on a dark canvas, warm hues go muddy (orange turns brown, yellow-green turns olive), so the
 * light keeps to the tones that stay clean there: reds, oranges and ambers lean to rose
 * (345–320°), yellows, limes and greens to emerald (150–170°), and everything from teal through
 * blue and violet to pink is the hue itself.
 */
export function hueLight(hue: number, alpha = 0.12) {
  const turned = ((hue % 360) + 360) % 360
  const fromRed = (turned + 15) % 360
  const clean =
    fromRed < 75 ? 345 - (fromRed / 75) * 25 : turned < 170 ? 150 + ((turned - 60) / 110) * 20 : turned
  return `hsl(${Math.round(clean)} 72% 62% / ${alpha})`
}

/**
 * The two lights of one colour (a channel's): its own hue and a near neighbour, each at 8%
 * because they are close enough in hue to add up where they overlap.
 */
export function colorWash(color: string): Wash {
  const hue = hueOfHex(color)
  return { left: hueLight(hue, 0.08), right: hueLight(hue + 40, 0.08) }
}

/**
 * Lights the canvas with the hues of the people in the open room's call (their `#rrggbb` colours).
 * `null` while a screen is live: then the stream's own light is on, and this one stays out of it.
 */
export function usePresenceWash(colors: readonly string[] | null) {
  const key = colors ? colors.join(',') : null
  useEffect(() => {
    if (key === null) return
    const hues = key.split(',').filter(Boolean).map(hueOfHex)
    const first = hues[0]
    if (first === undefined) {
      setWash(neutral)
      return
    }
    // The first two people give the two lights, so someone joining later does not turn the room
    // another colour; one person alone gets a near neighbour of their own hue.
    const second = hues[1] ?? first + 40
    setWash({ left: hueLight(first), right: hueLight(second) })
  }, [key])
  // Leaving the room turns its light off.
  useEffect(() => () => setWash(neutral), [])
}

/**
 * Samples `video` once a second while it plays and sets the wash from it. Back to neutral when
 * the video goes away. A frame the browser will not let us read (a tainted canvas) is skipped.
 */
export function useVideoWash(video: HTMLVideoElement | null) {
  useEffect(() => {
    if (!video) {
      setWash(neutral)
      return
    }
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const context = canvas.getContext('2d', { willReadFrequently: true })
    // Reduced motion: the wash is read once and then holds still.
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const sample = () => {
      if (!context || video.readyState < 2 || video.videoWidth === 0) return
      try {
        context.drawImage(video, 0, 0, W, H)
        const [left, right] = twoLights(context.getImageData(0, 0, W, H).data)
        setWash({ left, right })
        if (still) clearInterval(timer)
      } catch {
        // Not readable (yet): keep the last wash.
      }
    }
    const timer = setInterval(sample, 1000)
    sample()
    return () => {
      clearInterval(timer)
      setWash(neutral)
    }
  }, [video])
}

/**
 * The frame's two main lights: pixels are binned by hue (12 bins), each counting by how vivid it
 * is, so a coral cliff and a blue sea each keep their colour instead of averaging to grey. The
 * left light is the strongest bin; the right is the strongest one at least 90° away from it.
 */
function twoLights(data: Uint8ClampedArray): [string, string] {
  const bins = Array.from({ length: 12 }, () => ({ r: 0, g: 0, b: 0, w: 0 }))
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] ?? 0
    const g = data[i + 1] ?? 0
    const b = data[i + 2] ?? 0
    const max = Math.max(r, g, b)
    const chroma = (max - Math.min(r, g, b)) / 255
    if (chroma < 0.08) continue
    const bin = bins[Math.floor(hueOf(r, g, b) / 30) % 12]
    if (!bin) continue
    const w = chroma * chroma
    bin.r += r * w
    bin.g += g * w
    bin.b += b * w
    bin.w += w
  }
  const ranked = bins.map((bin, index) => ({ ...bin, index })).sort((x, y) => y.w - x.w)
  const first = ranked[0]
  if (!first || first.w === 0) return [neutralWash, neutralWash]
  const apart = (index: number) => Math.min(Math.abs(index - first.index), 12 - Math.abs(index - first.index))
  const second = ranked.find((bin) => bin.w > 0 && apart(bin.index) >= 3) ?? first
  const light = (bin: typeof first) => normalise(bin.r / bin.w, bin.g / bin.w, bin.b / bin.w)
  return [light(first), light(second)]
}

function hueOf(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  if (d === 0) return 0
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return (h * 60 + 360) % 360
}

/** Keeps the hue, lifts the saturation, fixes the lightness; 18% alpha. */
function normalise(r: number, g: number, b: number): string {
  const max = Math.max(r, g, b) / 255
  const min = Math.min(r, g, b) / 255
  const d = max - min
  let h = 0
  if (d > 0) {
    if (max === r / 255) h = ((g - b) / 255 / d) % 6
    else if (max === g / 255) h = (b - r) / 255 / d + 2
    else h = (r - g) / 255 / d + 4
  }
  const hue = Math.round((h * 60 + 360) % 360)
  const l = (max + min) / 2
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  const saturation = Math.round(Math.min(0.95, s * 1.8) * 100)
  return `hsl(${hue} ${saturation}% 64% / 0.18)`
}
