import { VolumeHighIcon, VolumeMute02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { Participant } from 'livekit-client'
import { useState } from 'react'
import { RangeSlider } from '@/components/liquid-glass/controls/RangeSlider'
import {
  GlassPopover,
  GlassPopoverContent,
  GlassPopoverDescription,
  GlassPopoverTitle,
  GlassPopoverTrigger,
} from '@/components/liquid-glass/glass-popover'
import { voice } from './session'

/** Per-person volume, remembered on this device. */
export function VolumePopover({ participant, name }: { participant: Participant; name: string }) {
  const [volume, setVolume] = useState(() => Math.round(voice.getVolume(participant.identity) * 100))
  const change = (value: number) => {
    setVolume(value)
    voice.setVolume(participant.identity, value / 100)
  }
  return (
    <GlassPopover>
      <GlassPopoverTrigger aria-label={`Volume for ${name}`} className="h-10 w-10 !px-0">
        <HugeiconsIcon icon={volume === 0 ? VolumeMute02Icon : VolumeHighIcon} />
      </GlassPopoverTrigger>
      <GlassPopoverContent className="w-72">
        <GlassPopoverTitle className="truncate">{name}</GlassPopoverTitle>
        <GlassPopoverDescription className="mb-3 text-white/60">
          Only you hear this change.
        </GlassPopoverDescription>
        <RangeSlider
          label="Volume"
          value={volume}
          onChange={change}
          min={0}
          max={100}
          color="#2ee6c3"
          theme="dark"
        />
      </GlassPopoverContent>
    </GlassPopover>
  )
}
