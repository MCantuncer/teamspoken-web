import type { ReactNode } from 'react'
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
import type { Scope } from './api'

export const createScopeAsk = () => createAlertDialogController<unknown, Scope>()
export type ScopeAsk = ReturnType<typeof createScopeAsk>

const choice =
  'flex h-10 w-full shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/10 px-4 text-[13px] font-medium text-(--ts-text) outline-none transition-[background-color,scale] duration-150 hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:scale-[0.97]'

/**
 * For a repeating meeting: does a change (or a cancel) reach this meeting alone, or this one and
 * the later ones? Back keeps everything as it was.
 */
export function ScopeDialog({
  controller,
  title,
  description,
  following,
}: {
  controller: ScopeAsk
  title: ReactNode
  description: ReactNode
  /** The second answer's words: "This and following meetings". */
  following: string
}) {
  return (
    <GlassDialog alert controller={controller}>
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        <div className="mt-4 flex flex-col gap-2" data-scope-choices>
          <GlassDialogClose value="one" className={choice}>
            This meeting
          </GlassDialogClose>
          <GlassDialogClose value="following" className={choice}>
            {following}
          </GlassDialogClose>
        </div>
        <DialogFooter>
          <DialogCancel>Back</DialogCancel>
        </DialogFooter>
      </DialogContent>
    </GlassDialog>
  )
}

/** Asks, and resolves with the scope picked, or null for Back (or Escape). */
export async function askScope(controller: ScopeAsk): Promise<Scope | null> {
  const result = await controller.open()
  return result.returnValue === 'one' || result.returnValue === 'following' ? result.returnValue : null
}
