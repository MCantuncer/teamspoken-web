import {
  ArrowTurnBackwardIcon,
  Copy01Icon,
  Delete02Icon,
  Flag01Icon,
  PencilEdit02Icon,
  SmileIcon,
  TaskAdd01Icon,
} from '@hugeicons/core-free-icons'
import { Menu, MenuContent, MenuContextTrigger, MenuItem } from '@ui-sdk/react/menu'
import {
  type MouseEvent,
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import { hasVoice, useDeleteMessage, useMessages, useReact } from '@/api/queries'
import type { FileInfo, Member, Message, Reaction, Role, Room } from '@/api/types'
import { ConfirmDialog } from '@/components/Dialog'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { createConfirm, createDialogController } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import { ActionItems, type MenuAction, menuContentClass } from '@/components/Menu'
import { canModerate, NameWithRole, outranks } from '@/features/members/roles'
import { useReport } from '@/features/safety/useReport'
import { MessageTasks, useTaskFromMessage } from '@/features/tasks/chatTasks'
import { useFunHere } from '@/features/theme/funHere'
import { formatDay, formatFull, formatTime } from '@/lib/format'
import { useArrivals } from '@/lib/useArrivals'
import { Emoji, EmojiText } from './emoji/FluentEmoji'
import { onlyEmoji, splitEmoji, useFluent } from './emoji/fluent'
import { Attachment, ImageViewer } from './files/Attachment'
import { groupMessages, type MessageGroup } from './groupMessages'
import { linkify } from './linkify'
import { plainBody, splitMentions } from './mentions'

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
  canWrite,
  marked,
  onReply,
  onEdit,
}: {
  room: Room
  members: Map<string, Member>
  myRole: Role
  meId: string | undefined
  /** Whether I may write here: replying, reacting and editing follow it. */
  canWrite: boolean
  /** The message being answered or edited in the field: it stays lit meanwhile. */
  marked: string | undefined
  onReply: (message: Message) => void
  onEdit: (message: Message) => void
}) {
  const messages = useMessages(room.id)
  const remove = useDeleteMessage(room.id, meId)
  const [confirmDelete] = useState(() => createConfirm())
  /** Whose message the confirm is about: mine goes for good, anyone else's is removed. */
  const [deleting, setDeleting] = useState<'mine' | 'theirs'>('mine')
  /**
   * My own messages, and (managers and up) those of people ranked below me; one who left counts as
   * a member. A removed message stays as it is.
   */
  const canDelete = (message: Message) =>
    !message.removedAt &&
    (message.authorId === meId ||
      (canModerate(myRole) && outranks(myRole, members.get(message.authorId)?.role ?? 'member')))
  const askDelete = async (message: Message) => {
    const mine = message.authorId === meId
    setDeleting(mine ? 'mine' : 'theirs')
    if (!(await confirmDelete())) return
    remove.mutate(message, {
      onError: (error) =>
        toast.error(mine ? 'Message not deleted' : 'Message not removed', { description: error.message }),
    })
  }
  const react = useReact(room.id, meId)
  const toggleReaction = (message: Message, emoji: string) => {
    if (!meId) return
    const mine = message.reactions.some((r) => r.emoji === emoji && r.userIds.includes(meId))
    react.mutate(
      { message, emoji, on: !mine },
      { onError: (error) => toast.error('Reaction not added', { description: error.message }) },
    )
  }
  /** Touch screens have no hover: a tap on a message shows its tools, another tap puts them away. */
  const [tapped, setTapped] = useState<string | null>(null)
  /**
   * The message under the pointer or holding the focus. Only it (and a tapped one) has its tools
   * drawn: a set of buttons on every message of a long history slows everything that reads the
   * page, the glass kit's page copy first.
   */
  const [hot, setHot] = useState<string | null>(null)
  const { reportMessage, reportDialog } = useReport()
  /** Anyone else's message can be reported; only Speik's admins see reports. */
  const canReport = (message: Message) => message.authorId !== meId && !message.removedAt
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
  /** Brings the answered message into view and lights it for a moment, when it is loaded. */
  const showMessage = (id: string) => {
    const target = scroller.current?.querySelector<HTMLElement>(`[data-message="${CSS.escape(id)}"]`)
    if (!target) return
    target.scrollIntoView({ block: 'center', behavior: 'smooth' })
    target.classList.remove('ts-flash')
    void target.offsetWidth
    target.classList.add('ts-flash')
  }

  // The same functions on every render, so a group whose messages did not change is not drawn
  // again (see `Group`): with a long history loaded, drawing every group on each hover or new
  // message took a tenth of a second or more.
  const onTap = useCallback((id: string) => setTapped((current) => (current === id ? null : id)), [])
  const replyTo = useStable(onReply)
  const edit = useStable(onEdit)
  const reactTo = useStable(toggleReaction)
  const show = useStable(showMessage)
  const mayDelete = useStable(canDelete)
  const deleteMessage = useStable((message: Message) => void askDelete(message))
  const mayReport = useStable(canReport)
  const report = useStable((message: Message) =>
    reportMessage(message.id, members.get(message.authorId)?.nickname ?? 'They'),
  )

  const flat = useMemo(() => messages.data?.pages.flatMap((page) => page.messages) ?? [], [messages.data])

  // T on a message makes a task from it, where the channel has Tasks on.
  const tasks = useTaskFromMessage(room)
  const canTask = canWrite && tasks.canMake
  const taskFrom = useStable((message: Message) => tasks.open(message))
  useEffect(() => {
    if (!canTask) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 't' || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as Element
      if (target.closest('input, textarea, select, [contenteditable]')) return
      if (target.ownerDocument.querySelector('[role=dialog],[role=alertdialog],[role=menu]')) return
      const id = tapped ?? hot
      const message = id ? flat.find((each) => each.id === id) : undefined
      if (!message || message.removedAt) return
      event.preventDefault()
      taskFrom(message)
    }
    const view = scroller.current?.ownerDocument.defaultView ?? window
    view.addEventListener('keydown', onKey)
    return () => view.removeEventListener('keydown', onKey)
  }, [canTask, tapped, hot, flat, taskFrom])

  /**
   * A right-click on a message offers its tools as a menu, with quick reactions on top. One menu
   * serves the whole history: the message is the one under the pointer. Links, images, media, a
   * text selection and the space between messages keep the browser's own menu (copy, save, open);
   * so do touch screens, where a tap shows the tools.
   */
  const [menuFor, setMenuFor] = useState<Message | null>(null)
  const [touch] = useState(() => matchMedia('(hover: none)').matches)
  const pickForMenu = (event: MouseEvent) => {
    const target = event.target as Element
    const id = target.closest('[data-message]')?.getAttribute('data-message')
    const message = id ? flat.find((each) => each.id === id) : undefined
    const selected = !!target.ownerDocument.getSelection()?.toString().trim()
    if (
      !message ||
      message.removedAt ||
      selected ||
      target.closest('a, img, audio, video, button, [data-tools]')
    ) {
      // Stopped before the menu's own handler hears it, so the browser's menu shows.
      event.stopPropagation()
      return
    }
    setMenuFor(message)
  }
  const menuActions = (message: Message): (MenuAction | null)[] => [
    canWrite ? { label: 'Reply', icon: ArrowTurnBackwardIcon, onSelect: () => onReply(message) } : null,
    canTask ? { label: 'Make a task', icon: TaskAdd01Icon, onSelect: () => taskFrom(message) } : null,
    canWrite && message.authorId === meId && message.body
      ? { label: 'Edit message', icon: PencilEdit02Icon, onSelect: () => onEdit(message) }
      : null,
    message.body
      ? {
          label: 'Copy text',
          icon: Copy01Icon,
          onSelect: () => void navigator.clipboard.writeText(plainBody(message.body ?? '', members)),
        }
      : null,
    null,
    canReport(message)
      ? { label: 'Report message', icon: Flag01Icon, onSelect: () => report(message) }
      : null,
    canDelete(message)
      ? {
          label: message.authorId === meId ? 'Delete message' : 'Remove message',
          icon: Delete02Icon,
          onSelect: () => deleteMessage(message),
        }
      : null,
  ]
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
        <Menu>
          <MenuContextTrigger disabled={touch} onContextMenuCapture={pickForMenu}>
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
                  members={members}
                  meId={meId}
                  marked={within(group, marked)}
                  tapped={within(group, tapped)}
                  hot={within(group, hot)}
                  onHot={setHot}
                  onTap={onTap}
                  onReply={canWrite ? replyTo : undefined}
                  onTask={canTask ? taskFrom : undefined}
                  room={room}
                  onEdit={canWrite ? edit : undefined}
                  onReact={canWrite ? reactTo : undefined}
                  onShow={show}
                  arrivals={
                    group.messages.some((message) => arrivals.has(message.id)) ? arrivals : NO_ARRIVALS
                  }
                  showDay={group.newDay && (index > 0 || !hasNextPage)}
                  canDelete={mayDelete}
                  onDelete={deleteMessage}
                  canReport={mayReport}
                  onReport={report}
                  onOpenImage={openImage}
                />
              ))}
            </ol>
          </MenuContextTrigger>
          {menuFor && (
            <MessageMenu
              message={menuFor}
              onReact={canWrite && meId ? (emoji) => toggleReaction(menuFor, emoji) : undefined}
              mine={(emoji) =>
                !!meId && menuFor.reactions.some((r) => r.emoji === emoji && r.userIds.includes(meId))
              }
              actions={menuActions(menuFor)}
            />
          )}
        </Menu>
        {createPortal(tasks.dialog, document.body)}
        <ConfirmDialog
          controller={confirmDelete.controller}
          title={deleting === 'mine' ? 'Delete this message?' : 'Remove this message?'}
          description={
            deleting === 'mine'
              ? 'It goes for everyone. You can’t undo this.'
              : 'Everyone sees “Message removed by a moderator” in its place. Speik’s admins keep a copy for 30 days.'
          }
          confirmLabel={deleting === 'mine' ? 'Delete' : 'Remove'}
        />
      </div>
      <ImageViewer controller={viewer} image={image} />
      {reportDialog}
    </>
  )
}

const NO_ARRIVALS: ReadonlySet<string> = new Set()

/** A message's right-click menu: a row of quick reactions, then its tools (see `pickForMenu`). */
function MessageMenu({
  message,
  onReact,
  mine,
  actions,
}: {
  message: Message
  onReact: ((emoji: string) => void) | undefined
  mine: (emoji: string) => boolean
  actions: (MenuAction | null)[]
}) {
  const items = actions.filter((action, index) => action || (index > 0 && actions[index - 1]))
  while (items.length && !items.at(-1)) items.pop()
  while (items.length && !items[0]) items.shift()
  return (
    <MenuContent key={message.id} side="bottom" align="start" className={menuContentClass}>
      {onReact && (
        <div className="flex gap-0.5 px-0.5 pb-1">
          {QUICK_REACTIONS.slice(0, 6).map((emoji) => (
            <MenuItem
              key={emoji}
              label={`React with ${emoji}`}
              aria-label={`React with ${emoji}`}
              onSelect={() => onReact(emoji)}
              className={`grid size-8 cursor-pointer place-items-center rounded-lg outline-none select-none data-[highlighted]:bg-white/[0.07] ${
                mine(emoji) ? 'bg-(--ts-accent)/15' : ''
              }`}
            >
              <Emoji char={emoji} className="size-[18px]" />
            </MenuItem>
          ))}
        </div>
      )}
      {onReact && items.length > 0 && <div aria-hidden className="mx-3 mb-1 h-px bg-white/[0.07]" />}
      <ActionItems items={items} />
    </MenuContent>
  )
}

/** `id` when it is one of the group's messages, else null: other groups need not hear of it. */
const within = (group: MessageGroup, id: string | null | undefined) =>
  id && group.messages.some((message) => message.id === id) ? id : null

/** A function that keeps one identity and always calls the latest `fn`. */
function useStable<A extends unknown[], R>(fn: (...args: A) => R) {
  const latest = useRef(fn)
  useLayoutEffect(() => {
    latest.current = fn
  })
  return useCallback((...args: A) => latest.current(...args), [])
}

/**
 * A group is drawn again only when something it shows changed. Its object is made afresh with
 * each list (`groupMessages`), so the group compares by its messages, which keep their identity
 * while unchanged.
 */
const Group = memo(GroupRows, (before, after) => {
  for (const key of Object.keys(after) as (keyof typeof after)[]) {
    if (key === 'group') continue
    if (before[key] !== after[key]) return false
  }
  const a = before.group.messages
  const b = after.group.messages
  return (
    before.group.key === after.group.key &&
    before.group.authorId === after.group.authorId &&
    a.length === b.length &&
    a.every((message, index) => message === b[index])
  )
})

function GroupRows({
  group,
  author,
  members,
  meId,
  marked,
  tapped,
  hot,
  onHot,
  onTap,
  onReply,
  onTask,
  room,
  onEdit,
  onReact,
  onShow,
  arrivals,
  showDay,
  canDelete,
  onDelete,
  canReport,
  onReport,
  onOpenImage,
}: {
  group: MessageGroup
  author: Member | undefined
  members: Map<string, Member>
  meId: string | undefined
  marked: string | null
  tapped: string | null
  hot: string | null
  onHot: (id: string) => void
  onTap: (id: string) => void
  onReply: ((message: Message) => void) | undefined
  onTask: ((message: Message) => void) | undefined
  room: Room
  onEdit: ((message: Message) => void) | undefined
  onReact: ((message: Message, emoji: string) => void) | undefined
  onShow: (id: string) => void
  arrivals: ReadonlySet<string>
  showDay: boolean
  canDelete: (message: Message) => boolean
  onDelete: (message: Message) => void
  canReport: (message: Message) => boolean
  onReport: (message: Message) => void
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
        <Face userId={group.authorId} name={name} size={28} />
        <div className="min-w-0 flex-1">
          <div className="flex h-5 items-baseline gap-2">
            <NameWithRole name={name} role={author?.role} className="text-[15px] leading-5 font-medium" />
            <time
              dateTime={first.createdAt}
              title={formatFull(first.createdAt)}
              className="ts-nums text-(--ts-text-3)"
            >
              {formatTime(first.createdAt)}
            </time>
          </div>
          {group.messages.map((message) => (
            // biome-ignore lint/a11y/noStaticElementInteractions: a tap shows the tools on touch screens; with a keyboard they are reached by Tab.
            // biome-ignore lint/a11y/useKeyWithClickEvents: as above.
            <div
              key={message.id}
              data-message={message.id}
              data-open={tapped === message.id || undefined}
              data-marked={marked === message.id || undefined}
              data-mentioned={(!!meId && message.mentions.includes(meId)) || undefined}
              data-removed={!!message.removedAt || undefined}
              className="ts-message group/message relative"
              onMouseEnter={() => onHot(message.id)}
              onFocus={() => onHot(message.id)}
              onClick={(event) => {
                if (!matchMedia('(hover: none)').matches) return
                if ((event.target as Element).closest('a, button, img, audio, [data-tools]')) return
                onTap(message.id)
              }}
            >
              <div className={message.id !== first.id && arrivals.has(message.id) ? 'ts-arrive' : undefined}>
                {message.replyTo && (
                  <Quote
                    name={members.get(message.replyTo.authorId)?.nickname ?? 'Former member'}
                    text={quoteText(message.replyTo, members)}
                    onShow={() => onShow(message.replyTo?.id ?? '')}
                  />
                )}
                {message.removedAt && (
                  <p
                    title={`Removed ${formatFull(message.removedAt)}`}
                    className="mt-1 text-[15px] leading-[22px] text-(--ts-text-3) select-none"
                  >
                    Message removed by a moderator
                  </p>
                )}
                {message.body && (
                  <p className="mt-1 text-[15px] leading-[22px] break-words whitespace-pre-wrap text-(--ts-text)">
                    <MessageBody body={message.body} members={members} meId={meId} />
                    {message.editedAt && (
                      <span
                        title={`Edited ${formatFull(message.editedAt)}`}
                        className="ml-1.5 text-[12px] text-(--ts-text-3) select-none"
                      >
                        edited
                      </span>
                    )}
                  </p>
                )}
                {message.file && <Attachment file={message.file} from={name} onOpenImage={onOpenImage} />}
                {!message.removedAt && <MessageTasks message={message} room={room} />}
                {message.reactions.length > 0 && (
                  <Reactions
                    reactions={message.reactions}
                    members={members}
                    meId={meId}
                    onToggle={onReact ? (emoji) => onReact(message, emoji) : undefined}
                  />
                )}
              </div>
              {(hot === message.id || tapped === message.id) && !message.removedAt && (
                <MessageTools
                  onReact={onReact ? (emoji) => onReact(message, emoji) : undefined}
                  onReply={onReply ? () => onReply(message) : undefined}
                  onTask={onTask ? () => onTask(message) : undefined}
                  onEdit={
                    onEdit && message.authorId === meId && message.body ? () => onEdit(message) : undefined
                  }
                  onDelete={canDelete(message) ? () => onDelete(message) : undefined}
                  onReport={canReport(message) ? () => onReport(message) : undefined}
                />
              )}
            </div>
          ))}
        </div>
      </li>
    </>
  )
}

const toolButton =
  'ts-row grid size-8 cursor-pointer place-items-center rounded-lg text-(--ts-text-2) outline-none hover:bg-(--ts-raised) focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset'

/** The emoji one press away. Any other emoji can be typed as a message. */
export const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🎉', '🔥', '👀']

/**
 * A message's tools, shown on hover at its top right (on a touch screen, in a row under the
 * message after a tap on it): react, reply, edit (my own), report (anyone else's) and delete (my own, or one a
 * manager may remove). React swaps the tools for a row of emoji, in place.
 */
function MessageTools({
  onReact,
  onReply,
  onTask,
  onEdit,
  onDelete,
  onReport,
}: {
  onReact?: ((emoji: string) => void) | undefined
  onReply?: (() => void) | undefined
  onTask?: (() => void) | undefined
  onEdit?: (() => void) | undefined
  onDelete?: (() => void) | undefined
  onReport?: (() => void) | undefined
}) {
  const [picking, setPicking] = useState(false)
  if (!onReact && !onReply && !onEdit && !onDelete && !onReport) return null
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: leaving the tools puts the emoji row away.
    <div
      data-tools
      onMouseLeave={() => setPicking(false)}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && picking) {
          event.stopPropagation()
          setPicking(false)
        }
      }}
      className="ts-tools absolute -top-6 right-0 flex rounded-lg bg-(--ts-surface-solid) opacity-0 group-hover/message:opacity-100 focus-within:opacity-100 [@media(hover:none)]:static [@media(hover:none)]:mt-1 [@media(hover:none)]:-ml-2 [@media(hover:none)]:hidden [@media(hover:none)]:bg-transparent group-data-open/message:[@media(hover:none)]:flex group-data-open/message:[@media(hover:none)]:opacity-100"
    >
      {picking && onReact ? (
        QUICK_REACTIONS.map((emoji, index) => (
          <button
            key={emoji}
            type="button"
            // biome-ignore lint/a11y/noAutofocus: the row replaces the button that opened it; focus follows.
            autoFocus={index === 0}
            aria-label={`React with ${emoji}`}
            onClick={() => {
              onReact(emoji)
              setPicking(false)
            }}
            className={`${toolButton} text-[16px] leading-none`}
          >
            <Emoji char={emoji} className="size-[18px]" />
          </button>
        ))
      ) : (
        <>
          {onReact && <ToolButton label="Add reaction" icon={SmileIcon} onClick={() => setPicking(true)} />}
          {onReply && <ToolButton label="Reply" icon={ArrowTurnBackwardIcon} onClick={onReply} />}
          {onTask && <ToolButton label="Make a task (T)" icon={TaskAdd01Icon} onClick={onTask} />}
          {onEdit && <ToolButton label="Edit message" icon={PencilEdit02Icon} onClick={onEdit} />}
          {onReport && <ToolButton label="Report message" icon={Flag01Icon} onClick={onReport} />}
          {onDelete && <ToolButton label="Delete message" icon={Delete02Icon} onClick={onDelete} danger />}
        </>
      )}
    </div>
  )
}

function ToolButton({
  label,
  icon,
  onClick,
  danger = false,
}: {
  label: string
  icon: Parameters<typeof Icon>[0]['icon']
  onClick: () => void
  danger?: boolean
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`${toolButton} ${danger ? 'hover:text-(--ts-danger)' : 'hover:text-(--ts-text)'}`}
    >
      <Icon icon={icon} size={14} />
    </button>
  )
}

/** What a quote says: the answered message's words, or what it was when it had none. */
function quoteText(reply: NonNullable<Message['replyTo']>, members: Map<string, Member>) {
  if (reply.removed) return 'Message removed'
  const words = plainBody(reply.body, members).replace(/\s+/g, ' ').trim()
  if (words) return words
  return reply.fileKind === 'audio' ? 'Voice message' : reply.fileKind === 'image' ? 'Image' : 'Message'
}

/** The message a reply answers, as one quiet line over it. A press brings that message into view. */
function Quote({ name, text, onShow }: { name: string; text: string; onShow: () => void }) {
  return (
    <button
      type="button"
      data-quote
      onClick={onShow}
      title="Show the message"
      className="-mb-1.5 -ml-2 flex h-8 max-w-[calc(100%+8px)] cursor-pointer items-center gap-2 rounded-lg px-2 text-left text-[13px] leading-5 text-(--ts-text-3) outline-none hover:text-(--ts-text-2) focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset"
    >
      <span aria-hidden className="h-3.5 w-0.5 shrink-0 rounded-full bg-(--ts-line-lit)" />
      <span className="shrink-0 font-medium text-(--ts-text-2)">{name}</span>
      <span className="truncate">{text}</span>
    </button>
  )
}

/**
 * The emoji on a message, each with how many people put it there. Mine wear the accent; a press
 * adds mine or takes it back. The names are in the title.
 */
function Reactions({
  reactions,
  members,
  meId,
  onToggle,
}: {
  reactions: Reaction[]
  members: Map<string, Member>
  meId: string | undefined
  onToggle: ((emoji: string) => void) | undefined
}) {
  return (
    <div data-reactions className="flex flex-wrap gap-1">
      {reactions.map((reaction) => {
        const mine = !!meId && reaction.userIds.includes(meId)
        const names = reaction.userIds.map((id) =>
          id === meId ? 'You' : (members.get(id)?.nickname ?? 'Former member'),
        )
        return (
          <button
            key={reaction.emoji}
            type="button"
            disabled={!onToggle}
            aria-pressed={mine}
            aria-label={`${reaction.emoji} ${reaction.userIds.length}, ${names.join(', ')}`}
            title={names.join(', ')}
            onClick={() => onToggle?.(reaction.emoji)}
            className="group/chip flex h-8 cursor-pointer items-center rounded-full outline-none disabled:cursor-default"
          >
            <span className="ts-reaction ts-row flex h-6 items-center gap-1 rounded-full border border-(--ts-line) bg-(--ts-raised) px-2 text-[12px] leading-none text-(--ts-text-2) group-hover/chip:border-(--ts-line-lit) group-focus-visible/chip:ring-2 group-focus-visible/chip:ring-(--ts-accent)">
              <span aria-hidden className="flex text-[14px] leading-none">
                <Emoji char={reaction.emoji} className="size-4" />
              </span>
              <span className="tabular-nums">{reaction.userIds.length}</span>
            </span>
          </button>
        )
      })}
    </div>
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
function MessageBody({
  body,
  members,
  meId,
}: {
  body: string
  members: Map<string, Member>
  meId: string | undefined
}) {
  const parts = useMemo(
    () =>
      splitMentions(body).flatMap((part): { text: string; mention?: string; href?: string }[] =>
        part.mention ? [part] : linkify(part.text),
      ),
    [body],
  )
  const has = useFluent()
  // A message of only a few emoji draws them large, as Discord does.
  // Not in a channel with big emoji turned off.
  const fun = useFunHere()
  const big = useMemo(() => fun && onlyEmoji(splitEmoji(body, has)), [body, has, fun])
  return parts.map((part, index) =>
    part.mention ? (
      <span
        // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one message never move.
        key={index}
        data-mention
        data-me={part.mention === meId || undefined}
        className="ts-mention"
      >
        @{members.get(part.mention)?.nickname ?? 'Former member'}
      </span>
    ) : part.href ? (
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
      // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one message never move.
      <EmojiText key={index} text={part.text} big={big} />
    ),
  )
}
