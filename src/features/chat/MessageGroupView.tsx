import type { User } from '@/api/types'
import { Avatar } from '@/components/Avatar'
import { formatFull, formatTime } from '@/lib/format'
import type { MessageGroup } from './groupMessages'

/** One author's run of messages: avatar and name once, then each message with a time on hover. */
export function MessageGroupView({ group, author }: { group: MessageGroup; author: User | undefined }) {
  const first = group.messages[0]
  if (!first) return null
  return (
    <article className="group/msg mt-3 grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3">
      <Avatar user={author} size="md" className="mt-0.5" />
      <div className="min-w-0">
        <header className="flex items-baseline gap-2">
          <span
            className="truncate text-sm font-semibold"
            style={author ? { color: `color-mix(in oklab, ${author.color} 55%, white)` } : undefined}
          >
            {author?.nickname ?? 'Someone'}
          </span>
          <time
            dateTime={first.createdAt}
            title={formatFull(first.createdAt)}
            className="text-[11px] text-white/35"
          >
            {formatTime(first.createdAt)}
          </time>
        </header>
        {group.messages.map((message, i) => (
          <div key={message.id} className="group/line relative">
            {i > 0 && (
              <time
                dateTime={message.createdAt}
                title={formatFull(message.createdAt)}
                className="absolute top-0.5 -left-12 w-9 text-right text-[10px] text-white/30 opacity-0 tabular-nums group-hover/line:opacity-100"
              >
                {formatTime(message.createdAt)}
              </time>
            )}
            <p className="text-[14.5px] leading-relaxed break-words whitespace-pre-wrap text-white/90">
              {message.body}
              {message.editedAt && <span className="ml-1 text-[11px] text-white/35">(edited)</span>}
            </p>
          </div>
        ))}
      </div>
    </article>
  )
}
