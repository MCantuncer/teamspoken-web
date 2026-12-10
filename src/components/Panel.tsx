import type { ReactNode } from 'react'

/** A plain panel (elevation 1). Glass is for controls only. */
export function Panel({
  children,
  className = '',
  label,
  as: Tag = 'section',
}: {
  children: ReactNode
  className?: string
  label?: string
  as?: 'section' | 'aside' | 'nav' | 'div'
}) {
  return (
    <Tag aria-label={label} className={`ts-panel flex min-h-0 flex-col rounded-[14px] p-4 ${className}`}>
      {children}
    </Tag>
  )
}

export function LiveDot() {
  return <span aria-hidden className="ts-live" />
}

/** The focus ring every plain control shares. */
export const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent)'
