import { useState } from 'react'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import { notificationState, turnOnNotifications } from '@/features/alerts/alerts'
import { play } from '@/features/alerts/sounds'
import { useTheme } from '@/features/theme/useTheme'
import { updateSettings, useSettings } from './settingsStore'

/**
 * Sounds and desktop notifications, for this device. Turning sounds on plays one, so the switch
 * says what it does. Notifications need the browser's leave: when it was refused there, the line
 * under the switch says where to change that, since the app cannot ask twice.
 */
export function AlertsSetting() {
  const { accent } = useTheme()
  const { sounds, notifications } = useSettings()
  const [state, setState] = useState(notificationState)
  const on = notifications && state === 'granted'
  return (
    <div className="flex flex-col gap-4">
      {/* biome-ignore lint/a11y/noLabelWithoutControl: the kit's Switch renders a button[role=switch] inside, which this label names. */}
      <label className="flex min-h-10 cursor-pointer items-center justify-between gap-4">
        <span className="flex flex-col">
          <span className="text-[15px] leading-5 text-(--ts-text)">Sounds</span>
          <span className="text-[13px] leading-5 text-pretty text-(--ts-text-2)">
            A soft sound when someone joins or leaves your call, writes, or mentions you.
          </span>
        </span>
        <Switch
          label=""
          checked={sounds}
          onChange={(checked) => {
            updateSettings({ sounds: checked })
            if (checked) play('join')
          }}
          color={accent}
          theme="dark"
        />
      </label>
      {state !== 'unsupported' && (
        // biome-ignore lint/a11y/noLabelWithoutControl: as above.
        <label className="flex min-h-10 cursor-pointer items-center justify-between gap-4">
          <span className="flex flex-col">
            <span className="text-[15px] leading-5 text-(--ts-text)">Desktop notifications</span>
            <span className="text-[13px] leading-5 text-pretty text-(--ts-text-2)">
              {state === 'denied'
                ? 'Blocked for this site. Allow notifications in your browser’s site settings first.'
                : 'When someone mentions you or replies to you while Speik is in the background.'}
            </span>
          </span>
          <Switch
            label=""
            checked={on}
            onChange={(checked) => {
              if (!checked) return updateSettings({ notifications: false })
              void turnOnNotifications().then(() => setState(notificationState()))
            }}
            color={accent}
            theme="dark"
          />
        </label>
      )}
    </div>
  )
}
