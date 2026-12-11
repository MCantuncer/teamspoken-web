import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { hasVoice, useMessages } from '@/api/queries'
import type { FileInfo, Member, Room } from '@/api/types'
import { Face } from '@/components/Face'
import { createDialogController } from '@/components/liquid-glass/glass-dialog'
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
export function MessageList({ room, members }: { room: Room; members: Map<string, Member> }) {
  const messages = useMessages(room.id)
  const sentinel = useRef<HTMLLIElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const [viewer] = useState(() => createDialogController())
  const [image, setImage] = useState<{ file: FileInfo; from: string } | null>(null)
  const openImage = useCallback(
    (file: FileInfo, from: string) => {
      setImage({ file, from })
      viewer.open()
    },
    [viewer],
  )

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
    const observer = new IntersectionObserver(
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
      <ImageViewer controller={viewer} image={image} />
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
              onOpenImage={openImage}
            />
          ))}
        </ol>
      </div>
    </>
  )
}

function Group({
  group,
  author,
  arrivals,
  showDay,
  onOpenImage,
}: {
  group: MessageGroup
  author: Member | undefined
  arrivals: ReadonlySet<string>
  showDay: boolean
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
            <span className="truncate text-[15px] leading-5 font-medium">{name}</span>
            <time
              dateTime={first.createdAt}
              title={formatFull(first.createdAt)}
              className="ts-mono text-(--ts-text-3)"
            >
              {formatTime(first.createdAt)}
            </time>
          </div>
          {group.messages.map((message) => (
            <div
              key={message.id}
              className={message.id !== first.id && arrivals.has(message.id) ? 'ts-arrive' : undefined}
            >
              {message.body && (
                <p className="mt-1 text-[15px] leading-[22px] break-words whitespace-pre-wrap text-(--ts-text)">
                  <MessageBody body={message.body} />
                </p>
              )}
              {message.file && <Attachment file={message.file} from={name} onOpenImage={onOpenImage} />}
            </div>
          ))}
        </div>
      </li>
    </>
  )
}

/** The line under "Start of …": what the room is for and who writes in it. */
function startNote(room: Room) {
  if (!hasVoice(room)) return room.chatEnabled ? 'A room for messages only.' : 'Only admins write here.'
  return room.chatEnabled
    ? 'Messages stay here after the call ends.'
    : 'Only admins write here. Voice is open to all.'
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
