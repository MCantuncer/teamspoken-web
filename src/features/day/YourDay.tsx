import { VolumeHighIcon } from '@hugeicons/core-free-icons'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { useChannels, useMe, useMemberMap } from '@/api/queries'
import type { MyChannel } from '@/api/types'
import { ChannelTile } from '@/components/ChannelTile'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { Panel } from '@/components/Panel'
import { type Meeting, useMyMeetings } from '@/features/calendar/api'
import { OPENS_BEFORE_MS } from '@/features/calendar/gate'
import { mintButton } from '@/features/calendar/meetingRoom'
import { myAnswer } from '@/features/calendar/WeekGrid'
import { addDays, dateValue, sameDate, startOfDay, timeValue } from '@/features/calendar/week'
import { PhoneBar } from '@/features/room/routes'
import { JOIN_ON_ARRIVAL } from '@/features/stage/useJoinOnArrival'
import { useDueItems } from '@/features/tasks/api'
import { DueToday } from '@/features/tasks/dueTasks'
import { useIsPhone } from '@/lib/media'
import { type DayState, planDay, stateOf, stripHours, summaryOf } from './day'

const longDay = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
const shortDay = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })

/** Ticks every 15 seconds: the clock, the strip's now line, "in 4 min". */
function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15_000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

const calendarPath = (meeting: Meeting) =>
  `/c/${encodeURIComponent(meeting.channelId)}/calendar?meeting=${encodeURIComponent(meeting.id)}&at=${encodeURIComponent(meeting.startsAt)}`

/**
 * Your day: today across every channel with Calendar on. The clock and the date, a line saying
 * what is left, the day as a strip of hours, the meeting to look at now (live or next) with Join,
 * the rest of today, and the coming days. Each meeting opens in its channel's Calendar.
 */
export function YourDay() {
  const isPhone = useIsPhone()
  const now = useNow()
  const meId = useMe().data?.id ?? ''
  const from = startOfDay(now)
  const { data: meetings = [], isPending, isError } = useMyMeetings(from, !!meId)
  const channels = new Map((useChannels().data ?? []).map((channel) => [channel.id, channel]))
  const plan = planDay(meetings, meId, now)
  const today = dateValue(now)
  const dueToday = useDueItems('me', today, today, !!meId).data ?? []

  return (
    <>
      {isPhone && <PhoneBar />}
      <Panel
        as="section"
        name="your-day"
        label="Your day"
        className={isPhone ? 'mx-3 mb-3 flex-1 overflow-y-auto' : 'col-[2/-1] overflow-y-auto'}
      >
        <div
          className={`mx-auto grid w-full max-w-[1120px] gap-x-12 gap-y-8 px-2 pt-1 pb-4 ${
            isPhone ? '' : 'grid-cols-[minmax(0,1fr)_minmax(0,360px)]'
          }`}
        >
          <div className="flex min-w-0 flex-col gap-8">
            <header className="flex flex-col gap-2">
              <p className="ts-nums text-[13px] leading-5 text-(--ts-text-3)">
                <time dateTime={now.toISOString()}>{timeValue(now)}</time> · Your day
              </p>
              <h1 className="text-[32px] leading-10 font-semibold tracking-[-0.02em] text-balance text-(--ts-text) sm:text-[40px] sm:leading-[48px]">
                {longDay.format(now)}
              </h1>
              <p className="text-[15px] leading-6 text-(--ts-text-2)">
                {isPending ? ' ' : summaryOf(plan.todays, meId, now)}
              </p>
            </header>
            {!isPending && plan.todays.length > 0 && (
              <DayStrip meetings={plan.todays} meId={meId} now={now} />
            )}
            {isError && (
              <p className="text-[13px] text-(--ts-text-2)">
                Your meetings did not load. Try again in a moment.
              </p>
            )}
            {plan.focus && (
              <FocusCard
                meeting={plan.focus}
                channel={channels.get(plan.focus.channelId)}
                meId={meId}
                now={now}
              />
            )}
            {!isPending && !isError && !meetings.length && (
              <div className="flex flex-col gap-1">
                <p className="text-[15px] leading-5 text-(--ts-text)">A clear week</p>
                <p className="text-[13px] leading-5 text-pretty text-(--ts-text-2)">
                  Meetings you make or are invited to, in any channel with Calendar on, show up here.
                </p>
              </div>
            )}
            {plan.laterToday.length > 0 && (
              <MeetingList
                title="Later today"
                meetings={plan.laterToday}
                channels={channels}
                meId={meId}
                now={now}
              />
            )}
            <DueToday items={dueToday} />
            {plan.earlierToday.length > 0 && (
              <MeetingList
                title="Earlier today"
                meetings={plan.earlierToday}
                channels={channels}
                meId={meId}
                now={now}
              />
            )}
          </div>
          {plan.days.length > 0 && (
            <aside
              aria-label="Coming up"
              className={`flex min-w-0 flex-col gap-8 ${isPhone ? '' : 'border-l border-(--ts-line) pt-[6px] pl-12'}`}
            >
              <h2 className="text-[15px] leading-5 font-medium text-(--ts-text)">Coming up</h2>
              {plan.days.map(({ day, meetings: list }) => (
                <MeetingList
                  key={day.toISOString()}
                  title={sameDate(day, addDays(from, 1)) ? 'Tomorrow' : shortDay.format(day)}
                  meetings={list}
                  channels={channels}
                  meId={meId}
                  now={now}
                  compact
                />
              ))}
            </aside>
          )}
        </div>
      </Panel>
    </>
  )
}

/** Today as a line of hours: a bar per meeting (lit when live or next), and a mark at now. */
function DayStrip({ meetings, meId, now }: { meetings: Meeting[]; meId: string; now: Date }) {
  const { from, to } = stripHours(meetings, now)
  const day = startOfDay(now).getTime()
  const span = (to - from) * 3_600_000
  const at = (ms: number) => Math.min(100, Math.max(0, ((ms - day - from * 3_600_000) / span) * 100))
  // About six labels on a desktop, four on a phone, on whole hours.
  const step = Math.max(2, Math.ceil((to - from) / (useIsPhone() ? 4 : 6)))
  const hours: number[] = []
  for (let hour = from; hour <= to; hour += step) hours.push(hour)
  const next = meetings.find((m) => stateOf(m, now) === 'later' && m.answers[meId] !== 'declined')
  return (
    <div aria-hidden className="flex flex-col gap-2" data-day-strip>
      <div className="relative h-5">
        <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/[0.06]" />
        {meetings.map((meeting) => {
          const state = stateOf(meeting, now)
          const lit = state === 'live' || meeting === next
          const left = at(Date.parse(meeting.startsAt))
          const width = Math.max(1.2, at(Date.parse(meeting.endsAt)) - left)
          return (
            <span
              key={meeting.id}
              className={`absolute top-1/2 h-2.5 -translate-y-1/2 rounded-full ${
                lit
                  ? 'bg-(--ts-accent) shadow-[0_0_14px_color-mix(in_srgb,var(--ts-accent)_55%,transparent)]'
                  : state === 'past'
                    ? 'bg-white/[0.12]'
                    : 'bg-white/[0.22]'
              } ${meeting.answers[meId] === 'declined' ? 'opacity-40' : ''}`}
              style={{ left: `${left}%`, width: `${width}%` }}
            />
          )
        })}
        <span
          className="absolute top-0 bottom-0 w-0.5 -translate-x-1/2 rounded-full bg-(--ts-text)"
          style={{ left: `${at(now.getTime())}%` }}
        />
      </div>
      <div className="relative h-4">
        {hours.map((hour, index) => (
          <span
            key={hour}
            className={`ts-nums absolute text-[12px] leading-4 text-(--ts-text-3) ${
              index === 0 ? '' : hour === to ? '-translate-x-full' : '-translate-x-1/2'
            }`}
            style={{ left: `${((hour - from) / (to - from)) * 100}%` }}
          >
            {String(hour % 24).padStart(2, '0')}:00
          </span>
        ))}
      </div>
    </div>
  )
}

function Faces({ meeting, max = 4 }: { meeting: Meeting; max?: number }) {
  const members = useMemberMap(meeting.channelId)
  const people = [meeting.ownerId, ...meeting.invited].filter((id) => meeting.answers[id] !== 'declined')
  return (
    <span className="flex shrink-0 items-center">
      {people.slice(0, max).map((userId, index) => (
        <span key={userId} className={`rounded-[7px] ring-2 ring-(--ts-bg) ${index ? '-ml-1.5' : ''}`}>
          <Face userId={userId} name={members.get(userId)?.nickname} size={24} />
        </span>
      ))}
      {people.length > max && (
        <span className="ml-1.5 text-[12px] text-(--ts-text-3) tabular-nums">+{people.length - max}</span>
      )}
    </span>
  )
}

function statusLine(meeting: Meeting, state: DayState, now: Date) {
  const start = new Date(meeting.startsAt)
  if (state === 'live') {
    const minutes = Math.max(1, Math.floor((now.getTime() - start.getTime()) / 60_000))
    return `Live · ${minutes} min`
  }
  const minutes = Math.ceil((start.getTime() - now.getTime()) / 60_000)
  if (minutes < 60) return `Next, in ${minutes} min`
  if (sameDate(start, now)) return `Next, at ${timeValue(start)}`
  return `Next, ${shortDay.format(start)}`
}

/**
 * The meeting to look at now: live, or the next one. Join once its call is open (5 minutes before
 * its start); before that, when it opens. An invite I have not answered says so.
 */
function FocusCard({
  meeting,
  channel,
  meId,
  now,
}: {
  meeting: Meeting
  channel: MyChannel | undefined
  meId: string
  now: Date
}) {
  const navigate = useNavigate()
  const state = stateOf(meeting, now)
  const start = new Date(meeting.startsAt)
  const opensAt = new Date(start.getTime() - OPENS_BEFORE_MS)
  const room = meeting.room && !meeting.room.closed ? meeting.room : null
  const canJoin = !!room && opensAt <= now
  const lit = state === 'live' || start.getTime() - now.getTime() < 60 * 60_000
  const unanswered = myAnswer(meeting, meId) === 'none'
  return (
    <section
      aria-label={`${state === 'live' ? 'Live' : 'Next'}: ${meeting.title}`}
      data-day-focus={state}
      className={`relative flex flex-wrap items-center gap-x-6 gap-y-4 rounded-[20px] border p-6 ${
        lit
          ? 'border-(--ts-accent)/25 bg-linear-to-br from-(--ts-accent)/[0.09] to-white/[0.015]'
          : 'border-(--ts-line) bg-white/[0.02]'
      }`}
    >
      <button
        type="button"
        onClick={() => navigate(calendarPath(meeting))}
        className="-m-2 flex min-w-0 flex-1 basis-64 cursor-pointer flex-col items-start gap-1 rounded-xl p-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent)"
      >
        <span
          className={`flex items-center gap-2 text-[13px] leading-5 ${lit ? 'text-[#b6f5e4]' : 'text-(--ts-text-2)'}`}
        >
          {lit && <span aria-hidden className="size-1.5 rounded-full bg-(--ts-accent)" />}
          {statusLine(meeting, state, now)}
        </span>
        <span className="max-w-full truncate text-[22px] leading-7 font-semibold tracking-[-0.01em] text-(--ts-text)">
          {meeting.title}
        </span>
        <span className="ts-nums max-w-full truncate text-[13px] leading-5 text-(--ts-text-2)">
          {timeValue(start)} to {timeValue(new Date(meeting.endsAt))}
          {channel && <span className="font-sans"> · {channel.name}</span>}
        </span>
      </button>
      <span className="flex shrink-0 items-center gap-4">
        <Faces meeting={meeting} />
        {unanswered ? (
          <button
            type="button"
            onClick={() => navigate(calendarPath(meeting))}
            className="flex h-10 shrink-0 cursor-pointer items-center rounded-full border border-dashed border-[#f5c26b]/50 px-4 text-[13px] font-medium text-[#f5c26b] outline-none transition-colors hover:bg-[#f5c26b]/[0.08] focus-visible:ring-2 focus-visible:ring-(--ts-accent)"
          >
            Reply
          </button>
        ) : canJoin && room ? (
          <button
            type="button"
            className={mintButton}
            onClick={() => navigate(`/c/${meeting.channelId}/r/${room.id}`, { state: JOIN_ON_ARRIVAL })}
          >
            <Icon icon={VolumeHighIcon} size={16} />
            Join
          </button>
        ) : sameDate(start, now) ? (
          <span className="ts-nums shrink-0 text-[13px] leading-5 text-(--ts-text-3)">
            Opens at {timeValue(opensAt)}
          </span>
        ) : null}
      </span>
    </section>
  )
}

function MeetingList({
  title,
  meetings,
  channels,
  meId,
  now,
  compact = false,
}: {
  title: string
  meetings: Meeting[]
  channels: Map<string, MyChannel>
  meId: string
  now: Date
  compact?: boolean
}) {
  const navigate = useNavigate()
  return (
    <section aria-label={title} className="flex flex-col">
      <h3 className="pb-2 text-[13px] leading-5 text-(--ts-text-3)">{title}</h3>
      <ul className="flex flex-col border-t border-(--ts-line)">
        {meetings.map((meeting) => {
          const channel = channels.get(meeting.channelId)
          const state = stateOf(meeting, now)
          const answer = myAnswer(meeting, meId)
          return (
            <li key={meeting.id} className="border-b border-(--ts-line)">
              <button
                type="button"
                data-day-meeting={state}
                onClick={() => navigate(calendarPath(meeting))}
                className={`-mx-2 flex ${compact ? 'min-h-12' : 'min-h-14'} w-[calc(100%+16px)] cursor-pointer items-center gap-3 rounded-lg px-2 text-left outline-none transition-colors hover:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset`}
              >
                <span
                  className={`ts-nums w-12 shrink-0 text-[13px] leading-5 ${state === 'past' ? 'text-(--ts-text-3)' : 'text-(--ts-text-2)'}`}
                >
                  {timeValue(new Date(meeting.startsAt))}
                </span>
                {channel && !compact && (
                  <ChannelTile channel={channel} size={24} className={state === 'past' ? 'opacity-50' : ''} />
                )}
                <span className="flex min-w-0 flex-1 flex-col py-2 text-[15px] leading-5 sm:flex-row sm:items-baseline sm:gap-1.5 sm:py-0">
                  <span
                    className={`truncate ${
                      answer === 'declined'
                        ? 'text-(--ts-text-3) line-through'
                        : state === 'past'
                          ? 'text-(--ts-text-2)'
                          : 'text-(--ts-text)'
                    }`}
                  >
                    {meeting.title}
                  </span>
                  {channel && (
                    <span className="min-w-0 truncate text-[13px] text-(--ts-text-3)">{channel.name}</span>
                  )}
                </span>
                {answer === 'none' && state !== 'past' ? (
                  <span className="shrink-0 text-[13px] text-[#f5c26b]">Reply</span>
                ) : state === 'live' ? (
                  <span className="shrink-0 text-[13px] text-[#b6f5e4]">Live</span>
                ) : state === 'past' && meeting.came.length ? (
                  <span className="shrink-0 text-[13px] text-(--ts-text-3)">{meeting.came.length} came</span>
                ) : !compact ? (
                  <Faces meeting={meeting} max={3} />
                ) : null}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
