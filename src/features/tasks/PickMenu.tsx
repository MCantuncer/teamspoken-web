import { Tick02Icon } from '@hugeicons/core-free-icons'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@ui-sdk/react/menu'
import type { ReactNode } from 'react'
import { Icon } from '@/components/Icon'

export type PickOption<T extends string> = {
  value: T
  label: string
  mark?: ReactNode
  hint?: string
  /** The hint is a warning (amber), like a limit about to be passed. */
  warn?: boolean
}

/**
 * A button that opens a short list to pick one from (a status, a priority, a person). The picked
 * one has a check. UI SDK owns the behaviour: arrows, Enter, Escape, the outside press.
 */
export function PickMenu<T extends string>({
  label,
  value,
  options,
  onPick,
  className,
  children,
  align = 'start',
  side = 'bottom',
  heading,
  pick,
}: {
  /** Names the button for people who cannot see it. */
  label: string
  value: T | null
  options: PickOption<T>[]
  onPick: (value: T) => void
  className: string
  children: ReactNode
  align?: 'start' | 'end'
  side?: 'top' | 'bottom'
  /** A quiet line above the choices, like "Move 3 items to". */
  heading?: string
  /** Marks the button (data-pick) so a letter key can open it. */
  pick?: string
}) {
  return (
    <Menu>
      <MenuTrigger aria-label={label} className={className} data-pick={pick}>
        {children}
      </MenuTrigger>
      <MenuContent
        side={side}
        align={align}
        sideOffset={4}
        className="ts-menu z-50 flex max-h-80 min-w-52 flex-col overflow-y-auto rounded-[12px] p-1 text-[13px] text-(--ts-text) outline-none"
      >
        {heading && <p className="px-3 pt-1.5 pb-1 text-[12px] leading-5 text-(--ts-text-3)">{heading}</p>}
        {options.map((option) => (
          <MenuItem
            key={option.value}
            data-row
            onSelect={() => onPick(option.value)}
            className="flex h-10 shrink-0 cursor-pointer items-center gap-2.5 rounded-lg px-3 text-(--ts-text) outline-none select-none data-[highlighted]:bg-white/[0.07]"
          >
            {option.mark}
            <span className="min-w-0 flex-1 truncate">{option.label}</span>
            {option.hint && (
              <span className={`text-[12px] ${option.warn ? 'text-[#f5c26b]' : 'text-(--ts-text-3)'}`}>
                {option.hint}
              </span>
            )}
            <span className={`grid w-4 text-(--ts-accent) ${option.value === value ? '' : 'invisible'}`}>
              <Icon icon={Tick02Icon} size={14} />
            </span>
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  )
}
