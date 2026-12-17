import type { CSSProperties, ReactNode } from 'react'
import {
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/Dialog'
import {
  createAlertDialogController,
  GlassDialog,
  GlassDialogClose,
} from '@/components/liquid-glass/glass-dialog'
import type { Meeting, Scope } from './api'
import type { Every } from './repeat'

export const createScopeAsk = () => createAlertDialogController<unknown, Scope>()
export type ScopeAsk = ReturnType<typeof createScopeAsk>

/** How many of the series' days the strip shows: this one and the next few. */
const SHOWN = 5

/** The meeting's day and the series' next days after it, by its rule (up to its end). */
export function nextDays(start: Date, every: Every, until: Date | null, count = SHOWN): Date[] {
  const out: Date[] = []
  for (let step = 0; out.length < count && step < 400; step++) {
    const day = new Date(start)
    if (every === 'month') {
      day.setMonth(start.getMonth() + step)
      if (day.getDate() !== start.getDate()) continue
    } else {
      day.setDate(start.getDate() + step * (every === 'week' ? 7 : every === '2weeks' ? 14 : 1))
    }
    if (every === 'weekday' && (day.getDay() === 0 || day.getDay() === 6)) continue
    if (until && day > until) break
    out.push(day)
  }
  return out
}

const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'short' })
const month = new Intl.DateTimeFormat('en-GB', { month: 'short' })
const dayMonth = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })

type Tone = 'change' | 'cancel'

/**
 * For a repeating meeting: does a change (or a cancel) reach this meeting alone, or this one and
 * the later ones? Each answer is a card with the series' next days, the ones it reaches lit
 * (mint for a change, coral for a cancel), so the choice is seen, not read. Back keeps all.
 */
export function ScopeDialog({
  controller,
  title,
  description,
  meeting,
  tone,
}: {
  controller: ScopeAsk
  title: ReactNode
  description: ReactNode
  meeting: Meeting | null
  tone: Tone
}) {
  const start = meeting ? new Date(meeting.startsAt) : new Date()
  const until = meeting?.repeat?.until ? new Date(meeting.repeat.until) : null
  const days = meeting?.repeat ? nextDays(start, meeting.repeat.every, until) : [start]
  const more = days.length === SHOWN
  const verb = tone === 'cancel' ? 'Cancels' : 'Changes'
  return (
    <GlassDialog alert controller={controller}>
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        <div className="mt-4 flex flex-col gap-2" data-scope-choices>
          <ScopeCard
            value="one"
            tone={tone}
            name="This meeting"
            note={`${verb} ${dayMonth.format(start)} only`}
            days={days}
            reach={1}
            more={more}
          />
          <ScopeCard
            value="following"
            tone={tone}
            name="This and following"
            note={
              until
                ? `${verb} ${dayMonth.format(start)} to ${dayMonth.format(until)}`
                : `${verb} ${dayMonth.format(start)} and every one after`
            }
            days={days}
            reach={days.length}
            more={more}
          />
        </div>
        <DialogFooter>
          <DialogCancel>Back</DialogCancel>
        </DialogFooter>
      </DialogContent>
    </GlassDialog>
  )
}

const TONES: Record<Tone, { lit: string; rail: string; card: string }> = {
  change: {
    lit: 'border-(--ts-accent)/35 bg-(--ts-surface-solid) bg-linear-to-b from-(--ts-accent)/[0.26] to-(--ts-accent)/[0.12] text-[#b6f5e4] group-hover:shadow-[0_0_14px_rgb(79_227_193/0.28)]',
    rail: 'bg-(--ts-accent)/45',
    card: 'hover:border-(--ts-accent)/30 focus-visible:ring-(--ts-accent)',
  },
  cancel: {
    lit: 'border-[#ff8a7a]/35 bg-(--ts-surface-solid) bg-linear-to-b from-[#ff8a7a]/[0.24] to-[#ff8a7a]/[0.1] text-[#ffc9c0] group-hover:shadow-[0_0_14px_rgb(255_138_122/0.26)]',
    rail: 'bg-[#ff8a7a]/40',
    card: 'hover:border-[#ff8a7a]/30 focus-visible:ring-[#ff8a7a]',
  },
}

function ScopeCard({
  value,
  tone,
  name,
  note,
  days,
  reach,
  more,
}: {
  value: Scope
  tone: Tone
  name: string
  note: string
  days: Date[]
  /** How many of the days, from the first, this answer reaches. */
  reach: number
  /** The series goes on past the strip. */
  more: boolean
}) {
  const look = TONES[tone]
  const reachesOn = reach > 1 && more
  return (
    <GlassDialogClose
      value={value}
      data-scope={value}
      className={`group !flex !h-auto w-full !flex-col !items-stretch gap-3 !rounded-[14px] border border-(--ts-line) bg-white/[0.04] !p-3.5 text-left outline-none transition-[background-color,border-color,scale] duration-200 hover:bg-white/[0.07] focus-visible:ring-2 active:scale-[0.985] motion-reduce:active:scale-100 ${look.card}`}
    >
      <span className="flex flex-col gap-0.5">
        <span className="text-[15px] leading-5 font-medium text-(--ts-text)">{name}</span>
        <span className="text-[13px] leading-5 font-normal text-(--ts-text-3)">{note}</span>
      </span>
      {/* When the series goes on past the strip, its last day fades out to say so. */}
      <span
        aria-hidden
        className={`relative flex items-center gap-1.5 ${more ? '[mask-image:linear-gradient(to_right,black_78%,transparent)]' : ''}`}
      >
        {/* The rail joins the days it reaches, and runs off the edge when the series goes on. */}
        {reach > 1 && (
          <span
            className={`absolute top-1/2 left-5 h-px -translate-y-1/2 ${look.rail}`}
            style={{ right: reachesOn ? 0 : 20 }}
          />
        )}
        {days.map((day, index) => {
          const lit = index < reach
          const newMonth = index > 0 && day.getMonth() !== days[index - 1]?.getMonth()
          return (
            <span
              key={day.toISOString()}
              className={`relative z-[1] flex h-11 min-w-0 flex-1 flex-col items-center justify-center rounded-[8.8px] border transition-[box-shadow,opacity] duration-300 ${
                lit ? look.lit : 'border-(--ts-line) bg-(--ts-surface-solid) text-(--ts-text-3) opacity-70'
              }`}
              // A hover lights the reached days one after another, left to right.
              style={{ transitionDelay: `${index * 45}ms` } as CSSProperties}
            >
              <span className="text-[10px] leading-3 uppercase opacity-75">
                {newMonth || index === 0 ? month.format(day) : weekday.format(day)}
              </span>
              <span
                className={`ts-nums text-[15px] leading-5 font-medium tabular-nums ${lit && tone === 'cancel' ? 'line-through decoration-[#ffc9c0]/70' : ''}`}
              >
                {day.getDate()}
              </span>
            </span>
          )
        })}
      </span>
    </GlassDialogClose>
  )
}

/** Asks, and resolves with the scope picked, or null for Back (or Escape). */
export async function askScope(controller: ScopeAsk): Promise<Scope | null> {
  const result = await controller.open()
  return result.returnValue === 'one' || result.returnValue === 'following' ? result.returnValue : null
}
