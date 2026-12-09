import { useEffect, useState } from 'react'
import { GlassButton } from '@/components/liquid-glass'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import { keyLabel, updateSettings, useSettings } from './settingsStore'

export function PushToTalkSetting() {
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
    <div className="flex flex-col gap-3">
      <Switch
        label="Push to talk"
        description="Your mic opens only while you hold the key, with this tab focused."
        labelSide="left"
        checked={pushToTalk}
        onChange={(checked) => updateSettings({ pushToTalk: checked })}
        color="#2ee6c3"
        theme="dark"
      />
      {pushToTalk && (
        <div className="flex h-10 items-center justify-between gap-2">
          <span className="text-sm text-white/70" id="ptt-key">
            Key:{' '}
            <kbd className="rounded-md border border-white/15 bg-white/10 px-1.5 py-0.5 font-mono text-xs text-white">
              {keyLabel(pushToTalkKey)}
            </kbd>
          </span>
          <GlassButton aria-describedby="ptt-key" onClick={() => setListening(true)}>
            {listening ? 'Press a key…' : 'Change key'}
          </GlassButton>
        </div>
      )}
    </div>
  )
}
