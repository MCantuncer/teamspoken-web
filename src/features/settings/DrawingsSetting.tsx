import { Switch } from '@/components/liquid-glass/controls/Switch'
import { useTheme } from '@/features/theme/useTheme'
import { updateSettings, useSettings } from './settingsStore'

/**
 * Drawing on shared screens, for this device: on, I see what people draw and have a pen of my
 * own beside the stream; off, neither. Other people's screens are as they were either way.
 */
export function DrawingsSetting() {
  const { accent } = useTheme()
  const { drawings } = useSettings()
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the kit's Switch renders a button[role=switch] inside, which this label names.
    <label className="flex min-h-10 cursor-pointer items-center justify-between gap-4">
      <span className="flex flex-col">
        <span className="text-[15px] leading-5 text-(--ts-text)">Drawings on shared screens</span>
        <span className="text-[13px] leading-5 text-pretty text-(--ts-text-2)">
          See what people draw on a screen, and draw on it yourself.
        </span>
      </span>
      <Switch
        label=""
        checked={drawings}
        onChange={(checked) => updateSettings({ drawings: checked })}
        color={accent}
        theme="dark"
      />
    </label>
  )
}
