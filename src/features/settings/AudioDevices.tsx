import { GlassButton } from '@/components/liquid-glass'
import { GlassSelect } from '@/components/liquid-glass/glass-select'
import { voice } from '@/features/voice/session'
import { updateSettings, useSettings } from './settingsStore'
import { useDevices } from './useDevices'

export function AudioDevices() {
  const { inputDeviceId, outputDeviceId } = useSettings()
  const { inputs, outputs, named, canPickOutput, reveal } = useDevices()

  const pick = (kind: 'audioinput' | 'audiooutput', id: string | null) => {
    if (!id) return
    updateSettings(kind === 'audioinput' ? { inputDeviceId: id } : { outputDeviceId: id })
    void voice.switchDevice(kind, id).catch(() => {})
  }

  const has = (list: { value: string }[], id: string) => list.some((d) => d.value === id)

  return (
    <div className="flex flex-col gap-4">
      <GlassSelect
        label="Microphone"
        className="w-full"
        placeholder="System default"
        options={inputs}
        value={has(inputs, inputDeviceId) ? inputDeviceId : null}
        onValueChange={(id) => pick('audioinput', id)}
      />
      {canPickOutput ? (
        <GlassSelect
          label="Speaker"
          className="w-full"
          placeholder="System default"
          options={outputs}
          value={has(outputs, outputDeviceId) ? outputDeviceId : null}
          onValueChange={(id) => pick('audiooutput', id)}
        />
      ) : (
        <p className="text-[13px] text-(--ts-text-2)">
          This browser plays sound on the system’s default speaker.
        </p>
      )}
      {!named && (
        <div className="flex h-12 items-center justify-between gap-2">
          <span className="text-[13px] text-(--ts-text-2)">
            Device names are hidden until you allow the mic.
          </span>
          <GlassButton size="lg" onClick={() => void reveal()}>
            Show names
          </GlassButton>
        </div>
      )}
    </div>
  )
}
