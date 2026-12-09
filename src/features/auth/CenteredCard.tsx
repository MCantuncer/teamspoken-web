import type { ReactNode } from 'react'
import {
  GlassDialog,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogTitle,
} from '@/components/liquid-glass/glass-dialog'

type Props = {
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
}

/** A pane of glass that stands alone in the middle of the page, for screens with one task. */
export function CenteredCard({ title, description, children }: Props) {
  return (
    <main className="h-dvh">
      <GlassDialog open dismissible={false} modal="trap-focus">
        <GlassDialogContent dim={0} className="w-[min(24rem,calc(100%-2rem))]">
          <div
            aria-hidden
            className="mb-1 flex items-center gap-2 text-xs font-semibold tracking-[0.2em] text-white/55 uppercase"
          >
            <span className="size-2 rounded-full bg-accent shadow-[0_0_12px_2px_rgb(46_230_195/0.6)]" />
            TeamSpoken
          </div>
          <GlassDialogTitle>{title}</GlassDialogTitle>
          {description && <GlassDialogDescription>{description}</GlassDialogDescription>}
          {children}
        </GlassDialogContent>
      </GlassDialog>
    </main>
  )
}
