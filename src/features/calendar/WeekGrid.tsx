import { RepeatIcon } from '@hugeicons/core-free-icons'
import {
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react'
import type { Member } from '@/api/types'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import type { Item } from '@/features/tasks/api'
import { DueChip } from '@/features/tasks/dueTasks'
import type { Answer, Meeting } from './api'
import { addDays, dateValue, lanes, minutesInto, sameDate, timeValue } from './week'

/** One hour's height: a 45 minute meeting has room for its title and its time on two lines. */
export const HOUR_PX = 56
/** The least a meeting is drawn: room for its title and a comfortable target. */
const MIN_PX = 34
const MIN_MINUTES = Math.ceil((MIN_PX / HOUR_PX) * 60)
/**
 * Where the week scrolls to show an hour first: a little above its line, so the hour's label reads
 * whole and a meeting starting on it keeps its focus ring in sight.
 */
const hourTop = (hour: number) => Math.max(0, hour * HOUR_PX - 12)

/** The hour gutter on the left. */
const GUTTER = 'w-14'

const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'short' })

export type MeetingState = 'past' | 'live' | 'next' | 'later'

/**
 * Where a meeting stands now. "next" is the one meeting still to start today that starts first:
 * the week's single mint mark besides a live one.
 */
export function meetingStates(meetings: Meeting[], now: Date): Map<string, MeetingState> {
  const out = new Map<string, MeetingState>()
  let next: Meeting | undefined
  for (const meeting of meetings) {
    const start = new Date(meeting.startsAt)
    const end = new Date(meeting.endsAt)
    // Ended early ("Is the meeting over?" Yes): past from then.
    if (end <= now || meeting.endedAt) out.set(meeting.id, 'past')
    else if (start <= now) out.set(meeting.id, 'live')
    else {
      out.set(meeting.id, 'later')
      if (sameDate(start, now) && (!next || meeting.startsAt < next.startsAt)) next = meeting
    }
  }
  if (next) out.set(next.id, 'next')
  return out
}

/** "In 4 min" under an hour away; nothing further out. */
export function startsIn(meeting: Meeting, now: Date): string | null {
  const minutes = Math.ceil((new Date(meeting.startsAt).getTime() - now.getTime()) / 60_000)
  return minutes > 0 && minutes < 60 ? `In ${minutes} min` : null
}

type Props = {
  weekStart: Date
  /** Me: my own answers mark the cards (dashed to answer, struck when declined). */
  meId: string
  meetings: Meeting[]
  members: Map<string, Member>
  now: Date
  selectedId: string | null
  onSelect: (meeting: Meeting) => void
  /** An empty spot was pressed: a new meeting from that half hour. */
  onPickSlot: (start: Date) => void
  /** The channel's tasks due this week, on their days above the hours. */
  due?: Item[]
}

/**
 * The week: Monday to Sunday side by side, the day's hours down, meetings where they fall. One calm
 * tone; mint marks only what is live or next. Opens scrolled to just before the working day, or
 * to the hour before now in this week.
 */
export function WeekGrid({
  weekStart,
  meId,
  meetings,
  members,
  now,
  selectedId,
  onSelect,
  onPickSlot,
  due = [],
}: Props) {
  const days = useMemo(() => Array.from({ length: 7 }, (_, index) => addDays(weekStart, index)), [weekStart])
  const states = useMemo(() => meetingStates(meetings, now), [meetings, now])
  const scroller = useRef<HTMLDivElement>(null)
  const thisWeek = days.some((day) => sameDate(day, now))

  // A week opens on its first meeting of interest, never cutting it at the top: this week, the
  // hour before now or today's first meeting if earlier; another week, 08:00 or its first meeting.
  const earliest = (list: Meeting[]) =>
    list.reduce((hour, meeting) => Math.min(hour, new Date(meeting.startsAt).getHours()), 24)
  const firstHour = thisWeek
    ? Math.min(
        Math.max(0, now.getHours() - 1),
        earliest(meetings.filter((meeting) => sameDate(new Date(meeting.startsAt), now))),
      )
    : Math.min(8, earliest(meetings.filter((meeting) => new Date(meeting.startsAt) >= weekStart)))
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new week moves the scroll, not the clock.
  useLayoutEffect(() => {
    scroller.current?.scrollTo({ top: hourTop(Math.min(firstHour, 15)) })
  }, [weekStart.getTime()])

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-week>
      {/* Days across: the weekday, then the date; today in mint. */}
      <div className="flex shrink-0 border-b border-(--ts-line) pb-2">
        <div className={`${GUTTER} shrink-0`} />
        {days.map((day) => {
          const today = sameDate(day, now)
          return (
            <div key={day.toISOString()} className="flex min-w-0 flex-1 items-baseline gap-1.5 px-2">
              <span className={`text-[13px] ${today ? 'text-(--ts-accent)' : 'text-(--ts-text-3)'}`}>
                {weekday.format(day)}
              </span>
              <span
                className={`text-[18px] leading-6 font-semibold tabular-nums ${today ? 'text-(--ts-text)' : 'text-(--ts-text-2)'}`}
              >
                {day.getDate()}
              </span>
            </div>
          )
        })}
      </div>
      {due.length > 0 && (
        <div className="flex shrink-0 border-b border-(--ts-line) py-1.5" data-week-due>
          <div className={`${GUTTER} shrink-0 pt-1.5 pr-2 text-right text-[12px] text-(--ts-text-3)`}>
            Due
          </div>
          {days.map((day) => {
            const value = dateValue(day)
            const list = due.filter((item) => item.dueOn === value)
            return (
              <div key={value} className="flex min-w-0 flex-1 flex-col gap-1 px-1">
                {list.slice(0, 2).map((item) => (
                  <DueChip key={item.id} item={item} />
                ))}
                {list.length > 2 && (
                  <span className="px-2 text-[12px] leading-5 text-(--ts-text-3) tabular-nums">
                    {list.length - 2} more
                  </span>
                )}
              </div>
            )
          })}
        </div>
      )}
      <div
        ref={scroller}
        data-week-scroller
        className="relative min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]"
      >
        <div className="relative flex" style={{ height: 24 * HOUR_PX }}>
          <HourGutter />
          {days.map((day) => (
            <DayColumn
              key={day.toISOString()}
              day={day}
              meId={meId}
              meetings={meetings}
              states={states}
              members={members}
              now={now}
              selectedId={selectedId}
              onSelect={onSelect}
              onPickSlot={onPickSlot}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

function HourGutter() {
  return (
    <div className={`${GUTTER} relative shrink-0`} aria-hidden>
      {Array.from({ length: 23 }, (_, index) => index + 1).map((hour) => (
        <span
          key={hour}
          className="ts-nums absolute right-2 -translate-y-1/2 text-[11px] text-(--ts-text-3) tabular-nums"
          style={{ top: hour * HOUR_PX }}
        >
          {String(hour).padStart(2, '0')}:00
        </span>
      ))}
    </div>
  )
}

type DayProps = Omit<Props, 'weekStart'> & { day: Date; states: Map<string, MeetingState> }

function DayColumn({
  day,
  meId,
  meetings,
  states,
  members,
  now,
  selectedId,
  onSelect,
  onPickSlot,
}: DayProps) {
  const dayEnd = addDays(day, 1)
  const today = sameDate(day, now)
  const mine = meetings.filter(
    (meeting) => new Date(meeting.startsAt) < dayEnd && new Date(meeting.endsAt) > day,
  )
  const spans = mine.map((meeting) => ({
    id: meeting.id,
    start: minutesInto(day, new Date(meeting.startsAt)),
    end: minutesInto(day, new Date(meeting.endsAt)),
  }))
  const placed = lanes(spans, MIN_MINUTES)

  const pick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return
    const y = event.clientY - event.currentTarget.getBoundingClientRect().top
    const halfHours = Math.min(47, Math.max(0, Math.floor(y / (HOUR_PX / 2))))
    onPickSlot(new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, halfHours * 30))
  }

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents lint/a11y/noStaticElementInteractions: a pointer shortcut; New meeting (N) does the same from the keyboard.
    <div
      className={`relative min-w-0 flex-1 border-l border-(--ts-line) ${today ? 'bg-white/[0.015]' : ''}`}
      style={{
        backgroundImage: `repeating-linear-gradient(to bottom, transparent 0 ${HOUR_PX - 1}px, var(--ts-line) ${HOUR_PX - 1}px ${HOUR_PX}px)`,
      }}
      onClick={pick}
      data-day={day.getDate()}
    >
      {mine.map((meeting, index) => {
        const span = spans[index]
        const lane = placed.get(meeting.id) ?? { lane: 0, of: 1 }
        if (!span) return null
        const top = (span.start / 60) * HOUR_PX
        const height = Math.max(((span.end - span.start) / 60) * HOUR_PX, MIN_PX)
        // Side by side, each later lane starts further in and runs to the right edge, over the one
        // before it: titles stay readable in narrow days.
        const left = lane.of > 1 ? (lane.lane / lane.of) * 50 : 0
        return (
          <MeetingCard
            key={meeting.id}
            meeting={meeting}
            mine={myAnswer(meeting, meId)}
            state={states.get(meeting.id) ?? 'later'}
            members={members}
            now={now}
            selected={meeting.id === selectedId}
            onSelect={onSelect}
            style={{
              top: top + 1,
              height: Math.min(height, 24 * HOUR_PX - top) - 2,
              left: `calc(${left}% + 3px)`,
              right: 3,
              zIndex: 1 + lane.lane,
            }}
          />
        )
      })}
      {today && <NowLine minutes={minutesInto(day, now)} />}
    </div>
  )
}

function NowLine({ minutes }: { minutes: number }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 z-10 h-px bg-(--ts-accent) shadow-[0_0_8px_var(--ts-accent)]"
      style={{ top: (minutes / 60) * HOUR_PX }}
    >
      <span className="absolute -top-[3px] -left-[4px] size-[7px] rounded-full bg-(--ts-accent)" />
    </div>
  )
}

/** My answer to a meeting I am invited to: 'none' while unanswered; null when not invited. */
export function myAnswer(meeting: Meeting, meId: string): Answer | 'none' | null {
  if (!meeting.invited.includes(meId)) return null
  return meeting.answers[meId] ?? 'none'
}

function MeetingCard({
  meeting,
  mine,
  state,
  members,
  now,
  selected,
  onSelect,
  style,
}: {
  meeting: Meeting
  mine: Answer | 'none' | null
  state: MeetingState
  members: Map<string, Member>
  now: Date
  selected: boolean
  onSelect: (meeting: Meeting) => void
  style: CSSProperties
}) {
  const ref = useRef<HTMLButtonElement>(null)
  const height = typeof style.height === 'number' ? style.height : 0
  const oneLine = height < 40
  const people = [meeting.ownerId, ...meeting.invited]
  const soon = state === 'next' ? startsIn(meeting, now) : null
  const lit = state === 'live' || state === 'next'
  const declined = mine === 'declined'
  // Waiting on my answer, while it can still be given.
  const toAnswer = mine === 'none' && state !== 'past'
  const faded = state === 'past' || declined

  // A picked meeting not wholly in sight is brought in, the week snapped to the hour before it.
  useEffect(() => {
    const card = ref.current
    const scroller = card?.closest<HTMLElement>('[data-week-scroller]')
    if (!selected || !card || !scroller) return
    const top = card.offsetTop
    const bottom = top + card.offsetHeight
    if (top >= scroller.scrollTop && bottom <= scroller.scrollTop + scroller.clientHeight) return
    scroller.scrollTo({ top: hourTop(Math.floor(top / HOUR_PX) - 1) })
  }, [selected])

  const onKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onSelect(meeting)
    }
  }

  return (
    <button
      ref={ref}
      type="button"
      data-meeting={meeting.id}
      data-state={state}
      aria-pressed={selected}
      aria-label={`${meeting.title}, ${timeValue(new Date(meeting.startsAt))} to ${timeValue(new Date(meeting.endsAt))}${state === 'live' ? ', now' : soon ? `, ${soon.toLowerCase()}` : ''}${meeting.repeat ? ', repeats' : ''}${toAnswer ? ', waiting for your answer' : declined ? ', you declined' : ''}`}
      onClick={() => onSelect(meeting)}
      onKeyDown={onKey}
      className={`@container absolute flex cursor-pointer flex-col overflow-hidden rounded-lg border px-2 text-left outline-none transition-[background-color,border-color] duration-150 focus-visible:ring-2 focus-visible:ring-(--ts-accent) ${
        oneLine ? 'flex-row items-center gap-2 py-0' : 'py-[3px]'
      } ${
        // Opaque, so a meeting laid over another one hides it.
        lit
          ? `border-(--ts-accent)/70 shadow-[0_0_14px_rgb(79_227_193/0.18)] ${selected ? 'bg-[color-mix(in_srgb,var(--ts-accent)_16%,var(--ts-raised))]' : 'bg-[color-mix(in_srgb,var(--ts-accent)_9%,var(--ts-raised))]'}`
          : `${toAnswer ? 'border-dashed border-[#f5c26b]/55' : selected ? 'border-(--ts-line-lit)' : 'border-(--ts-line)'} ${selected ? 'bg-[#26262b]' : 'bg-(--ts-raised) hover:bg-[#222226]'}`
      }`}
      style={style}
    >
      <span
        className={`truncate text-[13px] leading-4 font-medium ${faded ? 'text-(--ts-text-3)' : 'text-(--ts-text)'} ${declined ? 'line-through decoration-(--ts-text-3)' : ''}`}
      >
        {meeting.title}
      </span>
      {/* The time only where it fits whole; the label beside it only where both do. */}
      <span
        className={`min-w-0 items-center gap-2 ${oneLine ? 'hidden @[7.5rem]:flex' : 'hidden @[3rem]:flex'}`}
      >
        <span className="ts-nums shrink-0 text-[11px] leading-4 text-(--ts-text-3) tabular-nums">
          {timeValue(new Date(meeting.startsAt))}
        </span>
        {meeting.repeat && (
          <span aria-hidden className="flex shrink-0 text-(--ts-text-3)" data-repeat-mark>
            <Icon icon={RepeatIcon} size={11} />
          </span>
        )}
        {state === 'live' && !oneLine && <Lit label="Now" />}
        {soon && !oneLine && <Lit label={soon} />}
        {toAnswer && !lit && !oneLine && (
          <span className="ml-auto hidden text-[11px] leading-4 text-[#f5c26b] @[7rem]:inline">Reply</span>
        )}
      </span>
      {height >= 64 && (
        <span className={`mt-auto flex items-center pb-0.5 ${faded ? 'opacity-50' : ''}`}>
          {people.slice(0, 3).map((userId, index) => (
            <span key={userId} className={index ? '-ml-1' : ''}>
              <Face userId={userId} name={members.get(userId)?.nickname} size={18} />
            </span>
          ))}
          {people.length > 3 && (
            <span className="ml-1 text-[11px] text-(--ts-text-3) tabular-nums">+{people.length - 3}</span>
          )}
        </span>
      )}
    </button>
  )
}

function Lit({ label }: { label: string }) {
  return (
    <span className="hidden min-w-0 items-center gap-1 text-[11px] leading-4 text-(--ts-accent) @[8rem]:flex">
      <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-(--ts-accent)" />
      <span className="truncate">{label}</span>
    </span>
  )
}
