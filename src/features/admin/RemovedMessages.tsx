import { useId, useState } from 'react'
import { useRemovedMessages } from '@/api/queries'
import type { RemovedMessage } from '@/api/types'
import { Face } from '@/components/Face'
import { formatDay, formatFull, formatTime } from '@/lib/format'

/**
 * Messages that channel managers and up removed in the last 30 days, with their text, newest
 * first: so an admin can see what was taken down, by whom, and spot a moderator who removes too
 * much. Folded away under its heading; nothing shows while there are none. The API logs each look.
 */
export function RemovedMessages() {
  const { data: messages = [] } = useRemovedMessages()
  const [open, setOpen] = useState(false)
  const listId = useId()
  if (messages.length === 0) return null
  return (
    <section aria-labelledby={`${listId}-title`} className="mt-2 flex max-h-[35%] min-h-0 shrink-0 flex-col">
      <h2 id={`${listId}-title`} className="flex h-8 items-center text-[13px] text-(--ts-text-3)">
        Removed messages
        <span className="ml-2 tabular-nums">{messages.length}</span>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen((value) => !value)}
          className="ts-row ml-auto -mr-3 h-8 cursor-pointer rounded-lg px-3 text-[13px] text-(--ts-text-2) outline-none hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset"
        >
          {open ? 'Hide' : 'Show'}
        </button>
      </h2>
      {open && (
        <ul id={listId} className="-mx-3 min-h-0 overflow-y-auto px-3 [scrollbar-width:thin]">
          {messages.map((message) => (
            <Removed key={message.messageId} message={message} />
          ))}
        </ul>
      )}
    </section>
  )
}

function Removed({ message }: { message: RemovedMessage }) {
  const where = message.channel ? `${message.channel.name} · ${message.roomName}` : message.roomName
  const extra = message.fileKind === 'image' ? 'Image' : message.fileKind === 'audio' ? 'Voice message' : null
  return (
    <li className="flex gap-3 border-b border-(--ts-line) py-3 last:border-b-0">
      <Face
        userId={message.author.id}
        name={message.author.nickname}
        size={32}
        look={{ photo: message.author.avatarUrl, seed: message.author.avatarSeed }}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-[15px] leading-5">{message.author.nickname}</span>
          <span className="truncate text-[13px] leading-5 text-(--ts-text-3)">
            {where} · removed by {message.removedBy?.nickname ?? 'a former member'} ·{' '}
            <time dateTime={message.removedAt} title={formatFull(message.removedAt)}>
              {formatDay(message.removedAt)} {formatTime(message.removedAt)}
            </time>
          </span>
        </span>
        {(message.body || extra) && (
          <blockquote className="rounded-lg border border-(--ts-line) bg-(--ts-raised) px-3 py-2 text-[13px] leading-5 break-words whitespace-pre-wrap text-(--ts-text)">
            {message.body}
            {extra && (
              <span className="block text-(--ts-text-3)">
                {message.body ? `With ${extra.toLowerCase()} (not kept)` : `${extra} (not kept)`}
              </span>
            )}
          </blockquote>
        )}
      </div>
    </li>
  )
}
