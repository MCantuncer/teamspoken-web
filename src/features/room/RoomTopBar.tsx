import { Menu01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { ReactNode } from 'react'
import { GlassButton } from '@/components/liquid-glass'
import { useShell } from '@/features/shell/shellContext'

type Props = {
  title: string
  subtitle?: ReactNode
  /** The screen's main control, centred between the name and the actions. */
  children?: ReactNode
  actions?: ReactNode
}

/** A full bar: the room's name at one end, its actions at the other, the main control between. One 40 px row. */
export function RoomTopBar({ title, subtitle, children, actions }: Props) {
  const { setNavOpen } = useShell()
  return (
    <header className="flex min-h-16 flex-wrap items-center gap-x-3 gap-y-2 rounded-3xl border border-white/10 bg-neutral-950/45 px-3 py-3 backdrop-blur-xl sm:px-4">
      <GlassButton aria-label="Open rooms" className="w-10 !px-0 md:hidden" onClick={() => setNavOpen(true)}>
        <HugeiconsIcon icon={Menu01Icon} />
      </GlassButton>
      <div className="min-w-0 flex-1 basis-40">
        <h2 className="truncate text-[17px] font-semibold tracking-tight">{title}</h2>
        {subtitle && <p className="truncate text-xs text-white/45">{subtitle}</p>}
      </div>
      {children && <div className="flex items-center gap-2">{children}</div>}
      {actions && <div className="flex flex-1 basis-40 items-center justify-end gap-2">{actions}</div>}
    </header>
  )
}
