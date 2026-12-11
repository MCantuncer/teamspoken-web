import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from '@ui-sdk/react/popover'
import { type ReactNode, useState } from 'react'
import { RangeSlider } from '@/components/liquid-glass/controls/RangeSlider'
import { useTheme } from '@/features/theme/useTheme'
import { voice } from '@/features/voice/session'

type Props = {
  userId: string
  /** The popover's title: the person, or their screen. */
  name: string
  /** The sound of their shared screen instead of their voice. */
  stream?: boolean
  /** The trigger's content. A function gets the volume (0 to 100), to draw it. */
  children: ReactNode | ((volume: number) => ReactNode)
  /** The trigger's corners: a pill around a chip, a soft square around a portrait. */
  shape?: string
  /** The trigger's own look, in place of the quiet highlight a chip gets. */
  className?: string
  /** Where the popup is put in the page: the element in full screen, so it shows there. */
  within?: HTMLElement | null
}

/**
 * Per-person volume, remembered on this device: a person's voice (their chip is the trigger) or
 * the sound of their shared screen (the speaker above the stream). The popover is a plain raised
 * surface (glass is for the call controls).
 */
export function VolumePopover({
  userId,
  name,
  stream = false,
  children,
  shape = 'rounded-full',
  className = 'hover:bg-white/[0.04]',
  within,
}: Props) {
  const { accent } = useTheme()
  const [volume, setVolume] = useState(() =>
    Math.round((stream ? voice.getStreamVolume(userId) : voice.getVolume(userId)) * 100),
  )
  const change = (value: number) => {
    setVolume(value)
    if (stream) voice.setStreamVolume(userId, value / 100)
    else voice.setVolume(userId, value / 100)
  }
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`Volume ${stream ? 'of' : 'for'} ${name}, ${volume}%`}
        title={stream ? 'Stream volume' : undefined}
        className={`${shape} outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent) ${className}`}
      >
        {typeof children === 'function' ? children(volume) : children}
      </PopoverTrigger>
      <PopoverContent
        container={within ?? undefined}
        side={stream ? 'bottom' : 'top'}
        align={stream ? 'end' : 'center'}
        sideOffset={8}
        className="ts-panel z-50 flex w-64 flex-col gap-3 rounded-[14px] !bg-(--ts-raised) p-4 text-(--ts-text) outline-none"
      >
        <div>
          <PopoverTitle className="text-[15px] font-medium">{name}</PopoverTitle>
          <PopoverDescription className="text-[13px] text-(--ts-text-2)">
            Only you hear this change.
          </PopoverDescription>
        </div>
        <RangeSlider
          label="Volume"
          value={volume}
          onChange={change}
          min={0}
          max={100}
          color={accent}
          theme="dark"
          size="sm"
        />
      </PopoverContent>
    </Popover>
  )
}
