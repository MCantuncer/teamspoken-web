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
import { isScreenMode, SCREEN_MODES, type ScreenMode } from '@/features/voice/screenShare'
import { voice } from '@/features/voice/session'
import { useVoice } from '@/features/voice/useVoice'

const COPY: Record<ScreenMode, { name: string; about: string }> = {
  smooth: { name: 'Smooth', about: 'Games and video, up to 60 fps' },
  crisp: { name: 'Crisp', about: 'Text and code, sharper at 15 fps' },
}

/**
 * How my screen is sent, above my own stream: one quiet word that opens the two choices. The
 * change applies to the live share at once (nobody watching sees a break) and is remembered.
 */
export function ScreenModeMenu({ within }: { within?: HTMLElement | null }) {
  const { screenMode } = useVoice()
  return (
    <Menu>
      <MenuTrigger
        aria-label={`Stream mode: ${COPY[screenMode].name}`}
        title="Stream mode"
        className="ts-row flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 text-(--ts-text-2) outline-none hover:bg-(--ts-raised) hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) data-[popup-open]:bg-(--ts-raised) data-[popup-open]:text-(--ts-text)"
      >
        <span>{COPY[screenMode].name}</span>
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
          value={screenMode}
          onValueChange={(value) => {
            if (isScreenMode(value)) voice.setScreenMode(value)
          }}
        >
          {SCREEN_MODES.map((mode) => (
            <MenuRadioItem
              key={mode}
              value={mode}
              label={COPY[mode].name}
              closeOnSelect
              data-row="56"
              className="flex h-14 cursor-pointer items-center gap-3 rounded-lg px-3 outline-none select-none data-[highlighted]:bg-white/[0.07]"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="leading-5">{COPY[mode].name}</span>
                <span className="leading-5 whitespace-nowrap text-(--ts-text-2)">{COPY[mode].about}</span>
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
