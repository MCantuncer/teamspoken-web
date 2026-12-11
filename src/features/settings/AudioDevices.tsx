import { GlassButton } from '@/components/liquid-glass'
import { GlassSelect } from '@/components/liquid-glass/glass-select'
import { voice } from '@/features/voice/session'
import type { DeviceOption } from './deviceNames'
import { updateSettings, useSettings } from './settingsStore'
import { useDevices } from './useDevices'

/**
 * The kit's select label is 14 px white and its value semibold; the app's field labels are 13 px
 * secondary and its weights are 400 and 500. The value stays on one line, from the left, and ends
 * in an ellipsis: a device's name comes from the system and can be any length (the kit's own
 * value wraps, centred, and grows out of its 48 px capsule).
 */
const selectClass =
  'w-full [&>*:first-child]:!text-[13px] [&>*:first-child]:!leading-5 [&>*:first-child]:!font-normal [&>*:first-child]:!text-(--ts-text-2) [&>*:nth-child(2)]:!font-normal [&_[data-slot=select-value]]:mr-2 [&_[data-slot=select-value]]:min-w-0 [&_[data-slot=select-value]]:flex-1 [&_[data-slot=select-value]]:truncate [&_[data-slot=select-value]]:text-left'

/**
 * A device in the open list: one line with an ellipsis, in the app's weights (the kit's rows are
 * 500, and 600 for the chosen one). Its full name is one hover away.
 */
function toRows(devices: DeviceOption[]) {
  return devices.map(({ value, label }) => ({
    value,
    label: (
      <span title={label} className="min-w-0 flex-1 truncate font-normal [[data-selected]>&]:font-medium">
        {label}
      </span>
    ),
  }))
}

export function AudioDevices() {
  const { inputDeviceId, outputDeviceId } = useSettings()
  const { inputs, outputs, named, canPickOutput, reveal } = useDevices()

  const pick = (kind: 'audioinput' | 'audiooutput', id: string | null) => {
    if (!id) return
    updateSettings(kind === 'audioinput' ? { inputDeviceId: id } : { outputDeviceId: id })
    void voice.switchDevice(kind, id).catch(() => {})
  }

  const has = (list: DeviceOption[], id: string) => list.some((d) => d.value === id)
  const nameOf = (list: DeviceOption[], id: string) => list.find((d) => d.value === id)?.label

  return (
    <div className="flex flex-col gap-4">
      {/* The wrapper's title: the chosen device's whole name, when the capsule cuts it short. */}
      <div title={nameOf(inputs, inputDeviceId)}>
        <GlassSelect
          label="Microphone"
          className={selectClass}
          placeholder="System default"
          options={toRows(inputs)}
          value={has(inputs, inputDeviceId) ? inputDeviceId : null}
          onValueChange={(id) => pick('audioinput', id)}
        />
      </div>
      {canPickOutput ? (
        <div title={nameOf(outputs, outputDeviceId)}>
          <GlassSelect
            label="Speaker"
            className={selectClass}
            placeholder="System default"
            options={toRows(outputs)}
            value={has(outputs, outputDeviceId) ? outputDeviceId : null}
            onValueChange={(id) => pick('audiooutput', id)}
          />
        </div>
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
          <GlassButton size="lg" className="!text-[13px] !font-medium" onClick={() => void reveal()}>
            Show names
          </GlassButton>
        </div>
      )}
    </div>
  )
}
