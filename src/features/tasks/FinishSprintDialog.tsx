import { type FormEvent, useState } from 'react'
import {
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/Dialog'
import { GlassDialog } from '@/components/liquid-glass/glass-dialog'
import type { DialogController } from '@/lib/dialog'
import type { Sprint } from './api'
import { tintedMain } from './StartSprintDialog'

const option =
  'flex h-11 cursor-pointer items-center gap-3 rounded-[12px] border px-3.5 text-[13px] transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-(--ts-accent)'

/**
 * Finish sprint: done items stay with it as its record; the open ones go on to a planned sprint
 * or back to the backlog. (The sprint report comes with step 16.)
 */
export function FinishSprintDialog({
  controller,
  sprint,
  done,
  open,
  next,
  onFinish,
}: {
  controller: DialogController
  sprint: Sprint | null
  done: number
  open: number
  /** Planned sprints the open items can go to. */
  next: Sprint[]
  onFinish: (moveTo: string | null) => void
}) {
  const [session, setSession] = useState(0)
  return (
    <GlassDialog controller={controller} onOpenChange={(isOpen) => isOpen && setSession((n) => n + 1)}>
      <DialogContent className="w-[min(26rem,calc(100%-2rem))]">
        <DialogTitle>Finish {sprint?.name ?? 'sprint'}?</DialogTitle>
        <DialogDescription>
          {done} of {done + open} {done + open === 1 ? 'item is' : 'items are'} done.
          {open
            ? ` The ${open === 1 ? 'open one goes' : `${open} open ones go`} to:`
            : ' Nothing is left open.'}
        </DialogDescription>
        <FinishForm
          key={session}
          open={open}
          next={next}
          onFinish={(moveTo) => {
            onFinish(moveTo)
            controller.close()
          }}
        />
      </DialogContent>
    </GlassDialog>
  )
}

function FinishForm({
  open,
  next,
  onFinish,
}: {
  open: number
  next: Sprint[]
  onFinish: (moveTo: string | null) => void
}) {
  const [moveTo, setMoveTo] = useState<string>(next[0]?.id ?? 'backlog')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    onFinish(moveTo === 'backlog' ? null : moveTo)
  }
  const choices = [
    ...next.map((sprint) => ({ value: sprint.id, words: sprint.name })),
    { value: 'backlog', words: 'The backlog' },
  ]
  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      {open > 0 && (
        <div className="flex flex-col gap-2">
          {choices.map((choice) => (
            <label
              key={choice.value}
              className={`${option} ${
                moveTo === choice.value
                  ? 'border-(--ts-accent)/40 bg-(--ts-accent)/[0.08] text-(--ts-text)'
                  : 'border-(--ts-line) text-(--ts-text-2) hover:bg-white/[0.03]'
              }`}
            >
              <input
                type="radio"
                name="move-to"
                value={choice.value}
                checked={moveTo === choice.value}
                onChange={() => setMoveTo(choice.value)}
                className="size-4 accent-(--ts-accent)"
              />
              {choice.words}
            </label>
          ))}
        </div>
      )}
      <DialogFooter>
        <DialogCancel>Cancel</DialogCancel>
        <button type="submit" className={tintedMain}>
          Finish sprint
        </button>
      </DialogFooter>
    </form>
  )
}
