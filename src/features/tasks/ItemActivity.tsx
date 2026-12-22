import { Delete02Icon, PencilEdit02Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { Fragment, useState } from 'react'
import { canManage, useMe, useMemberMap } from '@/api/queries'
import type { Member, MyChannel } from '@/api/types'
import { ConfirmDialog } from '@/components/Dialog'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { createConfirm } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import { MoreMenu } from '@/components/Menu'
import { EmojiText } from '@/features/chat/emoji/FluentEmoji'
import { linkify } from '@/features/chat/linkify'
import { plainBody, splitMentions } from '@/features/chat/mentions'
import { ageOf } from '@/features/inbox/words'
import { type Ask, type Comment, type HistoryEntry, useActivity, useActivityMutations } from './activity'
import type { Item } from './api'
import { CommentBox, type Sent } from './CommentBox'
import { splitCode } from './code'
import { PRIORITY_NAMES, TYPE_NAMES } from './marks'

type View = 'comments' | 'history' | 'all'
const VIEWS: { id: View; name: string }[] = [
  { id: 'comments', name: 'Comments' },
  { id: 'history', name: 'History' },
  { id: 'all', name: 'All' },
]

const fullDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})
const dueDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
const textButton =
  'flex h-8 cursor-pointer items-center rounded-full px-2.5 text-[13px] text-(--ts-text-3) outline-none transition-colors duration-150 hover:bg-white/[0.06] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.1]'

/** An answered ask stays on the strip this long, with its tick. */
const ANSWERED_SHOWN_MS = 24 * 60 * 60 * 1000

/** An item's conversation: open asks on top, then comments, history or both, and the box. */
export function ItemActivity({ item, channel, now }: { item: Item; channel: MyChannel; now: Date }) {
  const { data } = useActivity(item.id)
  const members = useMemberMap(channel.id)
  const meId = useMe().data?.id
  const mutations = useActivityMutations(item.id)
  const [view, setView] = useState<View>('comments')
  const [replyTo, setReplyTo] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [confirmRemove] = useState(() => createConfirm())

  const comments = data?.comments ?? []
  const asks = data?.asks ?? []
  const count = comments.filter((each) => !each.removed).length
  const tops = comments.filter((each) => !each.parentId)
  const repliesOf = (id: string) => comments.filter((each) => each.parentId === id)
  const openAsks = asks.filter((ask) => !ask.answeredAt)
  const askedIn = (commentId: string) => openAsks.filter((ask) => ask.commentId === commentId)

  const send = async (sent: Sent, parentId: string | null = null) => {
    try {
      await mutations.comment.mutateAsync({ ...sent, parentId })
      return true
    } catch (error) {
      toast.error('Comment not sent', { description: (error as Error).message })
      return false
    }
  }

  const remove = async (comment: Comment) => {
    if (!(await confirmRemove())) return
    mutations.remove.mutate(comment.id, {
      onError: (error) => toast.error('Comment not removed', { description: error.message }),
    })
  }

  const renderComment = (comment: Comment, reply = false) => (
    <CommentRow
      key={comment.id}
      comment={comment}
      reply={reply}
      now={now}
      members={members}
      meId={meId}
      openAsks={askedIn(comment.id)}
      canRemove={comment.authorId === meId || canManage(channel.role)}
      editing={editing === comment.id}
      onReply={() => setReplyTo(comment.parentId ?? comment.id)}
      onEdit={() => setEditing(comment.id)}
      onRemove={() => void remove(comment)}
      editor={
        <CommentBox
          itemId={item.id}
          members={members}
          meId={meId}
          initial={comment.body}
          placeholder="Edit the comment"
          submitLabel="Save"
          extras={false}
          autoFocus
          onCancel={() => setEditing(null)}
          onSend={async ({ body }) => {
            try {
              await mutations.edit.mutateAsync({ commentId: comment.id, body })
              setEditing(null)
              return true
            } catch (error) {
              toast.error('Not saved', { description: (error as Error).message })
              return false
            }
          }}
        />
      }
    />
  )

  const thread = (top: Comment) => {
    const replies = repliesOf(top.id)
    // A removed comment with no replies left is gone.
    if (top.removed && !replies.length) return null
    return (
      <li key={top.id} className="flex flex-col gap-3" data-thread>
        {renderComment(top)}
        {(replies.length > 0 || replyTo === top.id) && (
          <ul className="ml-[46px] flex flex-col gap-3 border-l border-(--ts-line) pl-4">
            {replies.map((each) => (
              <li key={each.id}>{renderComment(each, true)}</li>
            ))}
            {replyTo === top.id && (
              <li>
                <CommentBox
                  itemId={item.id}
                  members={members}
                  meId={meId}
                  placeholder="Write a reply"
                  submitLabel="Reply"
                  autoFocus
                  onCancel={() => setReplyTo(null)}
                  onSend={async (sent) => {
                    const ok = await send(sent, top.id)
                    if (ok) setReplyTo(null)
                    return ok
                  }}
                />
              </li>
            )}
          </ul>
        )}
      </li>
    )
  }

  const history = data?.history ?? []
  const timeline: ({ at: string; comment: Comment } | { at: string; entry: HistoryEntry })[] = [
    ...(view !== 'history' ? tops.map((comment) => ({ at: comment.createdAt, comment })) : []),
    ...(view !== 'comments' ? history.map((entry) => ({ at: entry.at, entry })) : []),
  ].sort((a, b) => a.at.localeCompare(b.at))

  return (
    <section aria-label="Comments" className="flex flex-col gap-4" data-item-activity>
      <WaitingStrip
        asks={asks}
        comments={comments}
        members={members}
        meId={meId}
        now={now}
        onClose={(ask) =>
          mutations.closeAsk.mutate(ask.id, {
            onError: (error) => toast.error('Not closed', { description: error.message }),
          })
        }
        canClose={(ask) => ask.askerId === meId || ask.userId === meId || canManage(channel.role)}
      />

      <div className="flex items-center gap-3">
        <h2 className="flex items-baseline gap-2 text-[13px] leading-5 text-(--ts-text-3)">
          Comments
          {count > 0 && <span className="tabular-nums">{count}</span>}
        </h2>
        <div
          role="tablist"
          aria-label="Show"
          className="ml-auto flex rounded-full border border-(--ts-line) p-0.5"
        >
          {VIEWS.map((each) => (
            <button
              key={each.id}
              type="button"
              role="tab"
              aria-selected={view === each.id}
              data-activity-view={each.id}
              onClick={() => setView(each.id)}
              className="flex h-8 cursor-pointer items-center rounded-full px-3 text-[13px] text-(--ts-text-2) outline-none transition-colors duration-150 hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.06] aria-selected:bg-white/[0.08] aria-selected:text-(--ts-text)"
            >
              {each.name}
            </button>
          ))}
        </div>
      </div>

      {timeline.length === 0 ? (
        <p className="py-2 text-[13px] leading-5 text-(--ts-text-3)">
          {view === 'history'
            ? 'Nothing has changed yet.'
            : 'No comments yet. Share what someone needs to know.'}
        </p>
      ) : (
        <ul className="flex flex-col gap-5">
          {timeline.map((each) =>
            'comment' in each ? (
              thread(each.comment)
            ) : (
              <HistoryRow key={each.entry.id} entry={each.entry} members={members} now={now} />
            ),
          )}
        </ul>
      )}

      <ConfirmDialog
        controller={confirmRemove.controller}
        title="Remove this comment?"
        description="It goes for everyone. Replies to it stay."
        confirmLabel="Remove"
      />
    </section>
  )
}

/** The item's own box, for the bottom of the column. */
export function ItemCommentBox({ item, channel }: { item: Item; channel: MyChannel }) {
  const members = useMemberMap(channel.id)
  const meId = useMe().data?.id
  const { comment } = useActivityMutations(item.id)
  return (
    <CommentBox
      itemId={item.id}
      members={members}
      meId={meId}
      placeholder={`Comment on ${item.key}`}
      onSend={async (sent) => {
        try {
          await comment.mutateAsync(sent)
          return true
        } catch (error) {
          toast.error('Comment not sent', { description: (error as Error).message })
          return false
        }
      }}
    />
  )
}

function CommentRow({
  comment,
  reply,
  now,
  members,
  meId,
  openAsks,
  canRemove,
  editing,
  editor,
  onReply,
  onEdit,
  onRemove,
}: {
  comment: Comment
  reply: boolean
  now: Date
  members: Map<string, Member>
  meId: string | undefined
  openAsks: Ask[]
  canRemove: boolean
  editing: boolean
  editor: React.ReactNode
  onReply: () => void
  onEdit: () => void
  onRemove: () => void
}) {
  const author = comment.authorId ? members.get(comment.authorId) : undefined
  const name = author?.nickname ?? (comment.authorId ? 'Former member' : '')
  const size = reply ? 24 : 32
  if (comment.removed)
    return (
      <div
        className="flex items-center gap-3 text-[13px] leading-5 text-(--ts-text-3)"
        data-comment="removed"
      >
        <span
          className="shrink-0 rounded-[22%] border border-dashed border-white/15"
          style={{ width: size, height: size }}
        />
        This comment was removed.
      </div>
    )
  const mine = comment.authorId === meId
  return (
    <article
      className="group flex gap-3.5"
      data-comment={comment.id}
      aria-label={`${name}, ${fullDate.format(new Date(comment.createdAt))}`}
    >
      <span className="shrink-0 pt-0.5">
        <Face userId={comment.authorId ?? 'gone'} name={name} size={size} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="flex items-baseline gap-2 text-[13px] leading-5">
          <span className="font-medium text-(--ts-text)">{name}</span>
          <time
            dateTime={comment.createdAt}
            title={fullDate.format(new Date(comment.createdAt))}
            className="text-[12px] text-(--ts-text-3) tabular-nums"
          >
            {ageOf(comment.createdAt, now)}
          </time>
          {comment.editedAt && <span className="text-[12px] text-(--ts-text-3)">edited</span>}
        </p>
        {editing ? (
          editor
        ) : (
          <>
            {comment.body && (
              <CommentText
                body={comment.body}
                members={members}
                meId={meId}
                asked={new Set(openAsks.map((ask) => ask.userId))}
              />
            )}
            {comment.files.length > 0 && (
              <ul className="flex flex-wrap gap-2 pt-1" aria-label="Images">
                {comment.files.map((file) => (
                  <li key={file.id}>
                    <a
                      href={`/api/task-files/${file.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Open the image"
                      className="block overflow-hidden rounded-[12px] border border-(--ts-line) outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent)"
                    >
                      <img
                        src={`/api/task-files/${file.id}`}
                        alt=""
                        loading="lazy"
                        width={file.width ?? undefined}
                        height={file.height ?? undefined}
                        className="block h-auto max-h-48 w-auto max-w-[min(20rem,100%)] object-cover"
                      />
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <div className="-ml-2.5 flex items-center gap-0.5">
              <button type="button" className={textButton} onClick={onReply}>
                Reply
              </button>
              <MoreMenu
                label="Comment options"
                className="!size-8 !rounded-full opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 data-[popup-open]:opacity-100 [@media(hover:none)]:opacity-100"
                actions={[
                  mine ? { label: 'Edit', icon: PencilEdit02Icon, onSelect: onEdit } : null,
                  canRemove ? { label: 'Remove', icon: Delete02Icon, onSelect: onRemove } : null,
                ]}
              />
            </div>
          </>
        )}
      </div>
    </article>
  )
}

/**
 * A comment's words: ``` blocks and `code` (in the app's sans, on a darker ground), names, links
 * and emoji. A name asked for input and not answered yet is amber, with a small ring.
 */
function CommentText({
  body,
  members,
  meId,
  asked,
}: {
  body: string
  members: Map<string, Member>
  meId: string | undefined
  asked: Set<string>
}) {
  return (
    <div className="text-[15px] leading-6 text-pretty whitespace-pre-wrap text-(--ts-text) [overflow-wrap:anywhere]">
      {splitCode(body).map((piece, index) =>
        piece.kind === 'block' ? (
          <pre
            // biome-ignore lint/suspicious/noArrayIndexKey: the pieces of one comment never move.
            key={index}
            className="my-1.5 overflow-x-auto rounded-[10px] border border-(--ts-line) bg-black/30 px-3 py-2 font-sans text-[13px] leading-5 whitespace-pre text-(--ts-text) tabular-nums"
          >
            {piece.text}
          </pre>
        ) : piece.kind === 'code' ? (
          <code
            // biome-ignore lint/suspicious/noArrayIndexKey: the pieces of one comment never move.
            key={index}
            className="rounded-md bg-white/[0.08] px-1.5 py-0.5 font-sans text-[13px] tabular-nums"
          >
            {piece.text}
          </code>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: the pieces of one comment never move.
          <Fragment key={index}>
            {splitMentions(piece.text).flatMap((part, at) =>
              part.mention ? (
                <span
                  // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one comment never move.
                  key={at}
                  data-mention
                  data-asked={asked.has(part.mention) || undefined}
                  data-me={part.mention === meId || undefined}
                  className={
                    asked.has(part.mention)
                      ? 'inline-flex items-baseline gap-1.5 rounded-md bg-[#f0b45a]/[0.12] px-2 font-medium text-[#f6d39e]'
                      : 'ts-mention'
                  }
                >
                  {asked.has(part.mention) && (
                    <span
                      aria-hidden
                      className="relative -top-px inline-block size-2 self-center rounded-full border-[1.5px] border-[#f0b45a]"
                    />
                  )}
                  @{members.get(part.mention)?.nickname ?? 'Former member'}
                </span>
              ) : (
                linkify(part.text).map((link, k) =>
                  link.href ? (
                    <a
                      // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one comment never move.
                      key={`${at}-${k}`}
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-sm text-(--ts-accent) underline decoration-(--ts-accent)/40 underline-offset-2 outline-none hover:decoration-(--ts-accent) focus-visible:bg-(--ts-accent)/10"
                    >
                      {link.text}
                    </a>
                  ) : (
                    // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one comment never move.
                    <EmojiText key={`${at}-${k}`} text={link.text} />
                  ),
                )
              ),
            )}
          </Fragment>
        ),
      )}
    </div>
  )
}

/**
 * "Waiting on input": what was asked here and not answered yet (amber ring), and what was
 * answered in the last day (mint tick, with the answer's words). Gone when nothing is left.
 */
function WaitingStrip({
  asks,
  comments,
  members,
  meId,
  now,
  canClose,
  onClose,
}: {
  asks: Ask[]
  comments: Comment[]
  members: Map<string, Member>
  meId: string | undefined
  now: Date
  canClose: (ask: Ask) => boolean
  onClose: (ask: Ask) => void
}) {
  const open = asks.filter((ask) => !ask.answeredAt)
  const answered = asks.filter(
    (ask) => ask.answeredAt && now.getTime() - Date.parse(ask.answeredAt) < ANSWERED_SHOWN_MS,
  )
  if (!open.length && !answered.length) return null
  const words = (id: string | null) => {
    const comment = comments.find((each) => each.id === id)
    return comment ? plainBody(comment.body, members).replace(/\s+/g, ' ').trim() : ''
  }
  const nameOf = (id: string | null) => (id ? (members.get(id)?.nickname ?? 'Former member') : 'Someone')
  return (
    <section
      aria-label="Waiting on input"
      data-waiting={open.length ? 'open' : 'answered'}
      className={`flex flex-col gap-1 rounded-[14px] border px-3 py-2.5 ${
        open.length
          ? 'border-[#f0b45a]/30 bg-[#f0b45a]/[0.06]'
          : 'border-(--ts-accent)/25 bg-(--ts-accent)/[0.05]'
      }`}
    >
      <h2 className="flex items-center gap-2 px-1 pb-1 text-[13px] leading-5">
        <span
          aria-hidden
          className={`size-3 rounded-full border-[1.5px] ${open.length ? 'border-[#f0b45a]' : 'border-(--ts-accent)'}`}
        />
        <span className={`font-medium ${open.length ? 'text-[#f6d39e]' : 'text-[#b6f5e4]'}`}>
          {open.length ? 'Waiting on input' : 'Input answered'}
        </span>
        <span className="text-(--ts-text-3) tabular-nums">
          {[open.length && `${open.length} open`, answered.length && `${answered.length} answered`]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </h2>
      <ul className="flex flex-col">
        {[...open, ...answered].map((ask) => {
          const done = !!ask.answeredAt
          const who = members.get(ask.userId)
          const question = words(ask.commentId)
          const answer = words(ask.answerId)
          return (
            <li
              key={ask.id}
              data-ask={done ? 'answered' : 'open'}
              className="flex min-h-10 items-center gap-3 px-1"
            >
              {done ? (
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-(--ts-accent)/[0.18] text-[#b6f5e4]">
                  <Icon icon={Tick02Icon} size={12} />
                </span>
              ) : (
                <span aria-hidden className="size-5 shrink-0 rounded-full border-[1.5px] border-[#f0b45a]" />
              )}
              <Face userId={ask.userId} name={who?.nickname ?? ''} size={20} />
              <span className="flex min-w-0 flex-1 items-baseline gap-1.5 text-[13px] leading-5">
                <span className={`min-w-0 truncate ${done ? 'text-(--ts-text-2)' : 'text-(--ts-text)'}`}>
                  {question || 'An image'}
                </span>
                <span className={`text-(--ts-text-3) ${done ? 'min-w-0 truncate' : 'shrink-0'}`}>
                  {done
                    ? answer
                      ? `answered: ${answer}`
                      : 'closed'
                    : ask.userId === meId
                      ? `${nameOf(ask.askerId)} asked you`
                      : `asked by ${nameOf(ask.askerId)}`}
                </span>
              </span>
              <span className="shrink-0 text-[12px] text-(--ts-text-3) tabular-nums">
                {ageOf(ask.answeredAt ?? ask.createdAt, now)}
              </span>
              {!done && canClose(ask) && (
                <button
                  type="button"
                  onClick={() => onClose(ask)}
                  className="-mr-1 flex h-8 shrink-0 cursor-pointer items-center rounded-full px-2.5 text-[13px] text-(--ts-text-2) outline-none transition-colors duration-150 hover:bg-white/[0.07] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.1]"
                >
                  Mark answered
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** One change, in a quiet line: "Maya moved it from To do to In progress · 2h". */
function HistoryRow({
  entry,
  members,
  now,
}: {
  entry: HistoryEntry
  members: Map<string, Member>
  now: Date
}) {
  const actor = entry.actorId ? (members.get(entry.actorId)?.nickname ?? 'Former member') : 'Someone'
  const person = (id: string | null) => (id ? (members.get(id)?.nickname ?? 'a former member') : '')
  const day = (value: string | null) => (value ? dueDate.format(new Date(`${value}T12:00:00`)) : '')
  const said = (() => {
    const { before, after } = entry
    switch (entry.field) {
      case 'created':
        return 'created it'
      case 'status':
        return `moved it from ${before} to ${after}`
      case 'assignee':
        return after ? `gave it to ${person(after)}` : `took it from ${person(before)}`
      case 'priority':
        return `set priority to ${PRIORITY_NAMES[after as keyof typeof PRIORITY_NAMES] ?? after}`
      case 'type':
        return `made it a ${(TYPE_NAMES[after as keyof typeof TYPE_NAMES] ?? after ?? '').toLowerCase()}`
      case 'title':
        return `renamed it from “${before}”`
      case 'due':
        return after ? `set it due ${day(after)}` : 'took the due date off'
      case 'points':
        return after ? `set ${after} ${after === '1' ? 'point' : 'points'}` : 'took the points off'
      case 'sprint':
        return after ? `put it in ${after}` : 'moved it to the backlog'
      case 'parent':
        return after ? `put it under ${after}` : `took it out of ${before}`
      // "blocks CUP-5", "is blocked by CUP-2": said from this item.
      case 'link':
        return after ? `linked it: ${after}` : `took off the link: ${before}`
    }
  })()
  return (
    <li
      className="flex items-center gap-3.5 text-[13px] leading-5 text-(--ts-text-2)"
      data-history={entry.field}
    >
      <span className="grid w-8 shrink-0 place-items-center">
        <span aria-hidden className="size-1.5 rounded-full bg-white/25" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="font-medium text-(--ts-text)">{actor}</span> {said}
      </span>
      <time
        dateTime={entry.at}
        title={fullDate.format(new Date(entry.at))}
        className="shrink-0 text-[12px] text-(--ts-text-3) tabular-nums"
      >
        {ageOf(entry.at, now)}
      </time>
    </li>
  )
}
