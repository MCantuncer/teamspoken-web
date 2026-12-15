import type { CSSProperties, ReactNode } from 'react'
import { colorWash, type Wash } from '@/lib/wash'

type Props = {
  title: ReactNode
  description?: ReactNode
  /** Above the title: the channel's mark, say. */
  lead?: ReactNode
  /** A channel's colour: the canvas behind the panel takes its light. */
  color?: string
  /** The canvas's light, as it is now; crossfades when it changes. Wins over `color`. */
  wash?: Wash
  /** Beside the panel on wide screens, above it on narrow ones: the login page's room. */
  beside?: ReactNode
  children?: ReactNode
}

/** One plain panel in the middle of the canvas, for screens with one task. */
export function CenteredCard({ title, description, lead, color, wash: light, beside, children }: Props) {
  const wash = light ?? (color ? colorWash(color) : null)
  const style =
    wash && ({ '--ts-wash-l': wash.left, '--ts-wash-r': wash.right, '--ts-wash-y': '50%' } as CSSProperties)
  const panel = (
    <section className="ts-panel flex w-full max-w-[380px] flex-col gap-4 rounded-[14px] p-6">
      {lead}
      <div className="flex flex-col gap-1">
        <h1 className="text-[20px] leading-7 font-medium">{title}</h1>
        {description && <p className="text-[13px] leading-5 text-(--ts-text-2)">{description}</p>}
      </div>
      {children}
    </section>
  )
  return (
    <main className="ts grid place-items-center overflow-y-auto p-4" style={style ?? undefined}>
      {beside ? (
        <div className="flex w-full flex-col items-center gap-4 min-[960px]:w-auto min-[960px]:flex-row min-[960px]:gap-16">
          {beside}
          {panel}
        </div>
      ) : (
        panel
      )}
    </main>
  )
}

/** The app's one tinted button outside a call: accent, for the screen's single task. */
export const primaryButton = 'w-full bg-(--ts-accent) !text-[13px] !font-medium text-[#0B0B0C]'

/** A link inside a sentence on these cards: quiet until hovered, underlined so it reads as one. */
export const inlineLink =
  'rounded-sm text-(--ts-text-2) underline decoration-(--ts-line) underline-offset-4 outline-none hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent)'

/**
 * A link or button that stands alone as quiet text (Forgot password?, Back to log in): a full
 * 32 px target whose padding the negative margin hides, so its words still line up with the card.
 */
export const textAction =
  '-mx-2 inline-flex h-8 items-center self-start rounded-full px-2 text-[13px] text-(--ts-text-2) outline-none transition-[background-color,color,scale] duration-150 hover:bg-white/8 hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:scale-[0.97] disabled:opacity-40 motion-reduce:active:scale-100'

/** The one line under a form that says what is wrong. */
export function FormProblem({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="text-[13px] leading-5 text-(--ts-text-2)">
      {children}
    </p>
  )
}
