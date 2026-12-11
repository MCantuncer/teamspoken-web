import { useSyncExternalStore } from 'react'
import { api } from '@/api/endpoints'
import type { FileInfo } from '@/api/types'
import { toast } from '@/components/liquid-glass/glass-toast'
import { uploadError } from './errors'
import { prepareImage } from './shrink'

/**
 * The image waiting under a room's composer, one per room, like a draft: it uploads as soon as
 * it is picked, pasted or dropped, so sending is quick, and it stays when the person switches
 * rooms and comes back.
 */
export type Pending = {
  /** A local copy to show while it uploads (an object URL). */
  preview: string
  width: number
  height: number
  status: 'uploading' | 'ready'
  file?: FileInfo
}

const pending = new Map<string, Pending>()
const aborts = new Map<string, AbortController>()
const listeners = new Set<() => void>()

function set(roomId: string, next: Pending | undefined) {
  const before = pending.get(roomId)
  if (before && before.preview !== next?.preview) URL.revokeObjectURL(before.preview)
  if (next) pending.set(roomId, next)
  else pending.delete(roomId)
  for (const listener of listeners) listener()
}

export function usePending(roomId: string): Pending | undefined {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => pending.get(roomId),
  )
}

/** Takes an image off the composer, stopping its upload if it is still going. */
export function removePending(roomId: string) {
  aborts.get(roomId)?.abort()
  aborts.delete(roomId)
  set(roomId, undefined)
}

/** The uploaded image, if one is ready to go with the next message. */
export const readyFile = (roomId: string) => {
  const item = pending.get(roomId)
  return item?.status === 'ready' ? item.file : undefined
}

/** It went with a message: clear it without telling the server anything. */
export const sentPending = (roomId: string) => {
  aborts.delete(roomId)
  set(roomId, undefined)
}

/** Shrinks an image and uploads it to the room; a second image replaces the first. */
export async function attachImage(roomId: string, file: File, maxBytes: number) {
  removePending(roomId)
  let prepared: Awaited<ReturnType<typeof prepareImage>>
  try {
    prepared = await prepareImage(file)
  } catch {
    toast.error('Image not added', { description: 'That file is not an image this browser can read.' })
    return
  }
  if (prepared.blob.size > maxBytes) {
    toast.error('Image not added', {
      description: `Images can be up to ${Math.round(maxBytes / 1024 / 1024)} MB.`,
    })
    return
  }
  const controller = new AbortController()
  aborts.set(roomId, controller)
  const { width, height } = prepared
  const preview = URL.createObjectURL(prepared.blob)
  set(roomId, { preview, width, height, status: 'uploading' })
  try {
    const info = await api.uploadFile(
      roomId,
      prepared.blob,
      prepared.type,
      { width, height },
      controller.signal,
    )
    if (controller.signal.aborted || pending.get(roomId)?.preview !== preview) return
    aborts.delete(roomId)
    set(roomId, { preview, width, height, status: 'ready', file: info })
  } catch (error) {
    if (controller.signal.aborted) return
    aborts.delete(roomId)
    set(roomId, undefined)
    toast.error('Image not added', { description: uploadError(error) })
  }
}
