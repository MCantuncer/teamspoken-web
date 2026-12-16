import { type FormEvent, useState } from 'react'
import {
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogMain,
  DialogTitle,
  fieldClass,
} from '@/components/Dialog'
import { GlassDialog } from '@/components/liquid-glass/glass-dialog'
import type { DialogController } from '@/lib/dialog'
import type { Project } from './api'

/** A key from a name: the first letters of its words, or its first three letters. */
export function keyFrom(name: string) {
  const words = name
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
  const letters = words.length > 1 ? words.map((word) => word[0]).join('') : (words[0] ?? '').slice(0, 3)
  return letters.replace(/^[0-9]+/, '').slice(0, 10)
}

const KEY = /^[A-Z][A-Z0-9]{1,9}$/

/**
 * New project, or Rename project: a name and its key (ATL), which names its items (ATL-142). The
 * key follows the name until it is typed in.
 */
export function ProjectDialog({
  controller,
  project,
  onSubmit,
}: {
  controller: DialogController
  project: Project | null
  onSubmit: (input: { name: string; key: string }) => void
}) {
  const [session, setSession] = useState(0)
  return (
    <GlassDialog controller={controller} onOpenChange={(open) => open && setSession((n) => n + 1)}>
      <DialogContent className="w-[min(26rem,calc(100%-2rem))]">
        <DialogTitle>{project ? 'Rename project' : 'New project'}</DialogTitle>
        <DialogDescription>
          {project
            ? 'A new key renames every item in it.'
            : 'Its key names its items, like ATL-1. Everyone in the channel can add items.'}
        </DialogDescription>
        <ProjectForm key={session} project={project} onSubmit={onSubmit} />
      </DialogContent>
    </GlassDialog>
  )
}

function ProjectForm({
  project,
  onSubmit,
}: {
  project: Project | null
  onSubmit: (input: { name: string; key: string }) => void
}) {
  const [name, setName] = useState(project?.name ?? '')
  const [key, setKey] = useState(project?.key ?? '')
  const [typedKey, setTypedKey] = useState(!!project)
  const shownKey = typedKey ? key : keyFrom(name)
  const valid = name.trim() && KEY.test(shownKey)
  const submit = (event: FormEvent) => {
    if (!valid) {
      event.preventDefault()
      return
    }
    onSubmit({ name: name.trim(), key: shownKey })
  }
  return (
    <form method="dialog" className="flex flex-col gap-4" onSubmit={submit}>
      <input
        // biome-ignore lint/a11y/noAutofocus: the name is what the dialog asks for.
        autoFocus
        aria-label="Project name"
        placeholder="Project name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        required
        maxLength={60}
        autoComplete="off"
        className={fieldClass}
      />
      <span className="flex items-center gap-3">
        <input
          aria-label="Key"
          aria-describedby="project-key-hint"
          placeholder="KEY"
          value={shownKey}
          onChange={(event) => {
            setTypedKey(true)
            setKey(
              event.target.value
                .toUpperCase()
                .replace(/[^A-Z0-9]/g, '')
                .slice(0, 10),
            )
          }}
          required
          autoComplete="off"
          className={`${fieldClass} tabular-nums !w-32 uppercase`}
        />
        <span id="project-key-hint" className="text-[13px] leading-5 text-(--ts-text-2)">
          {shownKey && KEY.test(shownKey)
            ? `Items read ${shownKey}-1, ${shownKey}-2…`
            : '2 to 10 letters or digits'}
        </span>
      </span>
      <DialogFooter>
        <DialogCancel>Cancel</DialogCancel>
        <DialogMain type="submit" disabled={!valid}>
          {project ? 'Save' : 'Create project'}
        </DialogMain>
      </DialogFooter>
    </form>
  )
}
