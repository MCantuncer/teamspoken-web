/** The side of a channel icon as it is stored: sharp at the 64 px it is shown at, on 4x screens. */
export const ICON_SIZE = 256

/**
 * A picked image as a channel icon: cropped to its centred square, drawn at 256 px and encoded
 * as WebP (JPEG where the browser cannot). Drawing it again drops its metadata (where a photo
 * was taken) and keeps the upload to a few dozen KB.
 */
export async function squareIcon(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  try {
    const side = Math.min(bitmap.width, bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = ICON_SIZE
    canvas.height = ICON_SIZE
    const context = canvas.getContext('2d')
    if (!context) throw new Error('This browser cannot draw images')
    context.imageSmoothingQuality = 'high'
    context.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      ICON_SIZE,
      ICON_SIZE,
    )
    const encode = (type: string) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.9))
    const webp = await encode('image/webp')
    if (webp && webp.type === 'image/webp') return webp
    const jpeg = await encode('image/jpeg')
    if (!jpeg) throw new Error('The image could not be read')
    return jpeg
  } finally {
    bitmap.close()
  }
}
