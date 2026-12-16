import { MoreHorizontalIcon } from '@hugeicons/core-free-icons'
import type { IconSvgElement } from '@hugeicons/react'
import {
  Menu,
  MenuContent,
  MenuContextTrigger,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from '@ui-sdk/react/menu'
import type { ReactNode } from 'react'
import { Icon } from './Icon'

export type MenuAction = {
  label: string
  icon: IconSvgElement
  onSelect: () => void
}

/** No leading, trailing or doubled separators. */
function tidy(actions: (MenuAction | null)[]) {
  const items = actions.filter((action, index) => action || (index > 0 && actions[index - 1]))
  while (items.length && !items.at(-1)) items.pop()
  return items
}

export const menuContentClass =
  'ts-menu z-50 flex min-w-48 flex-col rounded-[12px] p-1 text-[13px] text-(--ts-text) outline-none'

export const menuItemClass =
  'flex h-10 cursor-pointer items-center gap-2 rounded-lg px-3 text-(--ts-text) outline-none select-none data-[highlighted]:bg-white/[0.07] [&_svg]:text-(--ts-text-2)'

/** The rows of a menu: one per action, `null` a separator. */
export function ActionItems({ items }: { items: (MenuAction | null)[] }) {
  return items.map((action, index) =>
    action ? (
      <MenuItem key={action.label} onSelect={action.onSelect} data-row className={menuItemClass}>
        <Icon icon={action.icon} />
        {action.label}
      </MenuItem>
    ) : (
      // biome-ignore lint/suspicious/noArrayIndexKey: separators have no identity of their own.
      <MenuSeparator key={`separator-${index}`} className="mx-3 my-1 h-px bg-white/[0.07]" />
    ),
  )
}

/**
 * A "…" menu of plain actions on a raised surface (elevation 2). Panels and their menus are plain;
 * glass is kept for the call controls. `null` draws a separator. UI SDK owns the behaviour
 * (focus, arrow keys, Escape, the outside press, ARIA).
 */
export function MoreMenu({
  label,
  actions,
  className = '',
}: {
  label: string
  actions: (MenuAction | null)[]
  className?: string
}) {
  const items = tidy(actions)
  if (!items.some(Boolean)) return null
  return (
    <Menu>
      <MenuTrigger
        aria-label={label}
        title={label}
        className={`ts-row grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg text-(--ts-text-2) outline-none hover:bg-(--ts-raised) hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset data-[popup-open]:bg-(--ts-raised) data-[popup-open]:text-(--ts-text) ${className}`}
      >
        <Icon icon={MoreHorizontalIcon} />
      </MenuTrigger>
      <MenuContent side="bottom" align="end" sideOffset={4} className={menuContentClass}>
        <ActionItems items={items} />
      </MenuContent>
    </Menu>
  )
}

/**
 * The same actions as a "…" menu, on a right-click anywhere in `children` (a long press on a touch
 * screen, Shift+F10 from the keyboard). The menu opens at the pointer. With no actions the area is
 * left alone, so the browser's own menu shows. The area carries `data-open` while its menu shows,
 * for the row to stay lit.
 */
export function ContextMenu({
  actions,
  children,
  className,
}: {
  actions: (MenuAction | null)[]
  children: ReactNode
  className?: string
}) {
  const items = tidy(actions)
  const empty = !items.some(Boolean)
  return (
    <Menu>
      <MenuContextTrigger disabled={empty} className={className}>
        {children}
      </MenuContextTrigger>
      {!empty && (
        <MenuContent side="bottom" align="start" className={menuContentClass}>
          <ActionItems items={items} />
        </MenuContent>
      )}
    </Menu>
  )
}
