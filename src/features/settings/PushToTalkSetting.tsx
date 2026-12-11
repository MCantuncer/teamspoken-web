import { useEffect, useState } from 'react'
import { GlassButton } from '@/components/liquid-glass'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import { useTheme } from '@/features/theme/useTheme'
import { keyLabel, updateSettings, useSettings } from './settingsStore'

export function PushToTalkSetting() {
  const { accent } = useTheme()
  const { pushToTalk, pushToTalkKey } = useSettings()
  const [listening, setListening] = useState(false)

  // Capture the next key press as the new push-to-talk key; Escape cancels.
  useEffect(() => {
    if (!listening) return
    const capture = (event: KeyboardEvent) => {
      event.preventDefault()
      event.stopPropagation()
      if (event.code !== 'Escape') updateSettings({ pushToTalkKey: event.code })
      setListening(false)
    }
    window.addEventListener('keydown', capture, { capture: true })
    return () => window.removeEventListener('keydown', capture, { capture: true })
  }, [listening])

  return (
    <div className="flex flex-col gap-2">
      {/* Our own label: the kit's is 12 / 13 px in its own greys, off the app's type scale. The
          whole row is the target, the switch sits on the row's trailing edge. */}
      {/* biome-ignore lint/a11y/noLabelWithoutControl: the kit's Switch renders a button[role=switch] inside, which this label names. */}
      <label className="flex min-h-10 cursor-pointer items-center justify-between gap-4">
        <span className="flex flex-col">
          <span className="text-[15px] leading-5 text-(--ts-text)">Push to talk</span>
          <span className="text-[13px] leading-5 text-pretty text-(--ts-text-2)">
            Your mic opens only while you hold the key, with this tab focused.
          </span>
        </span>
        <Switch
          label=""
          checked={pushToTalk}
          onChange={(checked) => updateSettings({ pushToTalk: checked })}
          color={accent}
          theme="dark"
        />
      </label>
      {pushToTalk && (
        <div className="flex h-10 items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-[13px] text-(--ts-text-2)" id="ptt-key">
            Key
            <kbd className="ts-mono inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-(--ts-line) bg-(--ts-raised) px-2 leading-none text-(--ts-text)">
              {keyLabel(pushToTalkKey)}
            </kbd>
          </span>
          <GlassButton
            aria-describedby="ptt-key"
            className="!text-[13px] !font-medium"
            onClick={() => setListening(true)}
          >
            {listening ? 'Press a key…' : 'Change key'}
          </GlassButton>
        </div>
      )}
    </div>
  )
}
