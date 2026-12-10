import type { ReactNode } from 'react'

/** A plain panel (elevation 1). Glass is for controls only. */
export function Panel({
  children,
  className = '',
  label,
  as: Tag = 'section',
  name,
}: {
  children: ReactNode
  className?: string
  label?: string
  as?: 'section' | 'aside' | 'nav' | 'div'
  /** Names the panel for the layout audit (`data-panel`). */
  name?: string
}) {
  return (
    <Tag
      aria-label={label}
      data-panel={name}
      className={`ts-panel flex min-h-0 flex-col rounded-[14px] p-4 ${className}`}
    >
      {children}
    </Tag>
  )
}

export function LiveDot() {
  return <span aria-hidden className="ts-live" />
}

/**
 * A highlighted row (rooms, Add room, menu items): 40 px, 12 px of padding inside its highlight.
 * In a panel the highlight bleeds 12 px into the 16 px gutter on both sides (`rowList`), so the
 * text stays on the panel's content line and the highlight sits 4 px inside the panel's edge, as
 * in a menu. The focus ring is drawn inside, so a scroller never cuts it.
 */
export const rowClass =
  'ts-row flex h-10 w-full items-center gap-2 rounded-lg px-3 outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset'

/** The scroller that holds `rowClass` rows: it reaches 12 px into the panel's gutter on each side. */
export const rowList = '-mx-3 min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]'
