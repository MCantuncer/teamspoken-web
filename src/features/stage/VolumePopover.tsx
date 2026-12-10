import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from '@ui-sdk/react/popover'
import { type ReactNode, useState } from 'react'
import { RangeSlider } from '@/components/liquid-glass/controls/RangeSlider'
import { voice } from '@/features/voice/session'

/**
 * Per-person volume, remembered on this device. The person's chip is the trigger; the popover is
 * a plain raised surface (glass is for the call controls).
 */
export function VolumePopover({
  userId,
  name,
  children,
  shape = 'rounded-full',
}: {
  userId: string
  name: string
  children: ReactNode
  /** The trigger's corners: a pill around a chip, a soft square around a portrait. */
  shape?: string
}) {
  const [volume, setVolume] = useState(() => Math.round(voice.getVolume(userId) * 100))
  const change = (value: number) => {
    setVolume(value)
    voice.setVolume(userId, value / 100)
  }
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`Volume for ${name}, ${volume}%`}
        className={`${shape} outline-none hover:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-(--ts-accent)`}
      >
        {children}
      </PopoverTrigger>
      <PopoverContent
        side="top"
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
          max={200}
          color="#4FE3C1"
          theme="dark"
          size="sm"
        />
      </PopoverContent>
    </Popover>
  )
}
