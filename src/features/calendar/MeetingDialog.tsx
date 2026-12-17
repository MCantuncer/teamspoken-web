import { ArrowDown01Icon } from '@hugeicons/core-free-icons'
import { type FormEvent, useId, useState } from 'react'
import type { Member } from '@/api/types'
import {
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogMain,
  DialogTitle,
  fieldClass,
} from '@/components/Dialog'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { GlassDialog } from '@/components/liquid-glass/glass-dialog'
import type { DialogController } from '@/lib/dialog'
import type { Meeting, MeetingInput, RepeatInput } from './api'
import { EVERY, type Every, everyLabel, myTimeZone } from './repeat'
import { atTime, dateValue, fromDateValue, nextSlot, timeValue } from './week'

/** What the form starts from: a meeting to change, or a start time for a new one. */
/** Editing a meeting, or a new one: from a time, or again (`again`: same title, people, length). */
export type MeetingDraft = { meeting: Meeting } | { start: Date; again?: Meeting }

type Props = {
  controller: DialogController
  draft: MeetingDraft
  channelName: string
  members: Member[]
  meId: string
  onSubmit: (input: MeetingInput) => void
}

/** New meeting, or Edit meeting: a title, a day, a start and an end, and who is invited. */
export function MeetingDialog({ controller, draft, channelName, members, meId, onSubmit }: Props) {
  // A fresh form each time it opens, from the draft as it is then.
  const [session, setSession] = useState(0)
  const editing = 'meeting' in draft
  return (
    <GlassDialog controller={controller} onOpenChange={(open) => open && setSession((n) => n + 1)}>
      <DialogContent className="w-[min(30rem,calc(100%-2rem))] text-[13px]">
        <DialogTitle>{editing ? 'Edit meeting' : 'New meeting'}</DialogTitle>
        <DialogDescription>
          {editing
            ? 'Everyone invited sees the change at once.'
            : `Everyone in ${channelName} sees it in the Calendar.`}
        </DialogDescription>
        <MeetingForm key={session} draft={draft} members={members} meId={meId} onSubmit={onSubmit} />
      </DialogContent>
    </GlassDialog>
  )
}

function MeetingForm({
  draft,
  members,
  meId,
  onSubmit,
}: {
  draft: MeetingDraft
  members: Member[]
  meId: string
  onSubmit: (input: MeetingInput) => void
}) {
  const ids = { people: useId(), when: useId() }
  const initial = (() => {
    if ('meeting' in draft) {
      const start = new Date(draft.meeting.startsAt)
      const end = new Date(draft.meeting.endsAt)
      return { title: draft.meeting.title, day: dateValue(start), start, end, invited: draft.meeting.invited }
    }
    const start = draft.start
    const again = draft.again
    const length = again ? new Date(again.endsAt).getTime() - new Date(again.startsAt).getTime() : 30 * 60_000
    return {
      title: again?.title ?? '',
      day: dateValue(start),
      start,
      end: new Date(start.getTime() + length),
      // Everyone who was in it, me aside (I make the new one).
      invited: again ? [again.ownerId, ...again.invited].filter((id) => id !== meId) : [],
    }
  })()
  const [title, setTitle] = useState(initial.title)
  const [day, setDay] = useState(initial.day)
  const [start, setStart] = useState(timeValue(initial.start))
  const [end, setEnd] = useState(timeValue(initial.end))
  const [invited, setInvited] = useState<ReadonlySet<string>>(new Set(initial.invited))
  const startRepeat = 'meeting' in draft ? draft.meeting.repeat : null
  const [every, setEvery] = useState<Every | 'none'>(startRepeat?.every ?? 'none')
  const [until, setUntil] = useState(startRepeat?.until ? dateValue(new Date(startRepeat.until)) : '')
  const ownerId = 'meeting' in draft ? draft.meeting.ownerId : meId
  const others = members.filter((member) => member.id !== ownerId)

  const date = fromDateValue(day)
  const startsAt = date ? atTime(date, start) : null
  // An end at or before the start runs past midnight into the next day.
  const endsAtSameDay = date ? atTime(date, end) : null
  const endsAt =
    startsAt && endsAtSameDay
      ? endsAtSameDay > startsAt
        ? endsAtSameDay
        : new Date(endsAtSameDay.getTime() + 86_400_000)
      : null
  const overnight = !!(endsAt && endsAtSameDay && endsAt !== endsAtSameDay)
  const minutes = startsAt && endsAt ? Math.round((endsAt.getTime() - startsAt.getTime()) / 60_000) : 0

  const toggle = (userId: string) =>
    setInvited((current) => {
      const next = new Set(current)
      if (!next.delete(userId)) next.add(userId)
      return next
    })

  const submit = (event: FormEvent) => {
    const trimmed = title.trim()
    if (!trimmed || !startsAt || !endsAt) {
      event.preventDefault()
      return
    }
    // The repeat goes only when it is new or changed: an unchanged one leaves the series alone.
    const untilDate = fromDateValue(until)
    const untilAt = untilDate ? atTime(untilDate, '23:59').toISOString() : undefined
    const repeat: RepeatInput =
      every === 'none' ? null : { every, ...(untilAt && { until: untilAt }), timeZone: myTimeZone() }
    const before = startRepeat
      ? `${startRepeat.every}|${startRepeat.until ? dateValue(new Date(startRepeat.until)) : ''}`
      : 'none|'
    const now = every === 'none' ? 'none|' : `${every}|${until}`
    const changed = before !== now
    onSubmit({
      title: trimmed,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      invited: others.filter((member) => invited.has(member.id)).map((member) => member.id),
      ...(changed && (repeat || startRepeat) ? { repeat } : {}),
    })
  }

  return (
    <form method="dialog" className="flex min-h-0 flex-col gap-4" onSubmit={submit}>
      <div className="-mx-3 flex min-h-0 scroll-py-2 flex-col gap-5 overflow-x-hidden overflow-y-auto px-3 pt-1 pb-1 [&>*]:shrink-0">
        <input
          // biome-ignore lint/a11y/noAutofocus: the title is the one thing a new meeting needs; the dialog opens to it.
          autoFocus
          name="title"
          aria-label="Title"
          placeholder="What is it about?"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          required
          maxLength={120}
          autoComplete="off"
          className={fieldClass}
        />
        <fieldset className="flex min-w-0 flex-col gap-2" aria-describedby={ids.when}>
          <legend className="mb-2 text-[15px] leading-5 text-(--ts-text)">When</legend>
          <input
            type="date"
            aria-label="Day"
            value={day}
            onChange={(event) => setDay(event.target.value)}
            required
            className={`${fieldClass} [color-scheme:dark]`}
          />
          <div className="flex items-center gap-2">
            <input
              type="time"
              aria-label="Starts"
              step={300}
              value={start}
              onChange={(event) => setStart(event.target.value)}
              required
              className={`${fieldClass} ts-nums min-w-0 flex-1 [color-scheme:dark]`}
            />
            <span aria-hidden className="shrink-0 text-[13px] text-(--ts-text-3)">
              to
            </span>
            <input
              type="time"
              aria-label="Ends"
              step={300}
              value={end}
              onChange={(event) => setEnd(event.target.value)}
              required
              className={`${fieldClass} ts-nums min-w-0 flex-1 [color-scheme:dark]`}
            />
          </div>
          <span id={ids.when} className="text-[13px] leading-5 text-(--ts-text-2)">
            {minutes > 24 * 60 || minutes <= 0
              ? 'A meeting can last up to 24 hours.'
              : `${duration(minutes)}${overnight ? ', ending the next day' : ''}. Times are yours; everyone sees their own.`}
          </span>
        </fieldset>
        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className="mb-2 text-[15px] leading-5 text-(--ts-text)">Repeat</legend>
          <span className="relative flex">
            <select
              aria-label="Repeat"
              value={every}
              onChange={(event) => setEvery(event.target.value as Every | 'none')}
              className={`${fieldClass} cursor-pointer appearance-none pr-10 [color-scheme:dark]`}
            >
              <option value="none">Does not repeat</option>
              {EVERY.map((each) => (
                <option key={each} value={each}>
                  {everyLabel(each, startsAt ?? initial.start)}
                </option>
              ))}
            </select>
            <span
              aria-hidden
              className="pointer-events-none absolute top-1/2 right-4 flex -translate-y-1/2 text-(--ts-text-3)"
            >
              <Icon icon={ArrowDown01Icon} size={14} />
            </span>
          </span>
          {every !== 'none' && (
            <>
              <input
                type="date"
                aria-label="Repeat until (optional)"
                value={until}
                min={day}
                onChange={(event) => setUntil(event.target.value)}
                className={`${fieldClass} [color-scheme:dark]`}
              />
              <span className="text-[13px] leading-5 text-(--ts-text-2)">
                {until ? 'The last one is on or before this day.' : 'No end date. Pick one to stop it.'}
              </span>
            </>
          )}
        </fieldset>
        <section aria-labelledby={ids.people} className="flex flex-col gap-2">
          <span className="flex items-baseline justify-between">
            <span id={ids.people} className="text-[15px] leading-5 text-(--ts-text)">
              People
            </span>
            <span className="text-[13px] text-(--ts-text-3) tabular-nums">
              {invited.size ? `${invited.size} invited` : 'Nobody yet'}
            </span>
          </span>
          {others.length ? (
            <ul className="-mx-3 flex flex-col">
              {others.map((member) => (
                <li key={member.id}>
                  <label className="ts-row flex h-10 cursor-pointer items-center gap-3 rounded-lg px-3 hover:bg-(--ts-raised)/60 has-focus-visible:ring-2 has-focus-visible:ring-(--ts-accent) has-focus-visible:ring-inset">
                    <Face userId={member.id} name={member.nickname} size={24} />
                    <span className="min-w-0 flex-1 truncate text-[15px] text-(--ts-text)">
                      {member.nickname}
                    </span>
                    <input
                      type="checkbox"
                      checked={invited.has(member.id)}
                      onChange={() => toggle(member.id)}
                      className="peer sr-only"
                    />
                    <span
                      aria-hidden
                      className="grid size-[18px] place-items-center rounded-[5px] border border-(--ts-line-lit) text-transparent peer-checked:border-(--ts-accent)/60 peer-checked:bg-(--ts-accent)/20 peer-checked:text-[#b6f5e4]"
                    >
                      <svg viewBox="0 0 12 12" className="size-3" fill="none" aria-hidden>
                        <path
                          d="M2.5 6.2 5 8.5l4.5-5"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          ) : (
            <span className="text-[13px] leading-5 text-(--ts-text-2)">
              Nobody else is in this channel yet.
            </span>
          )}
        </section>
      </div>
      <DialogFooter>
        <DialogCancel>Cancel</DialogCancel>
        <DialogMain type="submit">{'meeting' in draft ? 'Save' : 'Create meeting'}</DialogMain>
      </DialogFooter>
    </form>
  )
}

/** "30 min", "1 h", "1 h 15 min". */
export function duration(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (!hours) return `${rest} min`
  return rest ? `${hours} h ${rest} min` : `${hours} h`
}

export const newMeetingDraft = (now: Date): MeetingDraft => ({ start: nextSlot(now) })
