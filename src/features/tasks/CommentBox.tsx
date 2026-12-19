import { Cancel01Icon, Image01Icon, MessageQuestionIcon, SourceCodeIcon } from '@hugeicons/core-free-icons'
import { type FormEvent, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Member } from '@/api/types'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { toast } from '@/components/liquid-glass/glass-toast'
import { mintButton } from '@/features/calendar/meetingRoom'
import { uploadError } from '@/features/chat/files/errors'
import { IMAGE_TYPES, prepareImage } from '@/features/chat/files/shrink'
import { MentionSuggestions } from '@/features/chat/MentionSuggestions'
import { findMention, type Named, searchMembers, toField, toWire } from '@/features/chat/mentions'
import { activityApi, type TaskFile } from './activity'

const MAX = 10_000
const MAX_FILES = 6
const MAX_HEIGHT = 240

const toolButton =
  'grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-(--ts-text-2) outline-none transition-colors duration-150 hover:bg-white/[0.07] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.1] disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent'
const quietText =
  'flex h-9 shrink-0 cursor-pointer items-center rounded-full px-3 text-[13px] text-(--ts-text-2) outline-none transition-colors duration-150 hover:bg-white/[0.07] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.1]'

type Pending = { id: string; preview: string; file?: TaskFile; failed?: boolean }

export type Sent = { body: string; ask: boolean; fileIds: string[] }

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

/**
 * Where a comment is written: the item's box at the bottom, a reply under a thread, or a comment
 * being edited. `@` names someone from the channel (sent as their id); naming people offers
 * "Ask … for input"; images are uploaded as they are picked; the code button wraps the
 * selection. ⌘ Enter (Ctrl Enter) sends.
 */
export function CommentBox({
  itemId,
  members,
  meId,
  initial = '',
  placeholder,
  submitLabel = 'Comment',
  extras = true,
  autoFocus = false,
  onSend,
  onCancel,
}: {
  itemId: string
  members: Map<string, Member>
  meId: string | undefined
  /** A sent body to edit. */
  initial?: string
  placeholder: string
  submitLabel?: string
  /** Ask for input and images; an edit has neither. */
  extras?: boolean
  autoFocus?: boolean
  /** Resolves true once sent, and the box empties. */
  onSend: (sent: Sent) => Promise<boolean>
  onCancel?: () => void
}) {
  const start = useMemo(() => toField(initial, members), [initial, members])
  const [body, setBody] = useState(start.text)
  const [named, setNamed] = useState<Named[]>(start.named)
  const [ask, setAsk] = useState(false)
  const [files, setFiles] = useState<Pending[]>([])
  const [busy, setBusy] = useState(false)
  const [caret, setCaret] = useState(0)
  const [focused, setFocused] = useState(autoFocus)
  const [pick, setPick] = useState({ query: '', index: 0 })
  const [dismissed, setDismissed] = useState<number | null>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const listId = useId()
  const formId = useId()

  const at = focused ? findMention(body, caret) : null
  const atText = at?.text
  const people = useMemo(
    () => (atText === undefined ? [] : searchMembers(members.values(), atText, 6, meId)),
    [members, atText, meId],
  )
  const atOpen = at !== null && people.length > 0 && dismissed !== at.start
  const atKey = `@${at?.text ?? ''}`
  const active = atOpen && pick.query === atKey ? Math.min(pick.index, people.length - 1) : 0

  // The people the words name now (picked from the list, still in the text), me aside.
  const askable = named.filter(
    (entry) =>
      entry.id !== meId &&
      new RegExp(`(^|[\\s([{])@${escapeRegex(entry.name)}(?![\\p{L}\\p{N}_])`, 'u').test(body),
  )
  const asking = ask && askable.length > 0

  const fit = () => {
    const element = field.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${Math.min(element.scrollHeight, MAX_HEIGHT)}px`
  }
  const placeCaret = useRef<number | null>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs for each new value; `fit` reads the field.
  useLayoutEffect(() => {
    fit()
    if (placeCaret.current !== null && field.current) {
      field.current.setSelectionRange(placeCaret.current, placeCaret.current)
      setCaret(placeCaret.current)
      placeCaret.current = null
    }
  }, [body])

  const write = (value: string, caretAt: number) => {
    placeCaret.current = caretAt
    setBody(value)
  }

  const choose = (member: Member) => {
    if (!at) return
    const text = `@${member.nickname} `
    write(body.slice(0, at.start) + text + body.slice(at.end), at.start + text.length)
    setNamed((list) =>
      list.some((entry) => entry.id === member.id)
        ? list
        : [...list, { id: member.id, name: member.nickname }],
    )
    field.current?.focus()
  }

  const wrapCode = () => {
    const element = field.current
    if (!element) return
    const from = element.selectionStart
    const to = element.selectionEnd
    const picked = body.slice(from, to)
    const block = !picked || picked.includes('\n')
    const before = block ? `${from > 0 && body[from - 1] !== '\n' ? '\n' : ''}\`\`\`\n` : '`'
    const after = block ? '\n```\n' : '`'
    write(
      body.slice(0, from) + before + picked + after + body.slice(to),
      from + before.length + picked.length,
    )
    element.focus()
  }

  const addImages = async (list: FileList | null) => {
    const room = MAX_FILES - files.length
    for (const file of [...(list ?? [])].slice(0, Math.max(0, room))) {
      if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) {
        toast.error('Not an image', { description: 'Comments take PNG, JPEG, WebP or GIF images.' })
        continue
      }
      const id = crypto.randomUUID()
      let prepared: Awaited<ReturnType<typeof prepareImage>>
      try {
        prepared = await prepareImage(file)
      } catch {
        toast.error('Image not added', { description: 'This image could not be read.' })
        continue
      }
      const preview = URL.createObjectURL(prepared.blob)
      setFiles((now) => [...now, { id, preview }])
      try {
        const stored = await activityApi.upload(itemId, prepared.blob, prepared.type, prepared)
        setFiles((now) => now.map((each) => (each.id === id ? { ...each, file: stored } : each)))
      } catch (error) {
        setFiles((now) => now.map((each) => (each.id === id ? { ...each, failed: true } : each)))
        toast.error('Image not added', { description: uploadError(error) })
      }
    }
    if (list && list.length > room) toast.error(`Up to ${MAX_FILES} images in one comment`)
  }

  const removeImage = (id: string) =>
    setFiles((now) => {
      const gone = now.find((each) => each.id === id)
      if (gone) URL.revokeObjectURL(gone.preview)
      return now.filter((each) => each.id !== id)
    })

  const uploading = files.some((each) => !each.file && !each.failed)
  const ready = files.flatMap((each) => (each.file ? [each.file.id] : []))
  const text = toWire(body.trim(), named)
  const canSend = !busy && !uploading && (text.length > 0 || ready.length > 0) && text.length <= MAX

  const submit = async (event?: FormEvent) => {
    event?.preventDefault()
    if (!canSend) return
    setBusy(true)
    const sent = await onSend({ body: text, ask: asking, fileIds: ready })
    setBusy(false)
    if (!sent) return
    for (const each of files) URL.revokeObjectURL(each.preview)
    setFiles([])
    setBody('')
    setNamed([])
    setAsk(false)
  }

  // "for input" drops on a phone, where the row is short.
  const askWho = askable.length === 1 ? `Ask ${askable[0]?.name}` : `Ask ${askable.length} people`

  return (
    <form
      id={formId}
      onSubmit={submit}
      data-comment-box
      className="relative flex flex-col gap-2 rounded-[14px] border border-(--ts-line) bg-(--ts-raised) p-2 transition-colors focus-within:border-(--ts-accent)/40"
    >
      {atOpen && at && (
        <MentionSuggestions
          id={listId}
          query={at.text}
          people={people}
          active={active}
          onActive={(index) => setPick({ query: atKey, index })}
          onPick={choose}
        />
      )}
      <div className="flex items-start gap-2">
        {meId && (
          <span className="mt-1.5 ml-1 shrink-0">
            <Face userId={meId} name={members.get(meId)?.nickname ?? ''} size={24} />
          </span>
        )}
        <textarea
          ref={field}
          value={body}
          rows={1}
          maxLength={MAX + 2000}
          // biome-ignore lint/a11y/noAutofocus: a reply or an edit opens where it was asked for.
          autoFocus={autoFocus}
          placeholder={placeholder}
          aria-label={placeholder}
          role="combobox"
          aria-expanded={atOpen}
          aria-controls={atOpen ? listId : undefined}
          aria-autocomplete="list"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
          onChange={(event) => {
            const value = event.target.value
            const caretAt = event.target.selectionStart
            setDismissed((was) => (was !== null && findMention(value, caretAt)?.start === was ? was : null))
            setBody(value)
            setCaret(caretAt)
          }}
          onKeyDown={(event) => {
            if (atOpen) {
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault()
                const step = event.key === 'ArrowDown' ? 1 : -1
                setPick({ query: atKey, index: (active + step + people.length) % people.length })
                return
              }
              if (event.key === 'Enter' || event.key === 'Tab') {
                const member = people[active]
                if (member && !event.metaKey && !event.ctrlKey) {
                  event.preventDefault()
                  choose(member)
                  return
                }
              }
              if (event.key === 'Escape') {
                event.preventDefault()
                event.stopPropagation()
                setDismissed(at?.start ?? null)
                return
              }
            }
            if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
              event.preventDefault()
              void submit()
            }
            if (event.key === 'Escape' && onCancel) {
              event.preventDefault()
              event.stopPropagation()
              onCancel()
            }
          }}
          className="max-h-60 min-h-9 min-w-0 flex-1 resize-none bg-transparent px-2 py-1.5 text-[15px] leading-6 text-(--ts-text) outline-none placeholder:text-(--ts-text-3)"
        />
      </div>

      {files.length > 0 && (
        <ul className="flex flex-wrap gap-2 px-1" aria-label="Images">
          {files.map((each) => (
            <li key={each.id} className="relative">
              <img
                src={each.preview}
                alt=""
                className={`size-16 rounded-[10px] object-cover ${each.file ? '' : 'opacity-50'} ${each.failed ? 'grayscale' : ''}`}
              />
              <button
                type="button"
                aria-label="Remove image"
                onClick={() => removeImage(each.id)}
                className="absolute -top-2 -right-2 grid size-6 cursor-pointer place-items-center rounded-full border border-(--ts-line) bg-(--ts-bg) text-(--ts-text-2) outline-none hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:scale-95"
              >
                <Icon icon={Cancel01Icon} size={12} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center gap-1">
        {extras && askable.length > 0 && (
          <button
            type="button"
            aria-pressed={ask}
            data-ask-toggle
            onClick={() => setAsk((on) => !on)}
            title="They see it as waiting on them until they answer"
            className={`flex h-9 min-w-0 shrink cursor-pointer items-center gap-2 rounded-full border px-3 text-[13px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:scale-[0.98] ${
              ask
                ? 'border-[#f0b45a]/50 bg-[#f0b45a]/[0.14] text-[#f6d39e]'
                : 'border-(--ts-line) text-(--ts-text-2) hover:bg-white/[0.05] hover:text-(--ts-text)'
            }`}
          >
            <span className="grid shrink-0">
              <Icon icon={MessageQuestionIcon} size={15} />
            </span>
            <span className="truncate">
              {askWho}
              <span className="max-sm:hidden"> for input</span>
            </span>
          </button>
        )}
        {extras && (
          <>
            <input
              ref={picker}
              type="file"
              accept={IMAGE_TYPES.join(',')}
              multiple
              hidden
              onChange={(event) => {
                void addImages(event.target.files)
                event.target.value = ''
              }}
            />
            <button
              type="button"
              aria-label="Add images"
              title="Add images"
              className={toolButton}
              disabled={files.length >= MAX_FILES}
              onClick={() => picker.current?.click()}
            >
              <Icon icon={Image01Icon} size={18} />
            </button>
          </>
        )}
        <button type="button" aria-label="Code" title="Code" className={toolButton} onClick={wrapCode}>
          <Icon icon={SourceCodeIcon} size={18} />
        </button>
        <span className="ml-auto hidden pr-2 text-[12px] text-(--ts-text-3) tabular-nums sm:inline">
          {isMac ? '⌘ Enter' : 'Ctrl Enter'}
        </span>
        {onCancel && (
          <button type="button" className={quietText} onClick={onCancel}>
            Cancel
          </button>
        )}
        <button
          type="submit"
          form={formId}
          disabled={!canSend}
          className={`${mintButton} h-9 ${onCancel ? '' : 'ml-auto sm:ml-0'}`}
        >
          {submitLabel}
        </button>
      </div>
    </form>
  )
}

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
