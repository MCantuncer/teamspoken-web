import type { CSSProperties, ReactNode } from 'react'
import { colorWash } from '@/lib/wash'

type Props = {
  title: ReactNode
  description?: ReactNode
  /** Above the title: the channel's mark, say. */
  lead?: ReactNode
  /** A channel's colour: the canvas behind the panel takes its light. */
  color?: string
  children?: ReactNode
}

/** One plain panel in the middle of the canvas, for screens with one task. */
export function CenteredCard({ title, description, lead, color, children }: Props) {
  const wash = color ? colorWash(color) : null
  const style =
    wash && ({ '--ts-wash-l': wash.left, '--ts-wash-r': wash.right, '--ts-wash-y': '50%' } as CSSProperties)
  return (
    <main className="ts grid place-items-center overflow-y-auto p-4" style={style ?? undefined}>
      <section className="ts-panel flex w-full max-w-[380px] flex-col gap-4 rounded-[14px] p-6">
        {lead}
        <div className="flex flex-col gap-1">
          <h1 className="text-[20px] leading-7 font-medium">{title}</h1>
          {description && <p className="text-[13px] leading-5 text-(--ts-text-2)">{description}</p>}
        </div>
        {children}
      </section>
    </main>
  )
}

/** The app's one tinted button outside a call: accent, for the screen's single task. */
export const primaryButton = 'w-full bg-[#4FE3C1] !text-[13px] !font-medium text-[#0B0B0C]'
