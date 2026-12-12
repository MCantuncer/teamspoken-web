import { useQueryClient } from '@tanstack/react-query'
import { useId, useRef, useState } from 'react'
import { api } from '@/api/endpoints'
import { patchUser, useFeatures, useMe } from '@/api/queries'
import type { User } from '@/api/types'
import { listButton } from '@/components/Dialog'
import { Face } from '@/components/Face'
import { toast } from '@/components/liquid-glass/glass-toast'
import { newSeed } from '@/lib/portrait/portrait'
import { squareIcon } from '@/lib/squareImage'

const quietButton =
  'ts-row h-10 shrink-0 cursor-pointer rounded-full px-3 text-[13px] font-medium text-(--ts-text-2) outline-none transition-[color,scale] duration-150 hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:scale-[0.97] disabled:cursor-default disabled:opacity-40'

/**
 * Settings' first row: how others see me. My Aurora tile until I upload a photo; Shuffle draws the
 * tile again in other colours. Photos are cropped to a square in the browser, like channel icons,
 * and saved at once (Settings has no Save for them).
 */
export function ProfilePhoto() {
  const client = useQueryClient()
  const me = useMe().data
  const filesOn = useFeatures().data?.files === true
  const onHold = me?.account?.onHold === true
  const picker = useRef<HTMLInputElement>(null)
  const label = useId()
  const [busy, setBusy] = useState(false)

  if (!me) return null
  const hasPhoto = me.avatarUrl !== null

  const run = async (work: () => Promise<User>, done: string | null, failed: string) => {
    setBusy(true)
    try {
      const user = await work()
      patchUser(client, user.id, user)
      if (done) toast.success(done)
    } catch (error) {
      toast.error(failed, { description: error instanceof Error ? error.message : 'Try again in a moment.' })
    } finally {
      setBusy(false)
    }
  }

  const pick = async (file: File | undefined) => {
    if (!file) return
    let image: Blob
    try {
      image = await squareIcon(file)
    } catch {
      toast.error('Couldn’t use that image', { description: 'Try a PNG, JPEG or WebP picture.' })
      return
    }
    await run(() => api.setAvatar(image), 'Photo saved', 'Photo not saved')
  }

  const line = onHold
    ? 'Photos are paused while your account is on hold.'
    : hasPhoto
      ? 'Everyone in your channels sees it.'
      : filesOn
        ? 'Your colours stand in until you add a photo.'
        : 'Photos are off on this server.'

  return (
    <div className="flex items-center gap-4">
      <Face userId={me.id} name={me.nickname} size={88} />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <span className="flex flex-col">
          <span className="text-[15px] leading-5 text-(--ts-text)" id={label}>
            Photo
          </span>
          <span className="text-[13px] leading-5 text-pretty text-(--ts-text-2)">{line}</span>
        </span>
        <div className="flex items-center gap-1">
          {filesOn && !onHold && (
            <button
              type="button"
              aria-describedby={label}
              disabled={busy}
              className={`${listButton} disabled:cursor-default disabled:opacity-40`}
              onClick={() => picker.current?.click()}
            >
              {hasPhoto ? 'Change' : 'Upload photo'}
            </button>
          )}
          {hasPhoto ? (
            <button
              type="button"
              disabled={busy}
              className={quietButton}
              onClick={() => void run(api.removeAvatar, 'Photo removed', 'Photo not removed')}
            >
              Remove
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              aria-label="Shuffle your colours"
              className={`${quietButton} ${filesOn && !onHold ? '' : '-ml-3'}`}
              onClick={() =>
                void run(
                  () => api.updateMe({ avatarSeed: newSeed(me.avatarSeed) }),
                  null,
                  'Colours not changed',
                )
              }
            >
              Shuffle
            </button>
          )}
          <input
            ref={picker}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            tabIndex={-1}
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              void pick(file)
            }}
          />
        </div>
      </div>
    </div>
  )
}
