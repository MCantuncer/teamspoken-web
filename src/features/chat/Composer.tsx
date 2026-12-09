import { SentIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { type FormEvent, type KeyboardEvent, useRef, useState } from 'react'
import { useSendMessage } from '@/api/queries'
import { GlassButton } from '@/components/liquid-glass'
import { toast } from '@/components/liquid-glass/glass-toast'

const MAX = 4000
const MAX_HEIGHT = 200

/** Enter sends, Shift+Enter starts a new line. The field grows with its text. */
export function Composer({ roomId, roomName }: { roomId: string; roomName: string }) {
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

  const change = (value: string) => {
    setBody(value)
    fit()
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
        toast.error('Message not sent', { description: error.message })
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

  return (
    <form onSubmit={submit} className="flex items-end gap-2 border-t border-white/[0.06] p-3">
      <label className="sr-only" htmlFor={`composer-${roomId}`}>
        Message {roomName}
      </label>
      <textarea
        id={`composer-${roomId}`}
        ref={field}
        rows={1}
        value={body}
        onChange={(event) => change(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder={`Message ${roomName}`}
        aria-invalid={tooLong || undefined}
        aria-describedby={tooLong ? `composer-${roomId}-limit` : undefined}
        className="max-h-[200px] min-h-12 flex-1 resize-none rounded-3xl border border-white/10 bg-white/[0.06] px-4 py-3 text-[14.5px] leading-6 text-white outline-none placeholder:text-white/35 focus-visible:border-accent/50 focus-visible:ring-2 focus-visible:ring-accent/25"
      />
      {tooLong && (
        <span id={`composer-${roomId}-limit`} className="sr-only">
          Messages can be up to {MAX} characters.
        </span>
      )}
      <GlassButton
        type="submit"
        size="lg"
        material="tinted"
        aria-label="Send message"
        disabled={!body.trim() || tooLong}
        className="w-12 bg-accent !px-0 text-neutral-950"
      >
        <HugeiconsIcon icon={SentIcon} />
      </GlassButton>
    </form>
  )
}
