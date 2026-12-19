import { ArrowLeft01Icon, ArrowRight01Icon, PlusSignIcon } from '@hugeicons/core-free-icons'
import { cloneElement, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useMe, useMemberMap, useMembers } from '@/api/queries'
import type { Member, MyChannel } from '@/api/types'
import { ConfirmDialog } from '@/components/Dialog'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { createConfirm, createDialogController } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import { ToolEmpty, ToolScreen } from '@/features/channel/ToolScreen'
import { PhoneBar } from '@/features/room/routes'
import { isTyping } from '@/features/shortcuts/keys'
import { type Item, useDueItems } from '@/features/tasks/api'
import { DueChip } from '@/features/tasks/dueTasks'
import { useIsPhone } from '@/lib/media'
import type { Scope } from './api'
import { type Meeting, useMeetingMutations, useWeekMeetings } from './api'
import { MeetingDetails, whenLine } from './MeetingDetails'
import { MeetingDialog, type MeetingDraft, newMeetingDraft } from './MeetingDialog'
import { askScope, createScopeAsk, ScopeDialog } from './ScopeDialog'
import { meetingStates, myAnswer, startsIn, WeekGrid } from './WeekGrid'
import { addDays, dateValue, isoWeek, nextSlot, sameDate, startOfWeek, timeValue } from './week'

/** The clock, to the minute: what is live, next and past moves on its own. */
function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const tick = () => setNow(new Date())
    const timer = window.setInterval(tick, 30_000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

const quietButton =
  'ts-row grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-(--ts-text-2) outline-none hover:bg-(--ts-raised) hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent)'

/**
 * A channel's Calendar: the week (Monday to Sunday) with its meetings, the picked meeting in the
 * chat's column, and New meeting (N). Anyone in the channel makes meetings; the owner of one and
 * the channel's admins change or cancel it.
 */
export function CalendarScreen({ channel }: { channel: MyChannel }) {
  const now = useNow()
  const isPhone = useIsPhone()
  const me = useMe().data
  const members = useMemberMap(channel.id)
  const memberList = useMembers(channel.id).data ?? []
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()))
  const { data: meetings = [], isPending, isError } = useWeekMeetings(channel.id, weekStart)
  const due =
    useDueItems(channel.id, dateValue(weekStart), dateValue(addDays(weekStart, 6)), !!channel.tasksEnabled)
      .data ?? []
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = meetings.find((meeting) => meeting.id === selectedId) ?? null
  const states = useMemo(() => meetingStates(meetings, now), [meetings, now])
  const { create, update, cancel, answer } = useMeetingMutations(channel.id)
  const [dialog] = useState(() => createDialogController())
  const [confirmCancel] = useState(() => createConfirm())
  const [editScope] = useState(createScopeAsk)
  const [cancelScope] = useState(createScopeAsk)
  const [draft, setDraft] = useState<MeetingDraft>(() => newMeetingDraft(new Date()))
  const thisWeek = sameDate(weekStart, startOfWeek(now))

  const openNew = (start?: Date) => {
    setDraft(start ? { start } : newMeetingDraft(new Date()))
    void dialog.open()
  }
  const openEdit = (meeting: Meeting) => {
    setDraft({ meeting })
    void dialog.open()
  }
  const askCancel = async (meeting: Meeting) => {
    let scope: Scope = 'one'
    if (meeting.repeat) {
      const picked = await askScope(cancelScope)
      if (!picked) return
      scope = picked
    } else if (!(await confirmCancel())) return
    cancel.mutate(
      { id: meeting.id, scope },
      {
        onSuccess: () => {
          setSelectedId(null)
          toast.success('Meeting cancelled')
        },
        onError: (error) => toast.error('Meeting not cancelled', { description: error.message }),
      },
    )
  }

  // N: a new meeting, from anywhere on the Calendar but a field or an open popup.
  // biome-ignore lint/correctness/useExhaustiveDependencies: openNew only reads state setters and the controller.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'n' || event.metaKey || event.ctrlKey || event.altKey) return
      if (isTyping(event.target) || document.querySelector('[role=dialog],[role=alertdialog],[role=menu]'))
        return
      event.preventDefault()
      openNew()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Opened from the Inbox (?meeting=…&at=…): its week, with it picked. The address is then
  // cleaned, so going back and forth does not pick it again.
  const [search, setSearch] = useSearchParams()
  useEffect(() => {
    const id = search.get('meeting')
    if (!id) return
    const at = Date.parse(search.get('at') ?? '')
    if (!Number.isNaN(at)) setWeekStart(startOfWeek(new Date(at)))
    setSelectedId(id)
    setSearch({}, { replace: true })
  }, [search, setSearch])

  // Escape lets go of the picked meeting.
  useEffect(() => {
    if (!selectedId) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || isTyping(event.target)) return
      if (document.querySelector('[role=dialog],[role=alertdialog],[role=menu]')) return
      setSelectedId(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedId])

  const submit = async (input: Parameters<typeof create.mutate>[0]) => {
    if ('meeting' in draft) {
      const meeting = draft.meeting
      // A repeating meeting: this one, or this and the later ones? A new repeat reaches the later
      // ones anyway.
      let scope: Scope = 'one'
      if (meeting.repeat && input.repeat === undefined) {
        const picked = await askScope(editScope)
        if (!picked) return
        scope = picked
      }
      update.mutate(
        { id: meeting.id, patch: { ...input, scope } },
        { onError: (error) => toast.error('Meeting not saved', { description: error.message }) },
      )
      return
    }
    create.mutate(input, {
      onSuccess: (meeting) => {
        setWeekStart(startOfWeek(new Date(meeting.startsAt)))
        setSelectedId(meeting.id)
      },
      onError: (error) => toast.error('Meeting not created', { description: error.message }),
    })
  }

  // Its owner, and the channel's admins and owner.
  const canChange = (meeting: Meeting) =>
    meeting.ownerId === me?.id || channel.role === 'owner' || channel.role === 'admin'
  const month = weekStart.toLocaleDateString('en-GB', { month: 'long' })
  // A week across two months names both: "December 2026 – January 2027" reads as "Dec – Jan".
  const weekEnd = addDays(weekStart, 6)
  const title =
    weekEnd.getMonth() === weekStart.getMonth() ? (
      <>
        {month} <span className="text-(--ts-text-3)">{weekStart.getFullYear()}</span>
      </>
    ) : (
      <>
        {weekStart.toLocaleDateString('en-GB', { month: 'short' })} –{' '}
        {weekEnd.toLocaleDateString('en-GB', { month: 'short' })}{' '}
        <span className="text-(--ts-text-3)">{weekEnd.getFullYear()}</span>
      </>
    )

  const actions = (
    <div className="flex items-center gap-1">
      {!thisWeek && (
        <button
          type="button"
          onClick={() => setWeekStart(startOfWeek(new Date()))}
          className="ts-row h-10 cursor-pointer rounded-full px-3 text-[13px] font-medium text-(--ts-text-2) outline-none hover:bg-(--ts-raised) hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent)"
        >
          Today
        </button>
      )}
      <button
        type="button"
        aria-label="Previous week"
        title="Previous week"
        className={quietButton}
        onClick={() => setWeekStart((week) => addDays(week, -7))}
      >
        <Icon icon={ArrowLeft01Icon} />
      </button>
      <button
        type="button"
        aria-label="Next week"
        title="Next week"
        className={quietButton}
        onClick={() => setWeekStart((week) => addDays(week, 7))}
      >
        <Icon icon={ArrowRight01Icon} />
      </button>
      <button
        type="button"
        onClick={() => openNew()}
        aria-keyshortcuts="N"
        className="ml-2 flex h-10 cursor-pointer items-center gap-2 rounded-full border border-(--ts-accent)/25 bg-linear-to-b from-(--ts-accent)/[0.24] to-(--ts-accent)/[0.15] pr-2 pl-3.5 text-[13px] font-medium text-[#b6f5e4] outline-none transition-[filter,scale] duration-150 hover:brightness-115 focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:scale-[0.97]"
      >
        <Icon icon={PlusSignIcon} size={14} />
        New meeting
        {!isPhone && (
          <kbd className="ts-nums grid h-6 place-items-center rounded-md border border-(--ts-accent)/30 px-2 text-[11px] text-[#b6f5e4]/80">
            N
          </kbd>
        )}
      </button>
    </div>
  )

  const details = selected && (
    <MeetingDetails
      meeting={selected}
      meId={me?.id ?? ''}
      onAnswer={(value, reason) =>
        answer.mutate(
          { id: selected.id, answer: value, ...(reason ? { reason } : {}) },
          {
            onSuccess: () =>
              value === 'declined' && toast.success('Declined', { description: 'Everyone invited sees it.' }),
            onError: (error) => toast.error('Answer not sent', { description: error.message }),
          },
        )
      }
      state={states.get(selected.id) ?? 'later'}
      now={now}
      members={members}
      canChange={canChange(selected)}
      onEdit={() => openEdit(selected)}
      onMeetAgain={() => {
        setDraft({ start: nextSlot(new Date()), again: selected })
        void dialog.open()
      }}
      channel={channel}
      onCancel={() => void askCancel(selected)}
      onClose={() => setSelectedId(null)}
    />
  )

  const dialogs = (
    <>
      <MeetingDialog
        controller={dialog}
        draft={draft}
        channelName={channel.name}
        members={memberList}
        meId={me?.id ?? ''}
        onSubmit={(input) => void submit(input)}
      />
      <ScopeDialog
        controller={editScope}
        title="Change a repeating meeting"
        description="Which meetings should the change reach?"
        meeting={'meeting' in draft ? draft.meeting : null}
        tone="change"
      />
      <ScopeDialog
        controller={cancelScope}
        title={`Cancel ${selected?.title ?? 'a repeating meeting'}?`}
        description="They go from everyone’s Calendar. You can’t undo this."
        meeting={selected ?? null}
        tone="cancel"
      />
      <ConfirmDialog
        controller={confirmCancel.controller}
        title={`Cancel ${selected?.title ?? 'this meeting'}?`}
        description="It goes from everyone’s Calendar. You can’t undo this."
        confirmLabel="Cancel meeting"
      />
    </>
  )

  // Phone: a picked meeting takes the whole screen; its close goes back to the week.
  if (isPhone && details)
    return (
      <>
        <PhoneBar channel={channel} />
        {cloneElement(details, { className: 'mx-3 mb-3 flex-1' })}
        {dialogs}
      </>
    )

  return (
    <ToolScreen
      channel={channel}
      name="calendar"
      title={title}
      subtitle={`Week ${isoWeek(weekStart)} · ${channel.name}`}
      actions={actions}
      aside={details}
    >
      {isError ? (
        <ToolEmpty title="Couldn’t load the week" body="Check your connection; it tries again on its own." />
      ) : isPending ? null : isPhone ? (
        <WeekList
          due={due}
          weekStart={weekStart}
          meId={me?.id ?? ''}
          meetings={meetings}
          members={members}
          now={now}
          onSelect={(meeting) => setSelectedId(meeting.id)}
        />
      ) : (
        <div className="mt-4 flex min-h-0 flex-1 flex-col">
          <WeekGrid
            weekStart={weekStart}
            meId={me?.id ?? ''}
            meetings={meetings}
            members={members}
            now={now}
            selectedId={selectedId}
            onSelect={(meeting) => setSelectedId((current) => (current === meeting.id ? null : meeting.id))}
            onPickSlot={(start) => openNew(start)}
            due={due}
          />
        </div>
      )}
      {dialogs}
    </ToolScreen>
  )
}

const dayName = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

/**
 * Phone: the week as a list, day by day, only the days with meetings. A meeting opens its details
 * in place of the list; the full phone Calendar comes with Your day.
 */
function WeekList({
  due,
  weekStart,
  meId,
  meetings,
  members,
  now,
  onSelect,
}: {
  due: Item[]
  weekStart: Date
  meId: string
  meetings: Meeting[]
  members: Map<string, Member>
  now: Date
  onSelect: (meeting: Meeting) => void
}) {
  const states = meetingStates(meetings, now)
  const days = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index))
    .map((day) => ({
      day,
      items: meetings.filter((meeting) => sameDate(new Date(meeting.startsAt), day)),
      tasks: due.filter((item) => item.dueOn === dateValue(day)),
    }))
    .filter((each) => each.items.length || each.tasks.length)
  if (!days.length) return <ToolEmpty title="No meetings this week" body="Press New meeting to plan one." />
  return (
    <div className="-mx-3 mt-4 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto scroll-py-2 px-3 pb-2">
      {days.map(({ day, items, tasks }) => (
        <section key={day.toISOString()} className="flex flex-col gap-1">
          <h2 className={`text-[13px] ${sameDate(day, now) ? 'text-(--ts-accent)' : 'text-(--ts-text-3)'}`}>
            {dayName.format(day)}
          </h2>
          {tasks.length > 0 && (
            <div className="flex flex-wrap gap-1 pb-1">
              {tasks.map((item) => (
                <DueChip key={item.id} item={item} />
              ))}
            </div>
          )}
          <ul className="flex flex-col gap-1">
            {items.map((meeting) => {
              const state = states.get(meeting.id)
              const soon = state === 'next' ? startsIn(meeting, now) : null
              const people = [meeting.ownerId, ...meeting.invited]
              return (
                <li key={meeting.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(meeting)}
                    aria-label={`${meeting.title}, ${whenLine(meeting)}`}
                    className={`flex min-h-14 w-full items-center gap-3 rounded-xl border px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent) cursor-pointer ${
                      state === 'live' || state === 'next'
                        ? 'border-(--ts-accent)/60 bg-(--ts-accent)/[0.08]'
                        : 'border-(--ts-line) bg-(--ts-raised)'
                    }`}
                  >
                    <span className="ts-nums w-11 shrink-0 text-[13px] text-(--ts-text-2) tabular-nums">
                      {timeValue(new Date(meeting.startsAt))}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span
                        className={`truncate text-[15px] leading-5 ${state === 'past' ? 'text-(--ts-text-3)' : 'text-(--ts-text)'}`}
                      >
                        {meeting.title}
                      </span>
                      {myAnswer(meeting, meId) === 'none' && state !== 'past' ? (
                        <span className="text-[13px] leading-5 text-[#f5c26b]">Waiting for your answer</span>
                      ) : (
                        <span className="text-[13px] leading-5 text-(--ts-text-3)">
                          {state === 'live'
                            ? 'Now'
                            : (soon ?? `Until ${timeValue(new Date(meeting.endsAt))}`)}
                        </span>
                      )}
                    </span>
                    <span className="flex shrink-0 items-center">
                      {people.slice(0, 3).map((userId, index) => (
                        <span key={userId} className={index ? '-ml-1' : ''}>
                          <Face userId={userId} name={members.get(userId)?.nickname} size={20} />
                        </span>
                      ))}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
