import { Alert02Icon } from '@hugeicons/core-free-icons'
import { type FormEvent, useState } from 'react'
import type { Member } from '@/api/types'
import {
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  fieldClass,
} from '@/components/Dialog'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { GlassDialog } from '@/components/liquid-glass/glass-dialog'
import type { DialogController } from '@/lib/dialog'
import type { Item, Sprint } from './api'
import { dayOf, endFor, loadByPerson, parseDay, pointsOf, workingDays } from './sprint'

export const tintedMain =
  'flex h-10 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full border border-(--ts-accent)/30 bg-linear-to-b from-(--ts-accent)/[0.24] to-(--ts-accent)/[0.15] px-4 text-[13px] font-medium text-[#b6f5e4] outline-none transition-[filter,scale] duration-150 hover:brightness-115 focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:scale-[0.97] disabled:cursor-default disabled:opacity-50'

const shortDay = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
const label = 'text-[13px] leading-5 text-(--ts-text-2)'
const pill = (on: boolean) =>
  `flex h-8 cursor-pointer items-center rounded-full px-3.5 text-[13px] transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-(--ts-accent) ${
    on ? 'bg-white/[0.09] text-(--ts-text)' : 'text-(--ts-text-2) hover:bg-white/[0.04]'
  }`

type Length = '1' | '2' | 'custom'

/**
 * Start sprint: its goal, how long it runs (1 or 2 weeks from today, or your own days) and who
 * takes what. Each person's planned points are set against their usual (what they finished in the
 * last three sprints); a bar past its tick turns amber.
 */
export function StartSprintDialog({
  controller,
  sprint,
  items,
  members,
  usual,
  onStart,
}: {
  controller: DialogController
  sprint: Sprint | null
  items: Item[]
  members: Map<string, Member>
  usual: Record<string, number>
  onStart: (input: { goal: string; startsOn: string; endsOn: string }) => void
}) {
  const [session, setSession] = useState(0)
  return (
    <GlassDialog controller={controller} onOpenChange={(open) => open && setSession((n) => n + 1)}>
      <DialogContent className="w-[min(34rem,calc(100%-2rem))]">
        <DialogTitle>Start {sprint?.name ?? 'sprint'}</DialogTitle>
        <DialogDescription className="sr-only">Its goal, its days and who takes what.</DialogDescription>
        {sprint && (
          <StartForm
            key={session}
            sprint={sprint}
            items={items}
            members={members}
            usual={usual}
            onStart={(input) => {
              onStart(input)
              controller.close()
            }}
          />
        )}
      </DialogContent>
    </GlassDialog>
  )
}

function StartForm({
  sprint,
  items,
  members,
  usual,
  onStart,
}: {
  sprint: Sprint
  items: Item[]
  members: Map<string, Member>
  usual: Record<string, number>
  onStart: (input: { goal: string; startsOn: string; endsOn: string }) => void
}) {
  const today = dayOf(new Date())
  const [goal, setGoal] = useState(sprint.goal)
  const [length, setLength] = useState<Length>('2')
  const [from, setFrom] = useState(sprint.startsOn ?? today)
  const [to, setTo] = useState(sprint.endsOn ?? endFor(today, 2))
  const startsOn = length === 'custom' ? from : today
  const endsOn = length === 'custom' ? to : endFor(today, Number(length))
  const valid = !!startsOn && !!endsOn && endsOn >= startsOn

  const load = loadByPerson(items).filter((entry): entry is [string, number] => entry[0] !== null)
  const known = Object.keys(usual).length > 0
  const scale = Math.max(1, ...load.map(([id, points]) => Math.max(points, usual[id] ?? 0))) * 1.12
  const total = pointsOf(items)
  const usualTotal = load.reduce((sum, [id]) => sum + (usual[id] ?? 0), 0)
  const over = load.filter(([id, points]) => usual[id] !== undefined && points > (usual[id] ?? 0))
  const unpointed = items.filter((item) => item.points === null).length

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (valid) onStart({ goal: goal.trim(), startsOn, endsOn })
  }

  return (
    <form className="flex flex-col gap-5" onSubmit={submit}>
      <label className="flex flex-col gap-2">
        <span className={label}>Goal</span>
        <input
          // biome-ignore lint/a11y/noAutofocus: the goal is the first thing asked.
          autoFocus
          value={goal}
          onChange={(event) => setGoal(event.target.value)}
          placeholder="What this sprint is for"
          maxLength={200}
          autoComplete="off"
          className={fieldClass}
        />
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className="contents">
          <span className={`flex items-center justify-between ${label}`}>
            When
            <span className="text-[13px] tabular-nums text-(--ts-text-2)" data-sprint-days>
              {valid ? `${shortDay.format(parseDay(startsOn))} to ${shortDay.format(parseDay(endsOn))}` : ''}
            </span>
          </span>
        </legend>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="flex items-center gap-1 rounded-full border border-(--ts-line) p-1">
            {(
              [
                ['1', '1 week'],
                ['2', '2 weeks'],
                ['custom', 'Custom'],
              ] as const
            ).map(([value, words]) => (
              <label key={value} className={pill(length === value)}>
                <input
                  type="radio"
                  name="length"
                  value={value}
                  checked={length === value}
                  onChange={() => setLength(value)}
                  className="sr-only"
                />
                {words}
              </label>
            ))}
          </span>
          <span className="text-[13px] text-(--ts-text-3)">
            {valid ? `${workingDays(startsOn, endsOn)} working days` : 'It ends on or after its first day'}
          </span>
        </span>
        {length === 'custom' && (
          <span className="flex items-center gap-2">
            <input
              type="date"
              aria-label="First day"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              className={`${fieldClass} tabular-nums min-w-0 flex-1 [color-scheme:dark]`}
            />
            <span className="text-[13px] text-(--ts-text-3)">to</span>
            <input
              type="date"
              aria-label="Last day"
              value={to}
              min={from}
              onChange={(event) => setTo(event.target.value)}
              className={`${fieldClass} tabular-nums min-w-0 flex-1 [color-scheme:dark]`}
            />
          </span>
        )}
      </fieldset>

      <div className="flex flex-col gap-2.5" data-capacity>
        <span className={`flex items-center justify-between ${label}`}>
          Who takes what
          <span className="text-(--ts-text-3)">{known ? 'planned of usual' : 'points planned'}</span>
        </span>
        {load.length === 0 ? (
          <p className="text-[13px] leading-5 text-(--ts-text-3)">
            No one has an item in it yet. Assign items to see each person’s load.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {load.map(([id, points]) => {
              const member = members.get(id)
              const usualPoints = usual[id]
              const heavy = usualPoints !== undefined && points > usualPoints
              return (
                <li key={id} className="grid grid-cols-[132px_minmax(0,1fr)_64px] items-center gap-3">
                  <span className="flex min-w-0 items-center gap-2.5">
                    {member && <Face userId={member.id} name={member.nickname} size={24} />}
                    <span className="truncate text-[13px]">{member?.nickname ?? 'Someone who left'}</span>
                  </span>
                  <span className="relative h-1.5 rounded-full bg-white/[0.07]">
                    <span
                      className={`absolute inset-y-0 left-0 rounded-full bg-linear-to-r ${
                        heavy
                          ? 'from-(--ts-accent)/70 to-[#f5c26b]'
                          : 'from-(--ts-accent)/60 to-(--ts-accent)'
                      }`}
                      style={{ width: `${(points / scale) * 100}%` }}
                    />
                    {usualPoints !== undefined && (
                      <span
                        aria-hidden
                        className="absolute -top-1 h-3.5 w-px bg-white/45"
                        style={{ left: `${(usualPoints / scale) * 100}%` }}
                      />
                    )}
                  </span>
                  <span
                    className={`text-right text-[13px] tabular-nums ${heavy ? 'text-[#f5c26b]' : 'text-(--ts-text-2)'}`}
                  >
                    {usualPoints !== undefined ? `${points} of ${usualPoints}` : `${points} pts`}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-(--ts-line) pt-4">
        <span className="flex items-baseline gap-2 text-[13px] text-(--ts-text-2)">
          <span className="text-[20px] leading-6 font-semibold tracking-[-0.01em] text-(--ts-text)">
            {total}
          </span>
          {known && usualTotal ? `of ${usualTotal} usual points` : 'points'}
          <span className="text-(--ts-text-3)">
            · {items.length} {items.length === 1 ? 'item' : 'items'}
            {unpointed ? `, ${unpointed} without points` : ''}
          </span>
        </span>
        {over.length > 0 && (
          <span className="flex items-center gap-1.5 text-[13px] text-[#f5c26b]" data-over>
            <Icon icon={Alert02Icon} size={14} />
            {over.length === 1
              ? `${members.get(over[0]?.[0] ?? '')?.nickname ?? 'Someone'} is ${(over[0]?.[1] ?? 0) - (usual[over[0]?.[0] ?? ''] ?? 0)} over`
              : `${over.length} people are over their usual`}
          </span>
        )}
      </div>

      <DialogFooter>
        <DialogCancel>Cancel</DialogCancel>
        <button type="submit" disabled={!valid} className={tintedMain}>
          Start sprint
        </button>
      </DialogFooter>
    </form>
  )
}
