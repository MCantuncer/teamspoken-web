import { type RefObject, useEffect, useState } from 'react'

/** What the stage shows when the wash has nothing to read: the neutral near-black. */
export const neutralWash = 'rgb(11 11 12 / 0)'

export type Wash = { left: string; right: string }
const neutral: Wash = { left: neutralWash, right: neutralWash }

/**
 * The light of the stream, laid behind the stage. The real app reads a frame of the shared
 * video once a second; the mock reads the frame it draws. Two lights, the frame's two main
 * colours, so the room takes the stream's light the way a wall takes a screen's. Each is
 * brought to a fixed lightness at 18% at most.
 */
export function useWash(frame: RefObject<SVGSVGElement | null>, live: boolean): Wash {
  const [wash, setWash] = useState<Wash>(neutral)

  useEffect(() => {
    const svg = frame.current
    if (!live || !svg) {
      setWash(neutral)
      return
    }
    let cancelled = false
    const sample = () => {
      const markup = new XMLSerializer().serializeToString(svg)
      const image = new Image()
      image.onload = () => {
        if (cancelled) return
        const canvas = document.createElement('canvas')
        canvas.width = 48
        canvas.height = 27
        const context = canvas.getContext('2d', { willReadFrequently: true })
        if (!context) return
        context.drawImage(image, 0, 0, 48, 27)
        const [left, right] = twoLights(context.getImageData(0, 0, 48, 27).data)
        setWash({ left, right })
      }
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`
    }
    sample()
    // Once a second, as the real app would; the crossfade (1.2 s) smooths each change.
    const timer = setInterval(sample, 1000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [frame, live])

  return wash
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
