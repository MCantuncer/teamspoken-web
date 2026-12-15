import { Children, type ComponentProps, type ReactNode } from 'react'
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

/** 4 px under the title (the kit's -10 px leaves 6, off the spacing scale). */
export function DialogDescription(props: ComponentProps<typeof GlassDialogDescription>) {
  return (
    <GlassDialogDescription
      {...props}
      className={`!-mt-3 !text-[13px] !leading-5 text-(--ts-text-2) !opacity-100 ${props.className ?? ''}`}
    />
  )
}

/**
 * The pane, in the app's own dark rather than the kit's black, and more opaque and frosted than
 * the kit's default so the stage behind (portraits, the accent button) does not read through the
 * text. On the app's spacing scale: the content 24 px in from the edge, the answers 16 px from the
 * sides and the bottom, and corners of 20 + 16 = 36 px so the pane's curve runs with the 40 px
 * answers' curve (the kit's 22 / 14 / 38 are Apple's alert).
 */
export function DialogContent(props: ComponentProps<typeof GlassDialogContent>) {
  return (
    <GlassDialogContent
      tint={0.94}
      blur={24}
      {...props}
      className={`!rounded-[36px] !px-6 !pt-6 !pb-4 [--glass-tint:#17171a] ${props.className ?? ''}`}
    />
  )
}

/**
 * The answers' row: 8 px further from the content than the content's own 16 px gaps. Two answers
 * share the row; one alone (Done, Close) stands centred at its own width, never stretched across.
 */
export function DialogFooter(props: ComponentProps<typeof GlassDialogFooter>) {
  const alone = Children.toArray(props.children).length === 1
  return (
    <GlassDialogFooter
      {...props}
      className={`!mt-2 ${alone ? 'justify-center [&>*]:!grow-0 [&>*]:!basis-auto [&>*]:min-w-32 [&>*]:!px-8' : ''} ${props.className ?? ''}`}
    />
  )
}

const answer = '!h-10 !text-[13px] !font-medium'
export const mainAnswer = `${answer} !bg-(--ts-text) !text-(--ts-bg) hover:!brightness-90`

export function DialogMain(props: ComponentProps<typeof GlassDialogClose>) {
  return <GlassDialogClose {...props} variant="solid" className={`${mainAnswer} ${props.className ?? ''}`} />
}

export function DialogCancel(props: ComponentProps<typeof GlassDialogClose>) {
  return <GlassDialogClose {...props} className={`${answer} ${props.className ?? ''}`} />
}

/**
 * A button inside a dialog's list (Change key, Show names): solid and quiet, the account fields'
 * Save. Not the kit's glass, which bends whatever is behind the dialog into its face.
 */
export const listButton =
  'h-10 shrink-0 cursor-pointer rounded-full bg-white/10 px-4 text-[13px] font-medium text-(--ts-text) outline-none transition-[background-color,scale] duration-150 hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:scale-[0.97]'

/** A one-line field: a 40 px capsule, the shape of the buttons it always sits with. */
export const fieldClass =
  'ts-input h-10 w-full rounded-full border border-(--ts-line) bg-(--ts-raised) px-4 text-[15px] text-(--ts-text) shadow-[inset_0_1px_2px_rgb(0_0_0/0.3)] placeholder:text-(--ts-text-3)'

export type Confirm = ReturnType<typeof createConfirm>

type ConfirmProps = {
  controller: Confirm['controller']
  title: ReactNode
  description: ReactNode
  confirmLabel: string
  /** The answer that leaves things as they are; Cancel unless the question needs its own word. */
  cancelLabel?: string
}

/** A question that must be answered ("Remove Sam?"), for `createConfirm()`. */
export function ConfirmDialog({
  controller,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
}: ConfirmProps) {
  return (
    <GlassDialog alert controller={controller}>
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        <DialogFooter>
          <DialogCancel>{cancelLabel}</DialogCancel>
          <DialogMain value="confirm">{confirmLabel}</DialogMain>
        </DialogFooter>
      </DialogContent>
    </GlassDialog>
  )
}
