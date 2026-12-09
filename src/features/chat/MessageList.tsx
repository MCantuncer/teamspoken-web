import { useEffect, useMemo, useRef } from 'react'
import { useMessages, useUserMap } from '@/api/queries'
import { formatDay } from '@/lib/format'
import { groupMessages } from './groupMessages'
import { MessageGroupView } from './MessageGroupView'

/**
 * The room's messages. The scroller is `flex-col-reverse`, so it starts at the bottom, stays
 * there as messages arrive, and keeps its place when older pages load above.
 */
export function MessageList({ roomId, roomName }: { roomId: string; roomName: string }) {
  const messages = useMessages(roomId)
  const users = useUserMap()
  const sentinel = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)

  const flat = useMemo(() => messages.data?.pages.flatMap((page) => page.messages) ?? [], [messages.data])
  const groups = useMemo(() => groupMessages(flat), [flat])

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
    <div
      ref={scroller}
      role="log"
      aria-label={`Messages in ${roomName}`}
      aria-live="polite"
      // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region must be reachable by keyboard (WCAG 2.1.1).
      tabIndex={0}
      className="flex min-h-0 flex-col-reverse overflow-y-auto px-4 pt-4 pb-2 outline-none focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:ring-inset"
    >
      {messages.isPending ? (
        <p className="py-6 text-center text-sm text-white/40">Loading messages…</p>
      ) : messages.isError ? (
        <p className="py-6 text-center text-sm text-rose-300">Couldn’t load messages.</p>
      ) : (
        <>
          {groups.map((group) => (
            <div key={group.key}>
              {group.newDay && (
                <div className="my-4 flex items-center gap-3 text-[11px] font-semibold tracking-wider text-white/35 uppercase">
                  <span className="h-px flex-1 bg-white/[0.08]" />
                  {formatDay(group.messages[0]?.createdAt ?? '')}
                  <span className="h-px flex-1 bg-white/[0.08]" />
                </div>
              )}
              <MessageGroupView group={group} author={users.get(group.authorId)} />
            </div>
          ))}
          {hasNextPage ? (
            <div ref={sentinel} className="py-3 text-center text-xs text-white/35">
              {isFetchingNextPage ? 'Loading older messages…' : ''}
            </div>
          ) : (
            <div className="pt-6 pb-4">
              <p className="text-xl font-semibold tracking-tight">Welcome to {roomName}</p>
              <p className="mt-1 text-sm text-white/45">This is the start of the room’s chat.</p>
            </div>
          )}
        </>
      )}
    </div>
  )
}
