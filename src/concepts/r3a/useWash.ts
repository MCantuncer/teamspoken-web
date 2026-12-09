import { useEffect, useState } from 'react'
import { neutralWash } from './stream'

/**
 * The one moment of art: the stream's average colour, laid behind the stage at 8% at most.
 * The real app reads a frame of the shared video once a second; the mock reads its still once.
 * The colour is brought to a fixed lightness so 8% is perceptible, yet the screen stays neutral.
 */
export function useWash(src: string | null): string {
  const [wash, setWash] = useState(neutralWash)

  useEffect(() => {
    if (!src) {
      setWash(neutralWash)
      return
    }
    let cancelled = false
    const image = new Image()
    image.onload = () => {
      if (cancelled) return
      const canvas = document.createElement('canvas')
      canvas.width = 32
      canvas.height = 18
      const context = canvas.getContext('2d', { willReadFrequently: true })
      if (!context) return
      try {
        context.drawImage(image, 0, 0, 32, 18)
        const { data } = context.getImageData(0, 0, 32, 18)
        let r = 0
        let g = 0
        let b = 0
        for (let i = 0; i < data.length; i += 4) {
          r += data[i] ?? 0
          g += data[i + 1] ?? 0
          b += data[i + 2] ?? 0
        }
        const n = data.length / 4
        setWash(normalise(r / n, g / n, b / n))
      } catch {
        // A tainted canvas (a cross-origin frame): stay neutral.
      }
    }
    image.src = src
    return () => {
      cancelled = true
    }
  }, [src])

  return wash
}

/** Keeps the hue, lifts it to a fixed lightness and a modest saturation, at 8% alpha. */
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
  const saturation = Math.round(Math.min(0.6, s * 2.4) * 100)
  return `hsl(${hue} ${saturation}% 74% / 0.08)`
}
