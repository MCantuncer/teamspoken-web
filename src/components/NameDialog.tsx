import { type FormEvent, useState } from 'react'
import { GlassDialog } from '@/components/liquid-glass/glass-dialog'
import type { DialogController } from '@/lib/dialog'
import {
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogMain,
  DialogTitle,
  fieldClass,
} from './Dialog'

type Props = {
  controller: DialogController
  title: string
  description: string
  label: string
  submitLabel: string
  initial?: string
  maxLength?: number
  /** Called with the trimmed name, when it is not empty and has changed. */
  onSubmit: (name: string) => void
}

/** Names something: a new room or channel, or a new name for one. */
export function NameDialog({
  controller,
  title,
  description,
  label,
  submitLabel,
  initial = '',
  maxLength = 50,
  onSubmit,
}: Props) {
  // A fresh form each time it opens, so the field starts from the current name.
  const [key, setKey] = useState(0)
  const submit = (event: FormEvent<HTMLFormElement>) => {
    const name = String(new FormData(event.currentTarget).get('name') ?? '').trim()
    if (name && name !== initial) onSubmit(name)
  }
  return (
    <GlassDialog controller={controller} onOpenChange={(open) => open && setKey((k) => k + 1)}>
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        <form key={key} method="dialog" className="flex flex-col gap-4" onSubmit={submit}>
          <input
            name="name"
            aria-label={label}
            placeholder={label}
            defaultValue={initial}
            required
            maxLength={maxLength}
            autoComplete="off"
            className={fieldClass}
          />
          <DialogFooter>
            <DialogCancel>Cancel</DialogCancel>
            <DialogMain type="submit">{submitLabel}</DialogMain>
          </DialogFooter>
        </form>
      </DialogContent>
    </GlassDialog>
  )
}
