import { useEffect, useState } from 'react'

export type Ambient = { tl: string; tr: string; bl: string; br: string; c: string }

/**
 * Samples an image's edges into five vivid colours, like a TV's bias lighting reading the picture.
 * In the real app this would read a frame of the screen-share video every second or so; here it
 * reads the mock stream once. Falls back to `fallback` until (or if) the image can be read.
 */
export function useAmbient(src: string, fallback: Ambient): Ambient {
  const [ambient, setAmbient] = useState(fallback)

  useEffect(() => {
    let cancelled = false
    const image = new Image()
    image.decoding = 'async'
    image.onload = () => {
      if (cancelled) return
      const cols = 16
      const rows = 9
      const canvas = document.createElement('canvas')
      canvas.width = cols
      canvas.height = rows
      const context = canvas.getContext('2d', { willReadFrequently: true })
      if (!context) return
      try {
        context.drawImage(image, 0, 0, cols, rows)
        const { data } = context.getImageData(0, 0, cols, rows)
        const region = (x0: number, y0: number, x1: number, y1: number) => {
          let r = 0
          let g = 0
          let b = 0
          let n = 0
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const i = (y * cols + x) * 4
              r += data[i] ?? 0
              g += data[i + 1] ?? 0
              b += data[i + 2] ?? 0
              n++
            }
          }
          return vivid(r / n, g / n, b / n)
        }
        setAmbient({
          tl: region(0, 0, 6, 4),
          tr: region(10, 0, 16, 4),
          bl: region(0, 5, 6, 9),
          br: region(10, 5, 16, 9),
          c: region(5, 2, 11, 6),
        })
      } catch {
        // A tainted canvas (a cross-origin frame): keep the fallback.
      }
    }
    image.src = src
    return () => {
      cancelled = true
    }
  }, [src])

  return ambient
}

/** Lifts a sampled colour into light: keep its hue, push saturation and lightness into a glowing band. */
function vivid(r: number, g: number, b: number) {
  const [h, s, l] = toHsl(r / 255, g / 255, b / 255)
  const saturation = Math.min(1, Math.max(0.55, s * 1.25))
  const lightness = Math.min(0.62, Math.max(0.42, l * 1.35))
  return `hsl(${Math.round(h * 360)} ${Math.round(saturation * 100)}% ${Math.round(lightness * 100)}%)`
}

function toHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h: number
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  return [h / 6, s, l]
}
