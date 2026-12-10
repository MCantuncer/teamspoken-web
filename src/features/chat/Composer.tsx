import { SquareLock01Icon } from '@hugeicons/core-free-icons'
import { type FormEvent, type KeyboardEvent, useRef, useState } from 'react'
import { errorCode } from '@/api/client'
import { useSendMessage } from '@/api/queries'
import { Icon } from '@/components/Icon'
import { toast } from '@/components/liquid-glass/glass-toast'

const MAX = 4000
const MAX_HEIGHT = 160

/** Enter sends, Shift+Enter starts a new line. The field grows with its text. */
export function Composer({
  roomId,
  roomName,
  adminOnly,
}: {
  roomId: string
  roomName: string
  adminOnly: boolean
}) {
  const [body, setBody] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  const send = useSendMessage(roomId)

  /** Grows the field with its text, up to MAX_HEIGHT, then it scrolls. */
  const fit = () => {
    const element = field.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${Math.min(element.scrollHeight, MAX_HEIGHT)}px`
  }

  const submit = (event?: FormEvent) => {
    event?.preventDefault()
    const text = body.trim()
    if (!text || text.length > MAX) return
    setBody('')
    requestAnimationFrame(fit)
    send.mutate(text, {
      onError: (error) => {
        // Give the words back so nothing is lost.
        setBody((current) => current || text)
        requestAnimationFrame(fit)
        toast.error('Message not sent', {
          description:
            errorCode(error) === 'chat_disabled' ? 'An admin turned chat off in this room.' : error.message,
        })
      },
    })
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      submit()
    }
  }

  const tooLong = body.length > MAX
  const suffix = adminOnly ? ' (admins only)' : ''
  // A placeholder cannot end in an ellipsis in a textarea: a long room name gives a shorter line.
  const placeholder =
    `Message ${roomName}${suffix}`.length <= 32 ? `Message ${roomName}${suffix}` : `Message the room${suffix}`

  return (
    <form className="mt-2 shrink-0" onSubmit={submit}>
      <textarea
        ref={field}
        rows={1}
        value={body}
        onChange={(event) => {
          setBody(event.target.value)
          fit()
        }}
        onKeyDown={onKeyDown}
        aria-label={`Message ${roomName}`}
        placeholder={placeholder}
        aria-invalid={tooLong || undefined}
        enterKeyHint="send"
        className="ts-input block min-h-10 w-full resize-none rounded-lg border border-(--ts-line) bg-(--ts-raised) px-3 py-[9px] text-[15px] leading-5 text-(--ts-text) shadow-[inset_0_1px_2px_rgb(0_0_0/0.3)] placeholder:text-(--ts-text-3)"
      />
      {tooLong && (
        <p role="alert" className="mt-1 text-[13px] text-(--ts-text-2)">
          Messages can be up to {MAX} characters.
        </p>
      )}
    </form>
  )
}

/** Where the composer would be: one calm line, the same height, so nothing jumps. */
export function LockedNotice() {
  return (
    <p
      data-locked
      className="mt-2 flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-(--ts-line) text-[13px] text-(--ts-text-3)"
    >
      <Icon icon={SquareLock01Icon} size={14} />
      Only admins can write in this room
    </p>
  )
}
