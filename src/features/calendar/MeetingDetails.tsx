import {
  ArrowLeft01Icon,
  Cancel01Icon,
  Delete02Icon,
  EyeIcon,
  PencilEdit02Icon,
  RepeatIcon,
} from '@hugeicons/core-free-icons'
import { useId, useState } from 'react'
import type { Member, MyChannel, Room } from '@/api/types'
import { listButton } from '@/components/Dialog'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { type MenuAction, MoreMenu } from '@/components/Menu'
import { Panel } from '@/components/Panel'
import { ChatContents } from '@/features/chat/ChatPanel'
import { MeetingTasks } from '@/features/tasks/chatTasks'
import { type Answer, type Meeting, useDeclineReasons } from './api'
import { duration } from './MeetingDialog'
import { everyLabel } from './repeat'

const shortDay = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' })

import { type MeetingState, myAnswer, startsIn } from './WeekGrid'
import { sameDate, timeValue } from './week'

const longDay = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

/** The status line above the title: live, soon, when, or over. */
function statusOf(meeting: Meeting, state: MeetingState, now: Date) {
  if (state === 'live') {
    const minutes = Math.max(1, Math.floor((now.getTime() - new Date(meeting.startsAt).getTime()) / 60_000))
    return { lit: true, text: `Live · ${minutes} min` }
  }
  if (state === 'past') return { lit: false, text: 'Ended' }
  const soon = startsIn(meeting, now)
  if (soon) return { lit: true, text: `Starts ${soon.toLowerCase()}` }
  const start = new Date(meeting.startsAt)
  if (sameDate(start, now)) return { lit: false, text: `Today at ${timeValue(start)}` }
  return { lit: false, text: 'Coming up' }
}

/** "Thursday 17 December, 15:00 to 15:30", with the end's day when it runs past midnight. */
export function whenLine(meeting: Meeting) {
  const start = new Date(meeting.startsAt)
  const end = new Date(meeting.endsAt)
  const endText = sameDate(start, end) ? timeValue(end) : `${longDay.format(end)}, ${timeValue(end)}`
  return `${longDay.format(start)}, ${timeValue(start)} to ${endText}`
}

/** "2 going, 1 maybe, 3 not answered": what the invited said so far. */
export function answerSummary(meeting: Meeting) {
  const count = (answer: Answer) => meeting.invited.filter((id) => meeting.answers[id] === answer).length
  const open = meeting.invited.filter((id) => !meeting.answers[id]).length
  const parts = [
    count('going') && `${count('going')} going`,
    count('maybe') && `${count('maybe')} maybe`,
    count('declined') && `${count('declined')} declined`,
    open && `${open} not answered`,
  ].filter(Boolean)
  return parts.length ? parts.join(', ') : 'Only the owner'
}

type Props = {
  meeting: Meeting
  /** Where it stands: the chat's column on a desktop, the whole screen on a phone. */
  className?: string
  meId: string
  onAnswer: (answer: Answer, reason?: string) => void
  state: MeetingState
  now: Date
  members: Map<string, Member>
  canChange: boolean
  onEdit: () => void
  /** A new meeting with the same title, people and length, at the next free quarter hour. */
  onMeetAgain: () => void
  channel: MyChannel
  onCancel: () => void
  onClose: () => void
}

/** The picked meeting, in the chat's column: what, when, who, and Edit or Cancel for its owner and admins. */
export function MeetingDetails({
  meeting,
  className = 'col-[4]',
  meId,
  onAnswer,
  state,
  now,
  members,
  canChange,
  onEdit,
  onMeetAgain,
  channel,
  onCancel,
  onClose,
}: Props) {
  const [reading, setReading] = useState(false)
  const mine = myAnswer(meeting, meId)
  const isOwner = meeting.ownerId === meId
  const anyDeclined = meeting.invited.some((id) => meeting.answers[id] === 'declined')
  const reasons = new Map(
    (useDeclineReasons(meeting.id, isOwner && anyDeclined).data ?? []).map((each) => [
      each.userId,
      each.reason,
    ]),
  )
  const status = statusOf(meeting, state, now)
  const owner = members.get(meeting.ownerId)
  const minutes = Math.round(
    (new Date(meeting.endsAt).getTime() - new Date(meeting.startsAt).getTime()) / 60_000,
  )
  // An ended meeting is history: it is no longer edited or cancelled (that would take its chat).
  const changeable = canChange && !meeting.endedAt
  const actions: MenuAction[] = changeable
    ? [{ label: 'Cancel meeting', icon: Delete02Icon, onSelect: onCancel }]
    : []
  return (
    <Panel as="aside" name="meeting" label={meeting.title} className={className}>
      <header className="flex h-10 shrink-0 items-center justify-between gap-2">
        <span
          className={`flex min-w-0 items-center gap-2 text-[13px] ${status.lit ? 'text-(--ts-accent)' : 'text-(--ts-text-3)'}`}
        >
          {status.lit && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-(--ts-accent)" />}
          <span className="truncate">{status.text}</span>
        </span>
        <span className="-mr-3 flex items-center">
          {changeable && (
            <button
              type="button"
              aria-label="Edit meeting"
              title="Edit meeting"
              onClick={onEdit}
              className="ts-row grid size-10 cursor-pointer place-items-center rounded-lg text-(--ts-text-2) outline-none hover:bg-(--ts-raised) hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset"
            >
              <Icon icon={PencilEdit02Icon} />
            </button>
          )}
          {actions.length > 0 && <MoreMenu label="Meeting options" actions={actions} />}
          <button
            type="button"
            aria-label="Close meeting"
            title="Close"
            onClick={onClose}
            className="ts-row grid size-10 cursor-pointer place-items-center rounded-lg text-(--ts-text-2) outline-none hover:bg-(--ts-raised) hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset"
          >
            <Icon icon={Cancel01Icon} />
          </button>
        </span>
      </header>
      {reading && meeting.room ? (
        <MeetingChat meeting={meeting} channel={channel} onBack={() => setReading(false)} />
      ) : (
        <div className="-mx-3 mt-2 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-3 [scrollbar-width:thin]">
          <div className="flex flex-col gap-1">
            <h2 className="text-[22px] leading-7 font-semibold tracking-[-0.01em] text-pretty break-words text-(--ts-text)">
              {meeting.title}
            </h2>
            <p className="text-[13px] leading-5 text-(--ts-text-2)">{whenLine(meeting)}</p>
            <p className="text-[13px] leading-5 text-(--ts-text-3)">{duration(minutes)}</p>
            {meeting.repeat && (
              <p
                className="flex items-center gap-1.5 text-[13px] leading-5 text-(--ts-text-2)"
                data-repeat-line
              >
                <Icon icon={RepeatIcon} size={13} />
                {everyLabel(meeting.repeat.every, new Date(meeting.startsAt))}
                {meeting.repeat.until && `, until ${shortDay.format(new Date(meeting.repeat.until))}`}
              </p>
            )}
          </div>
          {meeting.endedAt && (
            <AfterMeeting meeting={meeting} onRead={() => setReading(true)} onMeetAgain={onMeetAgain} />
          )}
          {mine && state !== 'past' && !meeting.endedAt && (
            <AnswerBox
              key={meeting.id}
              mine={mine}
              ownerName={owner?.nickname ?? 'the owner'}
              onAnswer={onAnswer}
            />
          )}
          <MeetingTasks meetingId={meeting.id} channelId={meeting.channelId} on={!!channel.tasksEnabled} />
          <section className="flex flex-col gap-2" aria-label="People">
            <span className="flex items-baseline justify-between text-[13px]">
              <span className="text-(--ts-text-2)">People</span>
              <span className="text-(--ts-text-3) tabular-nums">
                {meeting.endedAt ? null : answerSummary(meeting)}
              </span>
            </span>
            <ul className="flex flex-col">
              <PersonRow userId={meeting.ownerId} name={owner?.nickname ?? 'Someone who left'} note="Owner" />
              {meeting.invited.map((userId) => (
                <PersonRow
                  key={userId}
                  userId={userId}
                  name={members.get(userId)?.nickname ?? 'Someone'}
                  answer={
                    meeting.endedAt
                      ? meeting.came.includes(userId)
                        ? 'came'
                        : 'away'
                      : (meeting.answers[userId] ?? 'none')
                  }
                  reason={reasons.get(userId)}
                />
              ))}
            </ul>
          </section>
        </div>
      )}
    </Panel>
  )
}

/** How it really went: how long it ran, who came, and its chat, kept. */
function AfterMeeting({
  meeting,
  onRead,
  onMeetAgain,
}: {
  meeting: Meeting
  onRead: () => void
  onMeetAgain: () => void
}) {
  const people = 1 + meeting.invited.length
  const came = meeting.came.filter((id) => id === meeting.ownerId || meeting.invited.includes(id)).length
  const ran =
    meeting.startedAt && meeting.endedAt
      ? Math.max(
          1,
          Math.round((new Date(meeting.endedAt).getTime() - new Date(meeting.startedAt).getTime()) / 60_000),
        )
      : null
  return (
    <section aria-label="After the meeting" data-meeting-after className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <span className="text-[13px] text-(--ts-text-2)">After the meeting</span>
        <p className="text-[15px] leading-5 text-(--ts-text)">
          {ran === null ? 'Nobody joined the call' : `Ran ${duration(ran)} · ${came} of ${people} came`}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {meeting.room && (
          <button type="button" className={listButton} onClick={onRead}>
            Read the chat
          </button>
        )}
        <button type="button" className={listButton} onClick={onMeetAgain}>
          Meet again
        </button>
      </div>
    </section>
  )
}

/** The ended meeting's chat, kept to read, in place of its details. */
function MeetingChat({
  meeting,
  channel,
  onBack,
}: {
  meeting: Meeting
  channel: MyChannel
  onBack: () => void
}) {
  if (!meeting.room) return null
  const room: Room = {
    id: meeting.room.id,
    channelId: meeting.channelId,
    name: meeting.title,
    position: 0,
    // As it was: a room with a call, whose chat stays after the call ends.
    chatEnabled: true,
    voiceEnabled: true,
    createdAt: meeting.startsAt,
    voice: [],
    meeting: null,
  }
  return (
    <div className="mt-2 flex min-h-0 flex-1 flex-col" data-meeting-chat>
      <button
        type="button"
        onClick={onBack}
        className="-ml-2 flex h-10 shrink-0 cursor-pointer items-center gap-1 self-start rounded-lg px-2 text-[13px] text-(--ts-text-2) outline-none hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent)"
      >
        <Icon icon={ArrowLeft01Icon} size={14} />
        Details
      </button>
      <ChatContents channel={channel} room={room} closed />
    </div>
  )
}

type Note = Answer | 'none' | 'came' | 'away'

const ANSWER_NOTE: Record<Note, { text: string; className: string }> = {
  came: { text: 'Came', className: 'text-(--ts-text-2)' },
  away: { text: 'Didn’t come', className: 'text-(--ts-text-3)' },
  going: { text: 'Going', className: 'text-(--ts-text-2)' },
  maybe: { text: 'Maybe', className: 'text-(--ts-text-2)' },
  declined: { text: 'Declined', className: 'text-[#f5c26b]' },
  none: { text: 'Not answered', className: 'text-(--ts-text-3)' },
}

function PersonRow({
  userId,
  name,
  note,
  answer,
  reason,
}: {
  userId: string
  name: string
  note?: string
  answer?: Note
  /** Why they declined: shown to the meeting's owner only. */
  reason?: string | undefined
}) {
  const said = answer ? ANSWER_NOTE[answer] : null
  return (
    <li className="flex flex-col">
      <span className="flex h-10 items-center gap-3">
        <span className={answer === 'declined' || answer === 'none' || answer === 'away' ? 'opacity-60' : ''}>
          <Face userId={userId} name={name} size={24} />
        </span>
        <span className="min-w-0 flex-1 truncate text-[15px] text-(--ts-text)">{name}</span>
        {note && <span className="text-[13px] text-(--ts-text-3)">{note}</span>}
        {said && <span className={`text-[13px] ${said.className}`}>{said.text}</span>}
      </span>
      {reason && (
        <span className="mb-2 ml-9 rounded-lg bg-white/[0.04] px-3 py-2 text-[13px] leading-5 text-pretty break-words text-(--ts-text-2)">
          {reason}
        </span>
      )}
    </li>
  )
}

const ANSWERS: { value: Answer; label: string }[] = [
  { value: 'going', label: 'Going' },
  { value: 'maybe', label: 'Maybe' },
  { value: 'declined', label: 'Decline' },
]

/**
 * Going, Maybe or Decline, for someone invited. Decline asks for an optional reason first, which
 * only the meeting's owner reads; Back returns to the three answers.
 */
function AnswerBox({
  mine,
  ownerName,
  onAnswer,
}: {
  mine: Answer | 'none'
  ownerName: string
  onAnswer: (answer: Answer, reason?: string) => void
}) {
  const [declining, setDeclining] = useState(false)
  const [reason, setReason] = useState('')
  const ids = { label: useId(), note: useId() }
  return (
    <section aria-labelledby={ids.label} className="flex flex-col gap-2">
      <span id={ids.label} className="text-[13px] text-(--ts-text-2)">
        {mine === 'none' ? 'You’re invited' : 'Your answer'}
      </span>
      <div className="flex gap-2">
        {ANSWERS.map((option) => {
          const picked = declining ? option.value === 'declined' : mine === option.value
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={picked}
              onClick={() => {
                if (option.value === 'declined') {
                  setDeclining(true)
                  return
                }
                setDeclining(false)
                onAnswer(option.value)
              }}
              className={`h-10 min-w-0 flex-1 cursor-pointer rounded-full border text-[13px] font-medium outline-none transition-[background-color,border-color,scale] duration-150 focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:scale-[0.97] ${
                picked && option.value === 'going'
                  ? 'border-(--ts-accent)/30 bg-linear-to-b from-(--ts-accent)/[0.24] to-(--ts-accent)/[0.15] text-[#b6f5e4]'
                  : picked
                    ? 'border-(--ts-line-lit) bg-white/[0.1] text-(--ts-text)'
                    : 'border-(--ts-line) text-(--ts-text-2) hover:bg-white/[0.05] hover:text-(--ts-text)'
              }`}
            >
              {option.label}
            </button>
          )
        })}
      </div>
      {declining && (
        <form
          className="mt-1 flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            onAnswer('declined', reason.trim() || undefined)
            setDeclining(false)
          }}
        >
          <textarea
            // biome-ignore lint/a11y/noAutofocus: the reason is what Decline opened; the box takes the keys.
            autoFocus
            aria-label="Reason (optional)"
            aria-describedby={ids.note}
            placeholder="Why not? (optional)"
            value={reason}
            maxLength={500}
            rows={3}
            onChange={(event) => setReason(event.target.value)}
            className="ts-input w-full resize-none rounded-2xl border border-(--ts-line) bg-(--ts-raised) px-4 py-2.5 text-[15px] leading-5 text-(--ts-text) shadow-[inset_0_1px_2px_rgb(0_0_0/0.3)] placeholder:text-(--ts-text-3)"
          />
          <span id={ids.note} className="flex items-center gap-2 text-[13px] leading-5 text-(--ts-text-3)">
            <Icon icon={EyeIcon} size={14} />
            Only {ownerName}, the meeting owner, can read this.
          </span>
          <span className="mt-1 flex gap-2">
            <button
              type="button"
              onClick={() => setDeclining(false)}
              className="h-10 shrink-0 cursor-pointer rounded-full bg-white/10 px-4 text-[13px] font-medium text-(--ts-text) outline-none hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-(--ts-accent)"
            >
              Back
            </button>
            <button
              type="submit"
              className="h-10 flex-1 cursor-pointer rounded-full bg-(--ts-text) px-4 text-[13px] font-medium text-(--ts-bg) outline-none hover:brightness-90 focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-offset-2 focus-visible:ring-offset-(--ts-bg)"
            >
              Send decline
            </button>
          </span>
        </form>
      )}
    </section>
  )
}
