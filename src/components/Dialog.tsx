import type { ComponentProps, ReactNode } from 'react'
import {
  type createConfirm,
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from '@/components/liquid-glass/glass-dialog'

/**
 * The app's dialogs: the kit's glass pane, in the app's type (15 / 13 px, weights 400 / 500)
 * and with its main answer in neutral white instead of a second accent colour.
 */
export function DialogTitle(props: ComponentProps<typeof GlassDialogTitle>) {
  return (
    <GlassDialogTitle
      {...props}
      className={`!text-[15px] !leading-5 !font-medium ${props.className ?? ''}`}
    />
  )
}

export function DialogDescription(props: ComponentProps<typeof GlassDialogDescription>) {
  return (
    <GlassDialogDescription
      {...props}
      className={`!text-[13px] !leading-5 text-(--ts-text-2) !opacity-100 ${props.className ?? ''}`}
    />
  )
}

/**
 * The pane, a little more opaque and frosted than the kit's default so the busy stage behind
 * does not read through the text.
 */
export function DialogContent(props: ComponentProps<typeof GlassDialogContent>) {
  return <GlassDialogContent tint={0.82} blur={18} {...props} />
}

const answer = '!h-10 !text-[13px] !font-medium'
export const mainAnswer = `${answer} !bg-(--ts-text) !text-(--ts-bg) hover:!brightness-90`

export function DialogMain(props: ComponentProps<typeof GlassDialogClose>) {
  return <GlassDialogClose {...props} variant="solid" className={`${mainAnswer} ${props.className ?? ''}`} />
}

export function DialogCancel(props: ComponentProps<typeof GlassDialogClose>) {
  return <GlassDialogClose {...props} className={`${answer} ${props.className ?? ''}`} />
}

/** A plain field on the pane: 40 px, the app's input look. */
export const fieldClass =
  'ts-input h-10 w-full rounded-lg border border-(--ts-line) bg-(--ts-raised) px-3 text-[15px] text-(--ts-text) shadow-[inset_0_1px_2px_rgb(0_0_0/0.3)] placeholder:text-(--ts-text-3)'

export type Confirm = ReturnType<typeof createConfirm>

type ConfirmProps = {
  controller: Confirm['controller']
  title: ReactNode
  description: ReactNode
  confirmLabel: string
}

/** A question that must be answered ("Remove Sam?"), for `createConfirm()`. */
export function ConfirmDialog({ controller, title, description, confirmLabel }: ConfirmProps) {
  return (
    <GlassDialog alert controller={controller}>
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        <GlassDialogFooter>
          <DialogCancel>Cancel</DialogCancel>
          <DialogMain value="confirm">{confirmLabel}</DialogMain>
        </GlassDialogFooter>
      </DialogContent>
    </GlassDialog>
  )
}
