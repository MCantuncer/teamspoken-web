import { ArrowDown01Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import {
  Menu,
  MenuContent,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from '@ui-sdk/react/menu'
import { Icon } from '@/components/Icon'

export type StreamChoice<Value extends string> = { value: Value; name: string; about: string }

type Props<Value extends string> = {
  /** What is being chosen, in two words: the trigger's tooltip and the start of its name. */
  title: string
  value: Value
  choices: readonly StreamChoice<Value>[]
  onChange: (value: Value) => void
  /** The element in full screen, when the menu is opened there. */
  within?: HTMLElement | null
}

/**
 * A choice about the stream on the stage, beside its title: one quiet word that opens the few
 * choices there are, each with a line saying what it is for.
 */
export function StreamMenu<Value extends string>({ title, value, choices, onChange, within }: Props<Value>) {
  const current = choices.find((choice) => choice.value === value)
  return (
    <Menu>
      <MenuTrigger
        aria-label={`${title}: ${current?.name ?? ''}`}
        title={title}
        className="ts-row flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 text-(--ts-text-2) outline-none hover:bg-(--ts-raised) hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) data-[popup-open]:bg-(--ts-raised) data-[popup-open]:text-(--ts-text)"
      >
        <span>{current?.name}</span>
        <Icon icon={ArrowDown01Icon} size={14} />
      </MenuTrigger>
      <MenuContent
        container={within ?? undefined}
        side="bottom"
        align="end"
        sideOffset={4}
        className="ts-menu z-50 flex w-72 flex-col rounded-[12px] p-1 text-[13px] text-(--ts-text) outline-none"
      >
        <MenuRadioGroup
          value={value}
          onValueChange={(next) => {
            const choice = choices.find((each) => each.value === next)
            if (choice) onChange(choice.value)
          }}
        >
          {choices.map((choice) => (
            <MenuRadioItem
              key={choice.value}
              value={choice.value}
              label={choice.name}
              closeOnSelect
              data-row="56"
              className="flex h-14 cursor-pointer items-center gap-3 rounded-lg px-3 outline-none select-none data-[highlighted]:bg-white/[0.07]"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="leading-5">{choice.name}</span>
                <span className="leading-5 whitespace-nowrap text-(--ts-text-2)">{choice.about}</span>
              </span>
              <MenuItemIndicator className="grid size-4 shrink-0 place-items-center text-(--ts-accent)">
                <Icon icon={Tick02Icon} />
              </MenuItemIndicator>
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  )
}
