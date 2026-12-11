import { GlassDialog, GlassDialogClose } from '@/components/liquid-glass/glass-dialog'
import type { DialogController } from '@/lib/dialog'
import { DialogCancel, DialogContent, DialogDescription, DialogFooter, DialogTitle } from './Dialog'

export type Choice = { label: string; onChoose: () => void }

/** One question, a few answers stacked full width ("10 minutes", "1 hour", "1 day"), and Cancel. */
export function ChoiceDialog({
  controller,
  title,
  description,
  choices,
}: {
  controller: DialogController
  title: string
  description: string
  choices: Choice[]
}) {
  return (
    <GlassDialog controller={controller}>
      <DialogContent data-choice>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        <div className="flex flex-col gap-2">
          {choices.map((choice) => (
            <GlassDialogClose
              key={choice.label}
              onClick={choice.onChoose}
              className="!h-10 !w-full !text-[13px] !font-medium"
            >
              {choice.label}
            </GlassDialogClose>
          ))}
        </div>
        <DialogFooter>
          <DialogCancel>Cancel</DialogCancel>
        </DialogFooter>
      </DialogContent>
    </GlassDialog>
  )
}
