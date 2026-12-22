import {
  ArrowRight02Icon,
  AtIcon,
  Calendar03Icon,
  CalendarRemove01Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  Comment01Icon,
  Link01Icon,
  MessageQuestionIcon,
  Settings02Icon,
  TickDouble02Icon,
  UserAdd01Icon,
  VolumeHighIcon,
} from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useChannels, useMemberMap } from '@/api/queries'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { notificationState } from '@/features/alerts/alerts'
import { mintButton } from '@/features/calendar/meetingRoom'
import { plainBody } from '@/features/chat/mentions'
import { JOIN_ON_ARRIVAL } from '@/features/stage/useJoinOnArrival'
import { splitCode } from '@/features/tasks/code'
import { useIsPhone } from '@/lib/media'
import { placeOf } from './alerts'
import { type InboxItem, useMarkRead, useReach, useShownInbox } from './api'
import { FOLLOWING_KINDS } from './kinds'
import { ageOf, wordsOf } from './words'

const quietButton =
  'grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-(--ts-text-2) outline-none transition-colors duration-150 hover:bg-white/[0.07] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent'

/** Ticks once a minute, for the items' ages and whether a reminder's room can still be joined. */
function useMinute() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

const kindIcon = {
  'meeting.soon': Clock01Icon,
  'meeting.invited': Calendar03Icon,
  'meeting.moved': Calendar03Icon,
  'meeting.cancelled': CalendarRemove01Icon,
  'meeting.declined': CalendarRemove01Icon,
  'task.assigned': UserAdd01Icon,
  'task.asked': MessageQuestionIcon,
  'task.mentioned': AtIcon,
  'task.answered': CheckmarkCircle02Icon,
  'task.commented': Comment01Icon,
  'task.moved': ArrowRight02Icon,
  'task.ready': Link01Icon,
} as const

const TABS = [
  { id: 'you', name: 'For you' },
  { id: 'following', name: 'Following' },
  { id: 'all', name: 'All' },
] as const
type Tab = (typeof TABS)[number]['id']

/**
 * The Inbox: what happened that is for me, newest first, in New (unread) and Earlier. Opening an
 * item reads it and goes where it points (a reminder's room, or the meeting in its Calendar);
 * a reminder whose meeting has not ended has Join. Beside the dock on a desktop, the whole screen
 * on a phone. Escape, the bell again, or a click outside closes it.
 */
export function InboxPanel({ onClose, onSettings }: { onClose: () => void; onSettings: () => void }) {
  const isPhone = useIsPhone()
  const now = useMinute()
  const navigate = useNavigate()
  const { items, unread, isPending, isError } = useShownInbox()
  const markRead = useMarkRead()
  const panel = useRef<HTMLElement>(null)
  const reach = useReach()
  const browserOn = notificationState() === 'granted' && Object.values(reach).some((each) => each.browser)

  useEffect(() => {
    panel.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (document.querySelector('[role=dialog]:not([data-inbox]),[role=alertdialog]')) return
      onClose()
    }
    const onDown = (event: PointerEvent) => {
      const target = event.target as Element
      if (panel.current?.contains(target) || target.closest('[data-inbox-bell],[role=dialog]')) return
      onClose()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onDown)
    }
  }, [onClose])

  const go = (item: InboxItem, join = false) => {
    if (!item.readAt) markRead.mutate([item.id])
    onClose()
    navigate(placeOf(item), join ? { state: JOIN_ON_ARRIVAL } : undefined)
  }

  const [tab, setTab] = useState<Tab>('you')
  const inTab = (item: InboxItem) =>
    tab === 'all' || (tab === 'following') === FOLLOWING_KINDS.includes(item.kind)
  const shown = items.filter(inTab)
  const counts = {
    you: items.filter((item) => !item.readAt && !FOLLOWING_KINDS.includes(item.kind)).length,
    following: items.filter((item) => !item.readAt && FOLLOWING_KINDS.includes(item.kind)).length,
    all: 0,
  }
  const fresh = shown.filter((item) => !item.readAt)
  const earlier = shown.filter((item) => item.readAt)

  return (
    <aside
      ref={panel}
      tabIndex={-1}
      role="dialog"
      aria-modal={isPhone ? true : undefined}
      aria-label="Inbox"
      data-inbox
      data-panel="inbox"
      className={`ts-inbox fixed z-40 flex flex-col overflow-hidden bg-(--ts-bg) outline-none ${
        isPhone
          ? 'inset-0 pb-[env(safe-area-inset-bottom)]'
          : 'top-3 bottom-3 left-[76px] w-[400px] rounded-[14px] border border-(--ts-line) border-t-(--ts-line-lit) shadow-[0_2px_4px_rgb(0_0_0/0.35),0_32px_64px_-16px_rgb(0_0_0/0.8)]'
      }`}
    >
      <header className="flex h-16 shrink-0 items-center gap-1 pr-3 pl-4">
        {isPhone && (
          <button
            type="button"
            aria-label="Close the Inbox"
            className={`${quietButton} -ml-2`}
            onClick={onClose}
          >
            <Icon icon={Cancel01Icon} />
          </button>
        )}
        <h2 className="mr-auto text-[15px] leading-5 font-medium text-(--ts-text)">Inbox</h2>
        <button
          type="button"
          aria-label="Mark all as read"
          title="Mark all as read"
          className={quietButton}
          disabled={!unread}
          onClick={() => markRead.mutate('all')}
        >
          <Icon icon={TickDouble02Icon} />
        </button>
        <button
          type="button"
          aria-label="Notification settings"
          title="Notification settings"
          className={quietButton}
          onClick={onSettings}
        >
          <Icon icon={Settings02Icon} />
        </button>
      </header>

      <div role="tablist" aria-label="Show" className="flex shrink-0 gap-1 px-3 pb-2">
        {TABS.map((each) => (
          <button
            key={each.id}
            type="button"
            role="tab"
            aria-selected={tab === each.id}
            data-inbox-tab={each.id}
            onClick={() => setTab(each.id)}
            className="flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13px] text-(--ts-text-2) outline-none transition-colors duration-150 hover:bg-white/[0.05] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) aria-selected:bg-white/[0.08] aria-selected:text-(--ts-text)"
          >
            {each.name}
            {counts[each.id] > 0 && (
              <span className="text-[12px] text-(--ts-text-3) tabular-nums">{counts[each.id]}</span>
            )}
          </button>
        ))}
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2 pb-2">
        {isPending ? null : isError ? (
          <p className="px-2 py-8 text-center text-[13px] text-(--ts-text-2)">
            The Inbox did not load. Try again in a moment.
          </p>
        ) : !shown.length ? (
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-[15px] leading-5 text-(--ts-text)">Nothing here yet</p>
            <p className="text-[13px] leading-5 text-pretty text-(--ts-text-2)">
              {tab === 'following'
                ? 'New comments and moves on items you follow land here.'
                : 'Meeting invites, items given to you and questions for you land here.'}
            </p>
          </div>
        ) : (
          <>
            {fresh.length > 0 && <Section title="New" items={fresh} now={now} onGo={go} />}
            {earlier.length > 0 && <Section title="Earlier" items={earlier} now={now} onGo={go} />}
          </>
        )}
      </div>

      <footer className="flex h-14 shrink-0 items-center gap-2 border-t border-(--ts-line) pr-2 pl-4 text-[13px] text-(--ts-text-2)">
        <span className="min-w-0 flex-1 truncate">
          {browserOn ? 'Browser alerts are on for this device' : 'Browser alerts are off for this device'}
        </span>
        <button
          type="button"
          onClick={onSettings}
          className="h-10 shrink-0 cursor-pointer rounded-full px-3 font-medium text-(--ts-text) outline-none hover:bg-white/[0.07] focus-visible:ring-2 focus-visible:ring-(--ts-accent)"
        >
          Change
        </button>
      </footer>
    </aside>
  )
}

function Section({
  title,
  items,
  now,
  onGo,
}: {
  title: string
  items: InboxItem[]
  now: Date
  onGo: (item: InboxItem, join?: boolean) => void
}) {
  return (
    <section aria-label={title} className="flex flex-col">
      <h3 className="px-3 pt-3 pb-2 text-[13px] leading-5 text-(--ts-text-3)">{title}</h3>
      <ul className="flex flex-col gap-0.5">
        {items.map((item) => (
          <Row key={item.id} item={item} now={now} onGo={onGo} />
        ))}
      </ul>
    </section>
  )
}

function Row({
  item,
  now,
  onGo,
}: {
  item: InboxItem
  now: Date
  onGo: (item: InboxItem, join?: boolean) => void
}) {
  const members = useMemberMap(item.channelId)
  const channel = useChannels().data?.find((each) => each.id === item.channelId)
  const actor = item.actorId ? members.get(item.actorId) : undefined
  const words = wordsOf(item, actor?.nickname ?? 'Someone')
  const unread = !item.readAt
  const ends = item.data.endsAt ? Date.parse(item.data.endsAt) : 0
  const canJoin = item.kind === 'meeting.soon' && !!item.data.roomId && ends > now.getTime()
  const cancelled = item.kind === 'meeting.cancelled'
  const label = `${words.actor}${words.action}${words.title}${words.after}. ${words.detail}${unread ? ', unread' : ''}`

  return (
    <li data-inbox-item={item.kind} className="group relative flex gap-3 rounded-[10px] px-3 py-3">
      {/* The whole row opens the item; Join sits above it. */}
      <button
        type="button"
        aria-label={label}
        onClick={() => onGo(item)}
        className={`absolute inset-0 cursor-pointer rounded-[10px] outline-none transition-colors duration-150 hover:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset ${
          unread ? 'bg-white/[0.025]' : ''
        }`}
      />
      {unread && (
        <span
          aria-hidden
          className="pointer-events-none absolute top-[26px] left-1 size-1.5 rounded-full bg-(--ts-accent)"
        />
      )}
      <span aria-hidden className="pointer-events-none relative size-9 shrink-0">
        {item.actorId ? (
          <Face userId={item.actorId} name={actor?.nickname ?? '?'} size={36} />
        ) : (
          <span className="grid size-9 place-items-center rounded-[7.9px] border border-(--ts-accent)/25 bg-linear-to-b from-(--ts-accent)/[0.2] to-(--ts-accent)/[0.1] text-[#b6f5e4]">
            <Icon icon={kindIcon[item.kind]} size={18} />
          </span>
        )}
        {item.actorId && (
          <span
            className={`absolute -right-1.5 -bottom-1.5 grid size-[18px] place-items-center rounded-full border-2 border-(--ts-bg) ${
              cancelled || item.kind === 'meeting.declined'
                ? 'bg-[#3a2622] text-[#f2b8a8]'
                : 'bg-[#2A2A2F] text-(--ts-text)'
            }`}
          >
            <Icon icon={kindIcon[item.kind]} size={10} />
          </span>
        )}
      </span>
      <span className="pointer-events-none flex min-w-0 flex-1 flex-col">
        <span aria-hidden className="flex flex-col gap-0.5">
          <span className="flex items-baseline gap-3">
            <span
              className={`min-w-0 flex-1 text-[13px] leading-5 text-pretty ${unread ? 'text-(--ts-text)' : 'text-(--ts-text-2)'}`}
            >
              {words.actor && <span className="font-medium text-(--ts-text)">{words.actor}</span>}
              {words.action}
              <span
                className={`font-medium text-(--ts-text) ${cancelled ? 'line-through decoration-(--ts-text-3)' : ''}`}
              >
                {words.title}
              </span>
              {words.after}
            </span>
            <span className="shrink-0 text-[12px] leading-5 text-(--ts-text-3) tabular-nums">
              {ageOf(item.createdAt, now)}
            </span>
          </span>
          <span className="truncate text-[13px] leading-5 text-(--ts-text-2)">
            {[words.detail, channel?.name].filter(Boolean).join(' · ')}
          </span>
          {(item.data.reason || item.data.excerpt) && (
            <span className="mt-1 line-clamp-3 border-l-2 border-(--ts-line-lit) pr-3 pl-3 text-[13px] leading-5 text-pretty text-(--ts-text)">
              {item.data.reason ?? excerptText(item.data.excerpt ?? '', members)}
            </span>
          )}
        </span>
        {canJoin && (
          <span className="pointer-events-auto relative mt-2 flex">
            <button type="button" className={`${mintButton} h-9`} onClick={() => onGo(item, true)}>
              <Icon icon={VolumeHighIcon} size={16} />
              Join
            </button>
          </span>
        )}
      </span>
    </li>
  )
}

/** A comment's start as plain words: names as @Name, code without its backticks, one line. */
function excerptText(body: string, members: Parameters<typeof plainBody>[1]) {
  return splitCode(plainBody(body, members).replace(/`{1,3}$/, ''))
    .map((piece) => piece.text)
    .join(' ')
    .replace(/`{3}/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}
