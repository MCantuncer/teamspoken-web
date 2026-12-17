import {
  ArrowTurnBackwardIcon,
  Cancel01Icon,
  Clock01Icon,
  HourglassIcon,
  ImageAdd01Icon,
  Mic01Icon,
  PencilEdit02Icon,
  SentIcon,
  SquareLock01Icon,
} from '@hugeicons/core-free-icons'
import {
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { ApiError, errorCode } from '@/api/client'
import { api } from '@/api/endpoints'
import { useEditMessage, useFeatures, useSendMessage } from '@/api/queries'
import type { Member, Message } from '@/api/types'
import { Icon } from '@/components/Icon'
import { toast } from '@/components/liquid-glass/glass-toast'
import { formatTime } from '@/lib/format'
import { resetTyping, sendTyping } from '@/realtime/typing'
import { EmojiSuggestions, optionId } from './emoji/EmojiSuggestions'
import { exactEmoji, findQuery, type Match, searchEmoji } from './emoji/search'
import { useEmojiList } from './emoji/useEmojiList'
import { uploadError } from './files/errors'
import { attachImage, type Pending, readyFile, removePending, sentPending, usePending } from './files/pending'
import { canRecord, formatDuration, MAX_RECORDING_MS, type Recording, useRecorder } from './files/recorder'
import { MentionSuggestions } from './MentionSuggestions'
import { findMention, type Named, searchMembers, toField, toWire } from './mentions'

/** The first image among pasted or dropped files. */
export const firstImage = (files: FileList | null | undefined) =>
  [...(files ?? [])].find((file) => file.type.startsWith('image/'))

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
 * letters suggests emoji (":smi" → 😄 :smile:), and a finished ":smile:" becomes 😄. Typing "@"
 * suggests the channel's people. While a message is being answered or edited a line over the
 * field says so; Escape leaves it. The up arrow in an empty field edits my last message.
 */

/** What the field is doing besides writing a new message. */
export type Draft = { reply?: Message | undefined; edit?: Message | undefined }

export function Composer({
  roomId,
  roomName,
  adminOnly,
  slowMode = 0,
  dropping = false,
  members,
  meId,
  draft = {},
  onDraftDone,
  onEditLast,
}: {
  roomId: string
  roomName: string
  adminOnly: boolean
  /** The channel's slow mode in seconds, for me (0: off, or I am a manager or up). */
  slowMode?: number
  /** Files are being dragged over the chat: the field says where they go. */
  dropping?: boolean
  /** The channel's people, for @ suggestions and the names in a message being edited. */
  members: Map<string, Member>
  meId: string | undefined
  draft?: Draft
  /** The reply was sent, the edit saved, or either was left. */
  onDraftDone?: () => void
  /** The up arrow in an empty field: edit my last message, if there is one. */
  onEditLast?: () => void
}) {
  const [body, setBody] = useState('')
  /** The people picked from the @ list, so their `@Nickname` goes out as their id. */
  const [named, setNamed] = useState<Named[]>([])
  const editing = draft.edit
  const replying = editing ? undefined : draft.reply
  const edit = useEditMessage(roomId)
  const features = useFeatures().data
  const filesOn = features?.files === true
  const pending = usePending(roomId)
  const picker = useRef<HTMLInputElement>(null)
  const [sendingVoice, setSendingVoice] = useState(false)
  const sendVoice = async (recording: Recording | null) => {
    if (!recording) return
    setSendingVoice(true)
    try {
      const file = await api.uploadFile(roomId, recording.blob, recording.type, {
        durationMs: recording.durationMs,
      })
      await send.mutateAsync({ body: '', fileId: file.id })
      slow.sent()
    } catch (error) {
      slow.refused(error)
      toast.error('Voice message not sent', { description: sendError(error) })
    } finally {
      setSendingVoice(false)
      viewOf(field.current).requestAnimationFrame(() => field.current?.focus())
    }
  }
  const recorder = useRecorder((recording) => void sendVoice(recording))
  const recording = recorder.phase !== 'idle' || sendingVoice
  const field = useRef<HTMLTextAreaElement>(null)
  /** Why the last message was not sent, in the chat's own window (the app's toasts do not reach it). */
  const [failed, setFailed] = useState<string | null>(null)
  const send = useSendMessage(roomId)
  const slow = useSlowMode(roomId, slowMode)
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
  // The @ list: the same place and keys as the emoji list, which wins when both could open.
  const at = focused && !open ? findMention(body, caret) : null
  const atText = at?.text
  const people = useMemo(
    () =>
      atText === undefined
        ? []
        : searchMembers(members.values(), atText, suggestionRows(viewOf(field.current)), meId),
    [members, atText, meId],
  )
  const atOpen = at !== null && people.length > 0 && dismissed !== at.start
  const atKey = `@${at?.text ?? ''}`
  const atActive = atOpen && pick.query === atKey ? Math.min(pick.index, people.length - 1) : 0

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

  const choosePerson = (member: Member) => {
    if (!at) return
    const after = body.slice(at.end)
    const space = after.startsWith(' ') ? '' : ' '
    const name = `@${member.nickname}`
    setNamed((list) => [
      ...list.filter((entry) => entry.name !== member.nickname),
      { id: member.id, name: member.nickname },
    ])
    write(body.slice(0, at.start) + name + space + after, at.start + name.length + 1)
  }

  // A message to edit fills the field with its words; leaving the edit empties it again.
  const editId = editing?.id
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the edited message changes, not when its words do.
  useEffect(() => {
    if (!editing) return
    const { text, named: people } = toField(editing.body, members)
    setNamed(people)
    write(text, text.length)
    field.current?.focus()
    return () => {
      setBody('')
      setNamed([])
      viewOf(field.current).requestAnimationFrame(fit)
    }
  }, [editId])
  const replyId = replying?.id
  useEffect(() => {
    if (replyId) field.current?.focus()
  }, [replyId])

  const onChange = (value: string, at: number, typed: string | null) => {
    // Writing (not emptying the field) tells the others, a beat every few seconds.
    if (value.trim() && value !== body && !editing) sendTyping(roomId)
    setDismissed((start) =>
      start !== null && (findQuery(value, at)?.start === start || findMention(value, at)?.start === start)
        ? start
        : null,
    )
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
    const text = toWire(body.trim(), named)
    if (editing) return saveEdit(text)
    // An image still on its way holds the message until it has arrived.
    if (pending?.status === 'uploading') return
    const file = readyFile(roomId)
    if ((!text && !file) || text.length > MAX) return
    // Slow mode: the words stay in the field until the wait is over.
    if (slow.left > 0) return
    // A second Enter while the image is on its way would send it twice.
    if (file && send.isPending) return
    resetTyping()
    const typed = body
    setBody('')
    setFailed(null)
    viewOf(field.current).requestAnimationFrame(fit)
    send.mutate(
      { body: text, fileId: file?.id, replyToId: replying?.id },
      {
        onSuccess: () => {
          slow.sent()
          setNamed([])
          if (replying) onDraftDone?.()
          if (file && readyFile(roomId)?.id === file.id) sentPending(roomId)
        },
        onError: (error) => {
          // Give the words back so nothing is lost.
          setBody((current) => current || typed)
          viewOf(field.current).requestAnimationFrame(fit)
          // Slow mode's wait shows over the field; no toast for it.
          if (slow.refused(error)) return
          const reason = sendError(error)
          if (viewOf(field.current) === window) toast.error('Message not sent', { description: reason })
          else setFailed(reason)
        },
      },
    )
  }

  /** Saves the edit. Words that did not change, or an emptied field, just leave it. */
  const saveEdit = (text: string) => {
    if (!editing || edit.isPending || text.length > MAX) return
    if (!text || text === editing.body) return onDraftDone?.()
    setFailed(null)
    edit.mutate(
      { id: editing.id, body: text },
      {
        onSuccess: () => onDraftDone?.(),
        onError: (error) => {
          const reason = sendError(error)
          if (viewOf(field.current) === window) toast.error('Message not changed', { description: reason })
          else setFailed(reason)
        },
      },
    )
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) return
    if (atOpen) {
      const move = (step: number) => {
        event.preventDefault()
        setPick({ query: atKey, index: (atActive + step + people.length) % people.length })
      }
      if (event.key === 'ArrowDown') return move(1)
      if (event.key === 'ArrowUp') return move(-1)
      if ((event.key === 'Enter' && !event.shiftKey) || event.key === 'Tab') {
        event.preventDefault()
        const person = people[atActive]
        return person && choosePerson(person)
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        return setDismissed(at.start)
      }
    }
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
    if (event.key === 'Escape' && (editing || replying)) {
      event.preventDefault()
      event.stopPropagation()
      return onDraftDone?.()
    }
    if (event.key === 'ArrowUp' && !body && !editing && onEditLast) {
      event.preventDefault()
      return onEditLast()
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      submit()
    }
  }

  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const image = filesOn && features ? firstImage(event.clipboardData.files) : undefined
    if (!image || !features) return
    event.preventDefault()
    void attachImage(roomId, image, features.maxBytes.image)
  }

  const record = async () => {
    try {
      await recorder.start()
    } catch (error) {
      const denied = error instanceof DOMException && error.name === 'NotAllowedError'
      toast.error('Couldn’t start recording', {
        description: denied
          ? 'Allow the microphone for this site, then try again.'
          : 'No microphone was found.',
      })
    }
  }

  const tooLong = body.length > MAX
  const suffix = adminOnly ? ' (chat off)' : ''
  // A placeholder cannot end in an ellipsis in a textarea: a long room name gives a shorter line.
  // The image and mic buttons take 56 px of the field, about six characters.
  const tools = filesOn && !editing
  const fits = tools ? 26 : 32
  const placeholder =
    [`Message ${roomName}${suffix}`, `Message the room${suffix}`].find((line) => line.length <= fits) ??
    `Message${suffix}`

  return (
    <form className="relative mt-2 shrink-0" onSubmit={submit}>
      {slow.left > 0 && !recording && (
        <p
          data-slow-mode
          className="mb-2 flex h-5 items-center gap-1.5 text-[13px] leading-5 text-(--ts-text-2)"
        >
          <Icon icon={Clock01Icon} size={14} />
          <span>
            Slow mode<span aria-hidden> · </span>
            <span className="sr-only">, </span>
            <span className="tabular-nums">{waitLabel(slow.left)}</span>
          </span>
        </p>
      )}
      {(editing || replying) && !recording && (
        <DraftLine
          editing={!!editing}
          name={replying ? (members.get(replying.authorId)?.nickname ?? 'Former member') : ''}
          onLeave={() => {
            onDraftDone?.()
            field.current?.focus()
          }}
        />
      )}
      {pending && !recording && !editing && (
        <PendingImage pending={pending} onRemove={() => removePending(roomId)} />
      )}
      {recording ? (
        <RecordingBar
          sending={sendingVoice}
          starting={recorder.phase === 'starting'}
          elapsed={recorder.elapsed}
          onCancel={() => {
            recorder.cancel()
            viewOf(field.current).requestAnimationFrame(() => field.current?.focus())
          }}
          onSend={() => void recorder.finish().then(sendVoice)}
        />
      ) : (
        <div className="relative">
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
          {atOpen && (
            <MentionSuggestions
              id={listId}
              query={at.text}
              people={people}
              active={atActive}
              onActive={(index) => setPick({ query: atKey, index })}
              onPick={choosePerson}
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
            onPaste={onPaste}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={open || atOpen}
            aria-controls={open || atOpen ? listId : undefined}
            aria-activedescendant={
              open ? optionId(listId, active) : atOpen ? optionId(listId, atActive) : undefined
            }
            aria-label={`Message ${roomName}`}
            placeholder={dropping && !editing ? 'Drop the image to add it' : placeholder}
            aria-invalid={tooLong || undefined}
            enterKeyHint="send"
            className={`ts-input block min-h-10 w-full resize-none rounded-lg border bg-(--ts-raised) py-[9px] text-[15px] leading-5 text-(--ts-text) shadow-[inset_0_1px_2px_rgb(0_0_0/0.3)] placeholder:text-(--ts-text-3) ${
              tools ? 'px-10' : 'px-3'
            } ${dropping ? 'border-(--ts-accent)' : 'border-(--ts-line)'}`}
          />
          {tools && features && (
            <>
              <input
                ref={picker}
                type="file"
                accept="image/*"
                hidden
                tabIndex={-1}
                onChange={(event) => {
                  const image = firstImage(event.target.files)
                  event.target.value = ''
                  if (image) void attachImage(roomId, image, features.maxBytes.image)
                  field.current?.focus()
                }}
              />
              <FieldButton
                side="left"
                label="Add an image"
                icon={ImageAdd01Icon}
                onClick={() => picker.current?.click()}
              />
              {canRecord() && (
                <FieldButton
                  side="right"
                  label="Record a voice message"
                  icon={Mic01Icon}
                  onClick={() => void record()}
                />
              )}
            </>
          )}
        </div>
      )}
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
 * is off by default; `until` while I am timed out; `onHold` while my account is on hold.
 */
export function LockedNotice({ until, onHold = false }: { until?: string | null; onHold?: boolean }) {
  return (
    <p
      data-locked
      className="mt-2 flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-(--ts-line) px-3 text-center text-[13px] text-(--ts-text-3)"
    >
      <Icon icon={until ? HourglassIcon : SquareLock01Icon} size={14} />
      {onHold
        ? 'Your account is on hold for review'
        : until
          ? `You’re timed out until ${formatTime(until)}`
          : 'Only admins and managers can write here'}
    </p>
  )
}

/**
 * The line over the field while a message is being answered or edited: what is happening, and a
 * way out of it. The size of the slow mode line, so the field moves the same 28 px for either.
 */
function DraftLine({ editing, name, onLeave }: { editing: boolean; name: string; onLeave: () => void }) {
  return (
    <p data-draft className="mb-2 flex h-5 items-center gap-1.5 text-[13px] leading-5 text-(--ts-text-2)">
      <Icon icon={editing ? PencilEdit02Icon : ArrowTurnBackwardIcon} size={14} />
      {editing ? (
        <span className="min-w-0 flex-1 truncate">Editing message</span>
      ) : (
        <span className="min-w-0 flex-1 truncate">
          Replying to <span className="font-medium text-(--ts-text)">{name}</span>
        </span>
      )}
      <button
        type="button"
        aria-label={editing ? 'Stop editing' : 'Stop replying'}
        title={editing ? 'Stop editing (Esc)' : 'Stop replying (Esc)'}
        onClick={onLeave}
        className="ts-row -my-1.5 -mr-2 grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-(--ts-text-2) outline-none hover:bg-(--ts-raised) hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset"
      >
        <Icon icon={Cancel01Icon} size={14} />
      </button>
    </p>
  )
}

const fieldButton =
  'ts-row absolute bottom-0 grid size-10 cursor-pointer place-items-center rounded-lg text-(--ts-text-2) outline-none hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset disabled:cursor-default disabled:opacity-50'

/** A button inside the field's 40 px line, at its start or its end. */
function FieldButton({
  side,
  label,
  icon,
  onClick,
}: {
  side: 'left' | 'right'
  label: string
  icon: Parameters<typeof Icon>[0]['icon']
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`${fieldButton} ${side === 'left' ? 'left-0' : 'right-0'}`}
    >
      <Icon icon={icon} />
    </button>
  )
}

/** The image waiting to go with the next message, over the field, with a way to take it off. */
function PendingImage({ pending, onRemove }: { pending: Pending; onRemove: () => void }) {
  const uploading = pending.status === 'uploading'
  return (
    <div data-pending className="mb-2 flex items-center gap-3">
      <div className="relative size-20 shrink-0 overflow-hidden rounded-lg border border-(--ts-line) bg-(--ts-raised)">
        <img
          src={pending.preview}
          alt="To send"
          className={`size-full object-cover ${uploading ? 'opacity-50' : ''}`}
        />
      </div>
      <p aria-live="polite" className="min-w-0 flex-1 truncate text-[13px] text-(--ts-text-3)">
        {uploading ? 'Uploading…' : 'Goes with your next message'}
      </p>
      <button
        type="button"
        aria-label="Remove image"
        title="Remove image"
        onClick={onRemove}
        className="ts-row grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg text-(--ts-text-2) outline-none hover:bg-(--ts-raised) hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset"
      >
        <Icon icon={Cancel01Icon} />
      </button>
    </div>
  )
}

/**
 * The field while the microphone records: cancel at the start, the light and the time in the
 * middle, send at the end. Escape cancels. It is the field's own size, so nothing moves.
 */
function RecordingBar({
  sending,
  starting,
  elapsed,
  onCancel,
  onSend,
}: {
  sending: boolean
  starting: boolean
  elapsed: number
  onCancel: () => void
  onSend: () => void
}) {
  const send = useRef<HTMLButtonElement>(null)
  // Once the microphone is on, Enter or Space sends: the field's focus moves to Send.
  useLayoutEffect(() => {
    if (!starting) send.current?.focus()
  }, [starting])
  const left = Math.max(0, MAX_RECORDING_MS - elapsed)
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Escape anywhere in the bar cancels, as in the field.
    <div
      data-recording
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !sending) {
          event.preventDefault()
          event.stopPropagation()
          onCancel()
        }
      }}
      className="relative flex h-10 items-center rounded-lg border border-(--ts-line) bg-(--ts-raised) px-10 shadow-[inset_0_1px_2px_rgb(0_0_0/0.3)]"
    >
      <button
        type="button"
        aria-label="Cancel recording"
        title="Cancel recording"
        disabled={sending}
        onClick={onCancel}
        className={`${fieldButton} left-0`}
      >
        <Icon icon={Cancel01Icon} />
      </button>
      <p className="flex min-w-0 flex-1 items-center gap-2 text-[13px] text-(--ts-text-2)" aria-live="polite">
        <span
          aria-hidden
          className={`size-2 shrink-0 rounded-full bg-(--ts-danger) ${sending ? '' : 'ts-rec-dot'}`}
        />
        <span className="truncate">
          {sending ? 'Sending…' : starting ? 'Starting the microphone…' : 'Recording'}
        </span>
        {!starting && !sending && (
          <span className="ts-nums ml-auto shrink-0" title={`${formatDuration(left)} left`}>
            {formatDuration(elapsed)}
          </span>
        )}
      </p>
      <button
        ref={send}
        type="button"
        aria-label="Send voice message"
        title="Send voice message"
        disabled={sending || starting}
        onClick={onSend}
        className={`${fieldButton} right-0 text-(--ts-accent) hover:text-(--ts-accent)`}
      >
        <Icon icon={SentIcon} />
      </button>
    </div>
  )
}

/** Why a message did not go, in words. */
function sendError(error: unknown) {
  switch (errorCode(error)) {
    case 'chat_disabled':
      return 'Chat is off in this room.'
    case 'timed_out':
      return 'You’re timed out for now.'
    case 'on_hold':
      return 'Your account is on hold while a report is reviewed.'
    case 'new_account_slow_down':
      return 'New accounts can send 10 messages a minute. Try again in a moment.'
    default:
      return uploadError(error)
  }
}

/** "24 s", "1:05". */
const waitLabel = (seconds: number) =>
  seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

/** When each room's wait ends (ms), kept across a room switch so leaving and coming back does not skip it. */
const waits = new Map<string, number>()

/**
 * Slow mode for the composer: after each message, `left` counts the seconds down to the next one.
 * A refusal from the server (another tab sent first) starts the count from what it says.
 */
function useSlowMode(roomId: string, seconds: number) {
  const [now, setNow] = useState(() => Date.now())
  const until = seconds > 0 ? (waits.get(roomId) ?? 0) : 0
  const left = Math.max(0, Math.ceil((until - now) / 1000))
  useEffect(() => {
    if (left <= 0) return
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [left])
  return {
    left,
    sent: () => {
      if (seconds <= 0) return
      waits.set(roomId, Date.now() + seconds * 1000)
      setNow(Date.now())
    },
    /** True when the server refused for slow mode (the wait is then shown). */
    refused: (error: unknown) => {
      if (errorCode(error) !== 'slow_mode') return false
      const after = error instanceof ApiError && error.retryAfter ? error.retryAfter : seconds
      waits.set(roomId, Date.now() + after * 1000)
      setNow(Date.now())
      return true
    },
  }
}
