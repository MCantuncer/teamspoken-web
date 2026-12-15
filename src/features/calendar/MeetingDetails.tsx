import { Cancel01Icon, Delete02Icon, PencilEdit02Icon } from '@hugeicons/core-free-icons'
import type { Member } from '@/api/types'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { type MenuAction, MoreMenu } from '@/components/Menu'
import { Panel } from '@/components/Panel'
import type { Meeting } from './api'
import { duration } from './MeetingDialog'
import { type MeetingState, startsIn } from './WeekGrid'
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

type Props = {
  meeting: Meeting
  state: MeetingState
  now: Date
  members: Map<string, Member>
  canChange: boolean
  onEdit: () => void
  onCancel: () => void
  onClose: () => void
}

/** The picked meeting, in the chat's column: what, when, who, and Edit or Cancel for its owner and admins. */
export function MeetingDetails({
  meeting,
  state,
  now,
  members,
  canChange,
  onEdit,
  onCancel,
  onClose,
}: Props) {
  const status = statusOf(meeting, state, now)
  const owner = members.get(meeting.ownerId)
  const minutes = Math.round(
    (new Date(meeting.endsAt).getTime() - new Date(meeting.startsAt).getTime()) / 60_000,
  )
  const actions: MenuAction[] = canChange
    ? [{ label: 'Cancel meeting', icon: Delete02Icon, onSelect: onCancel }]
    : []
  return (
    <Panel as="aside" name="meeting" label={meeting.title} className="col-[4]">
      <header className="flex h-10 shrink-0 items-center justify-between gap-2">
        <span
          className={`flex min-w-0 items-center gap-2 text-[13px] ${status.lit ? 'text-(--ts-accent)' : 'text-(--ts-text-3)'}`}
        >
          {status.lit && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-(--ts-accent)" />}
          <span className="truncate">{status.text}</span>
        </span>
        <span className="-mr-3 flex items-center">
          {canChange && (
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
          <MoreMenu label="Meeting options" actions={actions} />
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
      <div className="-mx-3 mt-2 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-3 [scrollbar-width:thin]">
        <div className="flex flex-col gap-1">
          <h2 className="text-[22px] leading-7 font-semibold tracking-[-0.01em] text-pretty break-words text-(--ts-text)">
            {meeting.title}
          </h2>
          <p className="text-[13px] leading-5 text-(--ts-text-2)">{whenLine(meeting)}</p>
          <p className="text-[13px] leading-5 text-(--ts-text-3)">{duration(minutes)}</p>
        </div>
        <section className="flex flex-col gap-2" aria-label="People">
          <span className="flex items-baseline justify-between text-[13px]">
            <span className="text-(--ts-text-2)">People</span>
            <span className="text-(--ts-text-3) tabular-nums">
              {meeting.invited.length ? `${meeting.invited.length} invited` : 'Only the owner'}
            </span>
          </span>
          <ul className="flex flex-col">
            <PersonRow userId={meeting.ownerId} name={owner?.nickname ?? 'Someone who left'} note="Owner" />
            {meeting.invited.map((userId) => (
              <PersonRow key={userId} userId={userId} name={members.get(userId)?.nickname ?? 'Someone'} />
            ))}
          </ul>
        </section>
      </div>
    </Panel>
  )
}

function PersonRow({ userId, name, note }: { userId: string; name: string; note?: string }) {
  return (
    <li className="flex h-10 items-center gap-3">
      <Face userId={userId} name={name} size={24} />
      <span className="min-w-0 flex-1 truncate text-[15px] text-(--ts-text)">{name}</span>
      {note && <span className="text-[13px] text-(--ts-text-3)">{note}</span>}
    </li>
  )
}
