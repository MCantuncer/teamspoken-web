import { Download01Icon, PauseIcon, PlayIcon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState } from 'react'
import type { FileInfo } from '@/api/types'
import {
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/Dialog'
import { Icon } from '@/components/Icon'
import { GlassDialog } from '@/components/liquid-glass/glass-dialog'
import type { DialogController } from '@/lib/dialog'
import { useIsPhone } from '@/lib/media'
import { formatDuration } from './recorder'

export const fileUrl = (id: string) => `/api/files/${encodeURIComponent(id)}`

/** The box an image takes in the history: its own shape, at most 320 × 240 (240 × 180 on a phone). */
export function thumbSize(width: number | null, height: number | null, maxWidth = 320, maxHeight = 240) {
  if (!width || !height) return { width: maxWidth, height: maxHeight }
  const scale = Math.min(1, maxWidth / width, maxHeight / height)
  return { width: Math.max(48, Math.round(width * scale)), height: Math.max(48, Math.round(height * scale)) }
}

/** What a message carries besides its words. */
export function Attachment({
  file,
  from,
  onOpenImage,
}: {
  file: FileInfo
  from: string
  onOpenImage: (file: FileInfo, from: string) => void
}) {
  return file.kind === 'image' ? (
    <ImageThumb file={file} from={from} onOpen={() => onOpenImage(file, from)} />
  ) : (
    <VoicePlayer file={file} />
  )
}

function ImageThumb({ file, from, onOpen }: { file: FileInfo; from: string; onOpen: () => void }) {
  const phone = useIsPhone()
  const size = phone ? thumbSize(file.width, file.height, 240, 180) : thumbSize(file.width, file.height)
  const [failed, setFailed] = useState(false)
  return (
    <button
      type="button"
      data-attachment="image"
      onClick={onOpen}
      aria-label={`Open image from ${from}`}
      className="mt-2 block max-w-full cursor-zoom-in overflow-hidden rounded-lg border border-(--ts-line) bg-(--ts-raised) outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--ts-accent)"
      style={{ width: size.width, aspectRatio: `${size.width} / ${size.height}` }}
    >
      {failed ? (
        <span className="grid size-full place-items-center text-[13px] text-(--ts-text-3)">
          Image unavailable
        </span>
      ) : (
        <img
          src={fileUrl(file.id)}
          alt=""
          width={size.width}
          height={size.height}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="size-full object-cover"
        />
      )}
    </button>
  )
}

/** The image at full size, over the app. Escape or a click outside closes it. */
export function ImageViewer({
  controller,
  image,
}: {
  controller: DialogController
  image: { file: FileInfo; from: string } | null
}) {
  return (
    <GlassDialog controller={controller}>
      <DialogContent className="!w-fit !min-w-80 !max-w-[min(calc(100vw-32px),1200px)]">
        <DialogTitle>Image</DialogTitle>
        <DialogDescription>From {image?.from}</DialogDescription>
        {image && (
          <img
            src={fileUrl(image.file.id)}
            alt={`Sent by ${image.from}`}
            width={image.file.width ?? undefined}
            height={image.file.height ?? undefined}
            // Never larger than it was sent.
            style={{ maxWidth: image.file.width ? `min(100%, ${image.file.width}px)` : undefined }}
            className="mx-auto block h-auto max-h-[calc(100dvh-224px)] w-auto max-w-full rounded-lg object-contain"
          />
        )}
        <DialogFooter>
          {image && (
            <a
              href={fileUrl(image.file.id)}
              download
              className="ts-row inline-flex h-10 items-center justify-center gap-2 rounded-full px-4 text-[13px] font-medium text-(--ts-text-2) outline-none hover:bg-(--ts-raised) hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent)"
            >
              <Icon icon={Download01Icon} size={16} />
              Download
            </a>
          )}
          <DialogCancel>Close</DialogCancel>
        </DialogFooter>
      </DialogContent>
    </GlassDialog>
  )
}

/** The one voice message playing now: starting another pauses it. */
let playing: HTMLAudioElement | null = null
/** Fetched voice messages, by file id. Safari plays a fetched copy, not a stream without ranges. */
const loaded = new Map<string, Promise<string>>()

function load(id: string) {
  let url = loaded.get(id)
  if (!url) {
    url = fetch(fileUrl(id), { credentials: 'same-origin' }).then(async (response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return URL.createObjectURL(await response.blob())
    })
    url.catch(() => loaded.delete(id))
    loaded.set(id, url)
  }
  return url
}

/**
 * A voice message: play or pause, where it is, and its length. Drag or press the arrow keys on
 * the bar to move through it. The audio loads on the first press, not with the history.
 */
function VoicePlayer({ file }: { file: FileInfo }) {
  const audio = useRef<HTMLAudioElement | null>(null)
  const [state, setState] = useState<'idle' | 'loading' | 'playing' | 'paused' | 'failed'>('idle')
  const [position, setPosition] = useState(0)
  const [length, setLength] = useState(file.durationMs ?? 0)

  useEffect(
    () => () => {
      audio.current?.pause()
    },
    [],
  )

  const element = () => {
    if (audio.current) return audio.current
    const next = new Audio()
    next.preload = 'auto'
    next.ontimeupdate = () => setPosition(next.currentTime * 1000)
    next.onloadedmetadata = () => {
      if (Number.isFinite(next.duration) && next.duration > 0) setLength(next.duration * 1000)
    }
    next.onplay = () => setState('playing')
    next.onpause = () => setState('paused')
    next.onended = () => {
      setState('paused')
      setPosition(0)
      next.currentTime = 0
    }
    audio.current = next
    return next
  }

  const toggle = async () => {
    const player = element()
    if (state === 'playing') return player.pause()
    if (!player.src) {
      setState('loading')
      try {
        player.src = await load(file.id)
      } catch {
        return setState('failed')
      }
    }
    if (playing && playing !== player) playing.pause()
    playing = player
    try {
      await player.play()
    } catch {
      setState('failed')
    }
  }

  const seek = (ms: number) => {
    const player = audio.current
    setPosition(ms)
    if (player?.src) player.currentTime = ms / 1000
  }

  const busy = state === 'loading'
  const label = state === 'playing' ? 'Pause voice message' : 'Play voice message'
  const shown = state === 'playing' || state === 'paused' || position > 0 ? position : length
  return (
    <div
      data-attachment="audio"
      className="mt-2 flex h-10 w-[min(100%,280px)] items-center gap-2 rounded-full border border-(--ts-line) bg-(--ts-raised) pr-4 pl-1"
    >
      <button
        type="button"
        aria-label={label}
        title={label}
        disabled={busy}
        onClick={() => void toggle()}
        className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full bg-(--ts-text) text-(--ts-bg) outline-none hover:brightness-90 focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-offset-2 focus-visible:ring-offset-(--ts-raised) disabled:cursor-progress disabled:opacity-60"
      >
        <Icon icon={state === 'playing' ? PauseIcon : PlayIcon} size={14} />
      </button>
      {state === 'failed' ? (
        <span className="min-w-0 flex-1 truncate text-[13px] text-(--ts-text-2)">Couldn’t play it</span>
      ) : (
        <input
          type="range"
          aria-label="Position in voice message"
          aria-valuetext={`${formatDuration(position)} of ${formatDuration(length)}`}
          min={0}
          max={Math.max(1, Math.round(length))}
          step={100}
          value={Math.min(Math.round(position), Math.max(1, Math.round(length)))}
          disabled={!length}
          onChange={(event) => seek(Number(event.target.value))}
          className="ts-seek min-w-0 flex-1"
          style={
            {
              '--ts-seek': `${length ? Math.min(100, (position / length) * 100) : 0}%`,
            } as React.CSSProperties
          }
        />
      )}
      <span className="ts-mono shrink-0 text-(--ts-text-2)">{formatDuration(shown)}</span>
    </div>
  )
}
