import { MoreHorizontalIcon } from '@hugeicons/core-free-icons'
import type { IconSvgElement } from '@hugeicons/react'
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@ui-sdk/react/menu'
import { Icon } from './Icon'

export type MenuAction = {
  label: string
  icon: IconSvgElement
  onSelect: () => void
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
  // No leading, trailing or doubled separators.
  const items = actions.filter((action, index) => action || (index > 0 && actions[index - 1]))
  while (items.length && !items.at(-1)) items.pop()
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
      <MenuContent
        side="bottom"
        align="end"
        sideOffset={4}
        className="ts-menu z-50 flex min-w-48 flex-col rounded-[12px] p-1 text-[13px] text-(--ts-text) outline-none"
      >
        {items.map((action, index) =>
          action ? (
            <MenuItem
              key={action.label}
              onSelect={action.onSelect}
              data-row
              className="flex h-10 cursor-pointer items-center gap-2 rounded-lg px-3 text-(--ts-text) outline-none select-none data-[highlighted]:bg-white/[0.07] [&_svg]:text-(--ts-text-2)"
            >
              <Icon icon={action.icon} />
              {action.label}
            </MenuItem>
          ) : (
            // biome-ignore lint/suspicious/noArrayIndexKey: separators have no identity of their own.
            <MenuSeparator key={`separator-${index}`} className="mx-3 my-1 h-px bg-white/[0.07]" />
          ),
        )}
      </MenuContent>
    </Menu>
  )
}
