import { Delete02Icon } from '@hugeicons/core-free-icons'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { hasVoice, useDeleteMessage, useMessages } from '@/api/queries'
import type { FileInfo, Member, Message, Role, Room } from '@/api/types'
import { ConfirmDialog } from '@/components/Dialog'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { createConfirm, createDialogController } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import { canModerate, NameWithRole, outranks } from '@/features/members/roles'
import { formatDay, formatFull, formatTime } from '@/lib/format'
import { useArrivals } from '@/lib/useArrivals'
import { Attachment, ImageViewer } from './files/Attachment'
import { groupMessages, type MessageGroup } from './groupMessages'
import { linkify } from './linkify'

/**
 * A room's history, oldest at the top. The scroller is `flex-col-reverse`, so it opens at the
 * newest message, stays there as messages arrive, and keeps its place when an older page loads
 * above (at the top, by scrolling up). New messages rise into place.
 */
export function MessageList({
  room,
  members,
  myRole,
  meId,
}: {
  room: Room
  members: Map<string, Member>
  myRole: Role
  meId: string | undefined
}) {
  const messages = useMessages(room.id)
  const remove = useDeleteMessage(room.id)
  const [confirmDelete] = useState(() => createConfirm())
  /** My own messages, and (managers and up) those of people ranked below me; one who left counts as a member. */
  const canDelete = (message: Message) =>
    message.authorId === meId ||
    (canModerate(myRole) && outranks(myRole, members.get(message.authorId)?.role ?? 'member'))
  const askDelete = async (message: Message) => {
    if (!(await confirmDelete())) return
    remove.mutate(message.id, {
      onError: (error) => toast.error('Message not deleted', { description: error.message }),
    })
  }
  const [viewer] = useState(() => createDialogController())
  const [image, setImage] = useState<{ file: FileInfo; from: string } | null>(null)
  const openImage = useCallback(
    (file: FileInfo, from: string) => {
      setImage({ file, from })
      viewer.open()
    },
    [viewer],
  )
  const sentinel = useRef<HTMLLIElement>(null)
  const scroller = useRef<HTMLDivElement>(null)

  const flat = useMemo(() => messages.data?.pages.flatMap((page) => page.messages) ?? [], [messages.data])
  // Oldest first, as they read.
  const groups = useMemo(() => groupMessages(flat).reverse(), [flat])
  // Only messages newer than any seen so far are arrivals (ULIDs sort by time); older pages are not.
  const arrivals = useArrivals(
    flat.map((message) => message.id),
    (id, seen) => [...seen].every((other) => other < id),
    !messages.isPending,
  )

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = messages
  useEffect(() => {
    const target = sentinel.current
    if (!target || !hasNextPage) return
    // The chat may be in its own window: the observer has to come from the window it watches.
    const view = target.ownerDocument.defaultView ?? window
    const observer = new view.IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting && !isFetchingNextPage) void fetchNextPage()
      },
      { root: scroller.current, rootMargin: '400px 0px 0px 0px' },
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])

  return (
    <>
      <div
        ref={scroller}
        role="log"
        aria-label={`Messages in ${room.name}`}
        aria-live="polite"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region must be reachable by keyboard (WCAG 2.1.1).
        tabIndex={0}
        className="ts-history mt-2 flex min-h-0 flex-1 flex-col-reverse overflow-y-auto pt-6 outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent)/40 focus-visible:ring-inset"
      >
        <ol className="flex flex-col gap-4">
          {hasNextPage ? (
            <li ref={sentinel} className="h-6 text-center text-[13px] text-(--ts-text-3)">
              {isFetchingNextPage ? 'Loading older messages…' : ''}
            </li>
          ) : (
            !messages.isPending && (
              <li className="border-b border-(--ts-line) pb-4">
                <p className="text-[15px] font-medium">Start of {room.name}</p>
                <p className="mt-1 text-[13px] leading-5 text-(--ts-text-2)">{startNote(room)}</p>
              </li>
            )
          )}
          {messages.isPending && <li className="text-[13px] text-(--ts-text-3)">Loading messages…</li>}
          {messages.isError && (
            <li role="alert" className="text-[13px] text-(--ts-text-2)">
              Couldn’t load messages.{' '}
              <button
                type="button"
                className="underline underline-offset-4"
                onClick={() => void messages.refetch()}
              >
                Try again
              </button>
            </li>
          )}
          {groups.map((group, index) => (
            <Group
              key={group.key}
              group={group}
              author={members.get(group.authorId)}
              arrivals={arrivals}
              showDay={group.newDay && (index > 0 || !hasNextPage)}
              canDelete={canDelete}
              onDelete={(message) => void askDelete(message)}
              onOpenImage={openImage}
            />
          ))}
        </ol>
        <ConfirmDialog
          controller={confirmDelete.controller}
          title="Delete this message?"
          description="It goes for everyone. You can’t undo this."
          confirmLabel="Delete"
        />
      </div>
      <ImageViewer controller={viewer} image={image} />
    </>
  )
}

function Group({
  group,
  author,
  arrivals,
  showDay,
  canDelete,
  onDelete,
  onOpenImage,
}: {
  group: MessageGroup
  author: Member | undefined
  arrivals: ReadonlySet<string>
  showDay: boolean
  canDelete: (message: Message) => boolean
  onDelete: (message: Message) => void
  onOpenImage: (file: FileInfo, from: string) => void
}) {
  const first = group.messages[0]
  if (!first) return null
  const name = author?.nickname ?? 'Former member'
  return (
    <>
      {showDay && (
        <li aria-hidden className="text-center text-[13px] text-(--ts-text-3)">
          {formatDay(first.createdAt)}
        </li>
      )}
      <li className={`flex gap-3 ${arrivals.has(first.id) ? 'ts-arrive' : ''}`}>
        <Face userId={group.authorId} color={author?.color} size={28} />
        <div className="min-w-0 flex-1">
          <div className="flex h-5 items-baseline gap-2">
            <NameWithRole name={name} role={author?.role} className="text-[15px] leading-5 font-medium" />
            <time
              dateTime={first.createdAt}
              title={formatFull(first.createdAt)}
              className="ts-mono text-(--ts-text-3)"
            >
              {formatTime(first.createdAt)}
            </time>
          </div>
          {group.messages.map((message) => (
            <div key={message.id} className="group/message relative">
              <div className={message.id !== first.id && arrivals.has(message.id) ? 'ts-arrive' : undefined}>
                {message.body && (
                  <p className="mt-1 text-[15px] leading-[22px] break-words whitespace-pre-wrap text-(--ts-text)">
                    <MessageBody body={message.body} />
                  </p>
                )}
                {message.file && <Attachment file={message.file} from={name} onOpenImage={onOpenImage} />}
              </div>
              {canDelete(message) && (
                <button
                  type="button"
                  aria-label="Delete message"
                  title="Delete message"
                  onClick={() => onDelete(message)}
                  className="ts-row absolute -top-1 right-0 grid size-8 cursor-pointer place-items-center rounded-lg bg-(--ts-surface-solid) text-(--ts-text-2) opacity-0 outline-none group-hover/message:opacity-100 hover:bg-(--ts-raised) hover:text-(--ts-danger) focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset [@media(hover:none)]:hidden"
                >
                  <Icon icon={Delete02Icon} size={14} />
                </button>
              )}
            </div>
          ))}
        </div>
      </li>
    </>
  )
}

/** The line under "Start of …": what the room is for and who writes in it. */
function startNote(room: Room) {
  if (!hasVoice(room))
    return room.chatEnabled ? 'A room for messages only.' : 'Only admins and managers write here.'
  return room.chatEnabled
    ? 'Messages stay here after the call ends.'
    : 'Only admins and managers write here. Voice is open to all.'
}

/**
 * A message's text with its web addresses as links. They open in a new tab, with no opener and no
 * referrer, so the page cannot reach back into the app or learn which room it came from.
 */
function MessageBody({ body }: { body: string }) {
  const parts = useMemo(() => linkify(body), [body])
  return parts.map((part, index) =>
    part.href ? (
      <a
        // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one message never move.
        key={index}
        href={part.href}
        target="_blank"
        rel="noopener noreferrer"
        data-inline-link
        className="rounded-sm text-(--ts-accent) underline decoration-(--ts-accent)/40 underline-offset-2 [overflow-wrap:anywhere] outline-none hover:decoration-(--ts-accent) focus-visible:bg-(--ts-accent)/10 focus-visible:shadow-[inset_0_0_0_1px_var(--ts-accent)] focus-visible:[box-decoration-break:clone]"
      >
        {part.text}
      </a>
    ) : (
      part.text
    ),
  )
}
