import { Calendar03Icon } from '@hugeicons/core-free-icons'
import { type FormEvent, useRef, useState } from 'react'
import type { Member } from '@/api/types'
import { DialogContent, DialogTitle } from '@/components/Dialog'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { GlassDialog } from '@/components/liquid-glass/glass-dialog'
import type { DialogController } from '@/lib/dialog'
import type { ItemInput, Project } from './api'
import { PRIORITY_NAMES, PriorityMark, TYPE_NAMES, TypeGlyph } from './marks'
import { PickMenu } from './PickMenu'
import { parseLine } from './parse'

/** What the dialog makes; a sub-task is added on its item's page. */
const CREATE_TYPES = ['story', 'task', 'bug', 'epic'] as const
type CreateType = (typeof CREATE_TYPES)[number]

/**
 * The create button takes its item's type colour: a story mint, a task blue, a bug a soft red,
 * an epic a soft violet.
 */
const TYPE_TINT: Record<CreateType, string> = {
  epic: 'border-[#c4b5fd]/30 from-[#c4b5fd]/[0.22] to-[#c4b5fd]/[0.13] text-[#e4dcff]',
  story: 'border-(--ts-accent)/30 from-(--ts-accent)/[0.24] to-(--ts-accent)/[0.15] text-[#b6f5e4]',
  task: 'border-[#8ab4ff]/30 from-[#8ab4ff]/[0.22] to-[#8ab4ff]/[0.13] text-[#cfe0ff]',
  bug: 'border-[#ff8a73]/30 from-[#ff8a73]/[0.22] to-[#ff8a73]/[0.13] text-[#ffd2c8]',
}

const dueWords = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
const chip =
  'flex h-7 shrink-0 items-center gap-1.5 rounded-full border border-(--ts-line) bg-white/[0.04] pr-2.5 pl-1 text-[13px] text-(--ts-text)'

/**
 * New item in one line (C): its type, then the title with tokens in it, read back as chips:
 * `@name` assigns, `!high` sets the priority, a day at the end sets the due date. Enter creates;
 * Create another keeps the dialog open for the next one.
 */
export function CreateItemDialog({
  controller,
  project,
  projects,
  members,
  initial = '',
  note,
  onCreate,
}: {
  controller: DialogController
  project: Project
  /** Projects to pick from (a task from a message); without, the item goes in `project`. */
  projects?: Project[]
  members: Member[]
  /** The line to start from. */
  initial?: string
  /** A quiet line over the buttons, saying what happens. */
  note?: string
  onCreate: (input: Partial<ItemInput> & { title: string }, project: Project) => Promise<unknown>
}) {
  const [session, setSession] = useState(0)
  return (
    <GlassDialog controller={controller} onOpenChange={(open) => open && setSession((n) => n + 1)}>
      <DialogContent className="w-[min(40rem,calc(100%-2rem))] text-[13px]">
        <DialogTitle className="sr-only">
          {note ? 'New task from this message' : `New item in ${project.name}`}
        </DialogTitle>
        <CreateForm
          key={session}
          project={project}
          projects={projects}
          members={members}
          initial={initial}
          note={note}
          onCreate={onCreate}
          onDone={() => controller.close()}
        />
      </DialogContent>
    </GlassDialog>
  )
}

function CreateForm({
  project: first,
  projects,
  members,
  initial,
  note,
  onCreate,
  onDone,
}: {
  project: Project
  projects: Project[] | undefined
  members: Member[]
  initial: string
  note: string | undefined
  onCreate: (input: Partial<ItemInput> & { title: string }, project: Project) => Promise<unknown>
  onDone: () => void
}) {
  const [project, setProject] = useState(first)
  const [type, setType] = useState<CreateType>('task')
  const [line, setLine] = useState(initial)
  const [another, setAnother] = useState(false)
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const people = members.map((member) => ({ id: member.id, name: member.nickname }))
  const parsed = parseLine(line, people)
  const ready = parsed.title.length > 0 && !busy

  const submit = (event: FormEvent) => {
    // The dialog stays open while it saves; it closes (or clears for the next one) after.
    event.preventDefault()
    if (!ready) return
    setBusy(true)
    void onCreate(
      {
        type,
        title: parsed.title,
        ...(parsed.priority && { priority: parsed.priority }),
        ...(parsed.assignee && { assigneeId: parsed.assignee.id }),
        ...(parsed.dueOn && { dueOn: parsed.dueOn }),
      },
      project,
    )
      .then(() => {
        if (another) {
          setLine('')
          input.current?.focus()
        } else onDone()
      })
      .finally(() => setBusy(false))
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      <div className="flex flex-wrap items-center gap-2">
        {projects && projects.length > 1 ? (
          <PickMenu
            label={`Project: ${project.name}`}
            value={project.id}
            options={projects.map((each) => ({ value: each.id, label: each.name, hint: each.key }))}
            onPick={(id) => setProject(projects.find((each) => each.id === id) ?? project)}
            className="flex h-8 cursor-pointer items-center gap-2 rounded-full px-2 text-[13px] text-(--ts-text-2) outline-none hover:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-(--ts-accent) data-[popup-open]:bg-white/[0.05]"
          >
            <span className="ts-nums rounded-md border border-(--ts-line) px-[7px] text-[12px] leading-5">
              {project.key}
            </span>
            {project.name}
          </PickMenu>
        ) : (
          <>
            <span className="ts-nums rounded-md border border-(--ts-line) px-[7px] text-[12px] leading-5 text-(--ts-text-2)">
              {project.key}
            </span>
            <span className="text-[13px] text-(--ts-text-2)">{project.name}</span>
          </>
        )}
        <span aria-hidden className="text-(--ts-text-3)">
          /
        </span>
        <fieldset className="flex items-center gap-1" aria-label="Type">
          {CREATE_TYPES.map((each) => (
            <label
              key={each}
              className={`flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13px] transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-(--ts-accent) ${
                type === each
                  ? 'bg-white/[0.08] text-(--ts-text)'
                  : 'text-(--ts-text-2) hover:bg-white/[0.04]'
              }`}
            >
              <input
                type="radio"
                name="type"
                value={each}
                checked={type === each}
                onChange={() => setType(each)}
                className="sr-only"
              />
              <TypeGlyph type={each} size={14} />
              {TYPE_NAMES[each]}
            </label>
          ))}
        </fieldset>
      </div>
      <input
        ref={input}
        // biome-ignore lint/a11y/noAutofocus: the line is what the dialog is for.
        autoFocus
        aria-label="Title"
        aria-describedby="create-hints"
        placeholder={'Toast cut off on small windows @sam !high thu'}
        value={line}
        onChange={(event) => setLine(event.target.value)}
        maxLength={300}
        autoComplete="off"
        className="h-12 w-full rounded-[14px] border border-(--ts-line) bg-(--ts-raised) px-4 text-[17px] text-(--ts-text) shadow-[inset_0_1px_2px_rgb(0_0_0/0.3)] outline-none placeholder:text-(--ts-text-3) focus-visible:border-(--ts-accent)/50"
      />
      <div className="flex min-h-7 flex-wrap items-center gap-2" aria-live="polite" data-create-chips>
        {parsed.assignee && (
          <span className={chip}>
            <Face userId={parsed.assignee.id} name={parsed.assignee.name} size={20} />
            {parsed.assignee.name}
          </span>
        )}
        {parsed.priority && (
          <span className={chip}>
            <PriorityMark priority={parsed.priority} size={20} />
            {PRIORITY_NAMES[parsed.priority]}
          </span>
        )}
        {parsed.dueOn && (
          <span className={`${chip} pl-2`}>
            <span className="grid text-(--ts-text-2)">
              <Icon icon={Calendar03Icon} size={14} />
            </span>
            Due {dueWords.format(new Date(`${parsed.dueOn}T00:00`))}
          </span>
        )}
        <span id="create-hints" className="ts-nums ml-auto text-[12px] leading-5 text-(--ts-text-3)">
          @ person · ! priority · a day at the end
        </span>
      </div>
      {note && <p className="-mt-1 text-[13px] leading-5 text-pretty text-(--ts-text-2)">{note}</p>}
      <div className="flex items-center gap-3 border-t border-(--ts-line) pt-4">
        {!note && (
          <label
            className={`mr-auto flex h-10 cursor-pointer items-center gap-2 text-[13px] text-(--ts-text-2)`}
          >
            <input
              type="checkbox"
              checked={another}
              onChange={(event) => setAnother(event.target.checked)}
              className="size-4 cursor-pointer accent-(--ts-accent)"
            />
            Create another
          </label>
        )}
        <button
          type="submit"
          disabled={!ready}
          className={`ml-auto flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full border bg-linear-to-b px-4 text-[13px] font-medium outline-none transition-[filter,scale,opacity] duration-150 hover:brightness-115 focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:scale-[0.97] disabled:cursor-default disabled:opacity-50 ${TYPE_TINT[type]}`}
        >
          Create {TYPE_NAMES[type].toLowerCase()}
          <kbd className="ts-nums grid h-6 place-items-center rounded-md border border-current/30 px-[7px] text-[11px] opacity-80">
            ↵
          </kbd>
        </button>
      </div>
    </form>
  )
}
