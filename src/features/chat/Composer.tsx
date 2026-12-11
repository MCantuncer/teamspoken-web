import { HourglassIcon, SquareLock01Icon } from '@hugeicons/core-free-icons'
import { type FormEvent, type KeyboardEvent, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { errorCode } from '@/api/client'
import { useSendMessage } from '@/api/queries'
import { Icon } from '@/components/Icon'
import { toast } from '@/components/liquid-glass/glass-toast'
import { formatTime } from '@/lib/format'
import { resetTyping, sendTyping } from '@/realtime/typing'
import { EmojiSuggestions, optionId } from './emoji/EmojiSuggestions'
import { exactEmoji, findQuery, type Match, searchEmoji } from './emoji/search'
import { useEmojiList } from './emoji/useEmojiList'

const MAX = 4000
const MAX_HEIGHT = 160

/** The window an element is in: the app's, or the chat's own (see chatWindow.ts). */
function viewOf(element: Element | null): Window {
  return element?.ownerDocument.defaultView ?? window
}

/**
 * As many whole suggestion rows (40 px, under a 36 px heading) as fit in 40% of what is visible,
 * 3 to 8: a short screen, or a phone with its keyboard up, never shows a row cut in half.
 */
function suggestionRows(view: Window) {
  const height = view.visualViewport?.height ?? view.innerHeight
  return Math.max(3, Math.min(8, Math.floor((height * 0.4 - 36) / 40)))
}

/**
 * Enter sends, Shift+Enter starts a new line. The field grows with its text. Typing ":" and two
 * letters suggests emoji (":smi" → 😄 :smile:), and a finished ":smile:" becomes 😄.
 */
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
  /** Why the last message was not sent, in the chat's own window (the app's toasts do not reach it). */
  const [failed, setFailed] = useState<string | null>(null)
  const send = useSendMessage(roomId)
  const [caret, setCaret] = useState(0)
  const [focused, setFocused] = useState(false)
  /** The highlighted suggestion, for the query it was moved in; a new query starts at the top. */
  const [pick, setPick] = useState({ query: '', index: 0 })
  /** Where the :query is that Escape closed, so it stays closed while it is typed on. */
  const [dismissed, setDismissed] = useState<number | null>(null)
  const listId = useId()
  const emoji = useEmojiList(focused)
  const query = focused ? findQuery(body, caret) : null
  const text = query?.text
  const matches = useMemo(
    () => (emoji && text ? searchEmoji(emoji, text, suggestionRows(viewOf(field.current))) : []),
    [emoji, text],
  )
  const open = query !== null && matches.length > 0 && dismissed !== query.start
  const active = open && pick.query === query.text ? Math.min(pick.index, matches.length - 1) : 0

  /** Grows the field with its text, up to MAX_HEIGHT, then it scrolls. */
  const fit = () => {
    const element = field.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${Math.min(element.scrollHeight, MAX_HEIGHT)}px`
  }

  /** Where the caret goes once React has drawn a value it wrote, before the next key can land. */
  const placeCaret = useRef<number | null>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs for each new value; `fit` reads the field.
  useLayoutEffect(() => {
    const at = placeCaret.current
    if (at === null) return
    placeCaret.current = null
    field.current?.setSelectionRange(at, at)
    fit()
  }, [body])

  /** Puts the text in, with the caret after what was put in. */
  const write = (next: string, at: number) => {
    placeCaret.current = at
    setBody(next)
    setCaret(at)
  }

  const choose = (match: Match) => {
    if (!query) return
    const after = body.slice(query.end)
    const space = after.startsWith(' ') ? '' : ' '
    write(body.slice(0, query.start) + match.char + space + after, query.start + match.char.length + 1)
  }

  const onChange = (value: string, at: number, typed: string | null) => {
    // Writing (not emptying the field) tells the others, a beat every few seconds.
    if (value.trim() && value !== body) sendTyping(roomId)
    setDismissed((start) => (start !== null && findQuery(value, at)?.start === start ? start : null))
    setFailed(null)
    // A closing colon on a known code turns it into its emoji, as Discord does.
    if (typed === ':' && emoji && value[at - 1] === ':') {
      const code = findQuery(value, at - 1)
      const char = code && exactEmoji(emoji, code.text)
      if (code && char) {
        write(value.slice(0, code.start) + char + value.slice(at), code.start + char.length)
        return
      }
    }
    setBody(value)
    setCaret(at)
    fit()
  }

  const submit = (event?: FormEvent) => {
    event?.preventDefault()
    const text = body.trim()
    if (!text || text.length > MAX) return
    resetTyping()
    setBody('')
    setFailed(null)
    viewOf(field.current).requestAnimationFrame(fit)
    send.mutate(text, {
      onError: (error) => {
        // Give the words back so nothing is lost.
        setBody((current) => current || text)
        viewOf(field.current).requestAnimationFrame(fit)
        const reason =
          errorCode(error) === 'chat_disabled'
            ? 'Chat is off in this room.'
            : errorCode(error) === 'timed_out'
              ? 'You’re timed out for now.'
              : error.message
        if (viewOf(field.current) === window) toast.error('Message not sent', { description: reason })
        else setFailed(reason)
      },
    })
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) return
    if (open) {
      const move = (step: number) => {
        event.preventDefault()
        setPick({ query: query.text, index: (active + step + matches.length) % matches.length })
      }
      if (event.key === 'ArrowDown') return move(1)
      if (event.key === 'ArrowUp') return move(-1)
      if ((event.key === 'Enter' && !event.shiftKey) || event.key === 'Tab') {
        event.preventDefault()
        return choose(matches[active])
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        return setDismissed(query.start)
      }
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      submit()
    }
  }

  const tooLong = body.length > MAX
  const suffix = adminOnly ? ' (chat off)' : ''
  // A placeholder cannot end in an ellipsis in a textarea: a long room name gives a shorter line.
  const placeholder =
    `Message ${roomName}${suffix}`.length <= 32 ? `Message ${roomName}${suffix}` : `Message the room${suffix}`

  return (
    <form className="relative mt-2 shrink-0" onSubmit={submit}>
      {open && (
        <EmojiSuggestions
          id={listId}
          query={query.text}
          matches={matches}
          active={active}
          onActive={(index) => setPick({ query: query.text, index })}
          onPick={choose}
        />
      )}
      <textarea
        ref={field}
        rows={1}
        value={body}
        onChange={(event) => {
          const native = event.nativeEvent as InputEvent
          onChange(
            event.target.value,
            event.target.selectionStart,
            native.inputType === 'insertText' ? native.data : null,
          )
        }}
        onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={onKeyDown}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? optionId(listId, active) : undefined}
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
      {failed && !tooLong && (
        <p role="alert" className="mt-1 text-[13px] leading-5 text-(--ts-text-2)">
          Message not sent. {failed}
        </p>
      )}
    </form>
  )
}

/**
 * Where the composer would be: one calm line, the same height, so nothing jumps. A room whose chat
 * is off by default; `until` while I am timed out.
 */
export function LockedNotice({ until }: { until?: string | null }) {
  return (
    <p
      data-locked
      className="mt-2 flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-(--ts-line) text-[13px] text-(--ts-text-3)"
    >
      <Icon icon={until ? HourglassIcon : SquareLock01Icon} size={14} />
      {until ? `You’re timed out until ${formatTime(until)}` : 'Only admins and managers can write here'}
    </p>
  )
}
