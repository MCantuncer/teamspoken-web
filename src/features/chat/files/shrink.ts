/** Longest side, in pixels, of an image as it is sent. */
export const MAX_SIDE = 2048
/** Images at or under this, already a size that fits, go as they are. */
const SMALL_ENOUGH = 300 * 1024
const QUALITY = 0.82

export const IMAGE_TYPES = ['image/webp', 'image/jpeg', 'image/png', 'image/gif'] as const

export type Prepared = { blob: Blob; type: string; width: number; height: number }

/** The size it is drawn at: the same, or scaled down so its longest side is MAX_SIDE. */
export function fitWithin(width: number, height: number, max = MAX_SIDE) {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

const encode = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, QUALITY))

/**
 * Makes a picked or pasted image ready to send: at most 2048 px on its longest side, as WebP
 * (JPEG where the browser cannot write WebP), which keeps a photo near 300 KB. A GIF goes as it
 * is so it keeps moving, and so does a small image that already fits. Throws on a file that is
 * not an image the browser can read.
 */
export async function prepareImage(file: Blob): Promise<Prepared> {
  const bitmap = await createImageBitmap(file)
  try {
    const { width, height } = bitmap
    const allowed = (IMAGE_TYPES as readonly string[]).includes(file.type)
    if (
      allowed &&
      (file.type === 'image/gif' || (file.size <= SMALL_ENOUGH && Math.max(width, height) <= MAX_SIDE))
    ) {
      return { blob: file, type: file.type, width, height }
    }
    const size = fitWithin(width, height)
    const canvas = document.createElement('canvas')
    canvas.width = size.width
    canvas.height = size.height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('This browser cannot shrink images')
    context.imageSmoothingQuality = 'high'
    context.drawImage(bitmap, 0, 0, size.width, size.height)
    // Safari writes PNG when asked for WebP; JPEG is the smaller fallback for a photo.
    let blob = await encode(canvas, 'image/webp')
    if (blob?.type !== 'image/webp') blob = await encode(canvas, 'image/jpeg')
    if (!blob) throw new Error('This image could not be read')
    // A shrunk copy that came out bigger (a small, flat PNG) loses to the original.
    if (allowed && file.size <= blob.size && Math.max(width, height) <= MAX_SIDE) {
      return { blob: file, type: file.type, width, height }
    }
    return { blob, type: blob.type, ...size }
  } finally {
    bitmap.close()
  }
}
