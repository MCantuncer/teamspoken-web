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

/** The answers' row: 8 px further from the content than the content's own 16 px gaps. */
export function DialogFooter(props: ComponentProps<typeof GlassDialogFooter>) {
  return <GlassDialogFooter {...props} className={`!mt-2 ${props.className ?? ''}`} />
}

const answer = '!h-10 !text-[13px] !font-medium'
export const mainAnswer = `${answer} !bg-(--ts-text) !text-(--ts-bg) hover:!brightness-90`

export function DialogMain(props: ComponentProps<typeof GlassDialogClose>) {
  return <GlassDialogClose {...props} variant="solid" className={`${mainAnswer} ${props.className ?? ''}`} />
}

export function DialogCancel(props: ComponentProps<typeof GlassDialogClose>) {
  return <GlassDialogClose {...props} className={`${answer} ${props.className ?? ''}`} />
}

/** A one-line field: a 40 px capsule, the shape of the buttons it always sits with. */
export const fieldClass =
  'ts-input h-10 w-full rounded-full border border-(--ts-line) bg-(--ts-raised) px-4 text-[15px] text-(--ts-text) shadow-[inset_0_1px_2px_rgb(0_0_0/0.3)] placeholder:text-(--ts-text-3)'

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
        <DialogFooter>
          <DialogCancel>Cancel</DialogCancel>
          <DialogMain value="confirm">{confirmLabel}</DialogMain>
        </DialogFooter>
      </DialogContent>
    </GlassDialog>
  )
}
