import { Popover, PopoverContent, PopoverTrigger } from '@ui-sdk/react/popover'
import type { ReactNode } from 'react'
import { Icon } from '@/components/Icon'
import { useVolume, VolumeSlider, volumeIcon } from './volume'

type Props = {
  userId: string
  name: string
  /** The trigger's content: the person's chip or portrait. */
  children: ReactNode
  /** The trigger's corners: a pill around a chip, a soft square around a portrait. */
  shape?: string
}

/**
 * How loud one person's voice is for me, remembered on this device. Their chip or portrait is the
 * trigger, and what opens is one line: a speaker that silences them and brings them back, the
 * slider, and the level. No title and no card: the person it belongs to is right under it.
 * (The sound of a shared screen has the same parts, unfolded beside its title: StreamVolume.tsx.)
 */
export function VolumePopover({ userId, name, children, shape = 'rounded-full' }: Props) {
  const { volume, set, toggle } = useVolume(userId, false)
  const muted = volume === 0
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`Volume for ${name}, ${volume}%`}
        className={`${shape} outline-none hover:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-(--ts-accent)`}
      >
        {children}
      </PopoverTrigger>
      <PopoverContent
        aria-label={`Volume for ${name}, for you alone`}
        side="top"
        align="center"
        sideOffset={8}
        className="ts-menu z-50 flex h-12 items-center rounded-full pr-4 pl-2 text-(--ts-text) outline-none"
      >
        <button
          type="button"
          aria-label={muted ? `Unmute ${name}` : `Mute ${name}`}
          aria-pressed={muted}
          title={muted ? 'Unmute' : 'Mute'}
          onClick={toggle}
          className="ts-row grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-(--ts-text-2) outline-none hover:bg-white/[0.07] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent)"
        >
          <Icon icon={volumeIcon(volume)} />
        </button>
        <span className="ml-2 block w-40">
          <VolumeSlider label={`Volume for ${name}`} value={volume} onChange={set} />
        </span>
        <span aria-hidden="true" className="ts-mono ml-3 w-7 text-right text-(--ts-text-2)">
          {volume}
        </span>
      </PopoverContent>
    </Popover>
  )
}
