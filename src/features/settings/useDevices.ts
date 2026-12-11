import { useCallback, useEffect, useState } from 'react'
import { type DeviceOption, deviceOptions } from './deviceNames'

async function listDevices(kind: MediaDeviceKind, askPermission: boolean) {
  if (askPermission && kind === 'audioinput') {
    // Labels are only shown once the page may use the mic: ask, then let the stream go.
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    for (const track of stream.getTracks()) track.stop()
  }
  const devices = await navigator.mediaDevices.enumerateDevices()
  return devices.filter((d) => d.kind === kind)
}

const canPickOutput = typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype

/** Lists microphones and speakers. Names need permission, so `reveal()` asks for it on demand. */
export function useDevices() {
  const [inputs, setInputs] = useState<DeviceOption[]>([])
  const [outputs, setOutputs] = useState<DeviceOption[]>([])
  const [named, setNamed] = useState(true)

  const load = useCallback(async (askPermission: boolean) => {
    try {
      const [mics, speakers] = await Promise.all([
        listDevices('audioinput', askPermission),
        canPickOutput ? listDevices('audiooutput', false) : Promise.resolve([]),
      ])
      setInputs(deviceOptions(mics, 'Microphone'))
      setOutputs(deviceOptions(speakers, 'Speaker'))
      setNamed(mics.every((d) => d.label))
    } catch {
      setNamed(false)
    }
  }, [])

  useEffect(() => {
    void load(false)
    const onChange = () => void load(false)
    navigator.mediaDevices?.addEventListener('devicechange', onChange)
    return () => navigator.mediaDevices?.removeEventListener('devicechange', onChange)
  }, [load])

  return { inputs, outputs, named, canPickOutput, reveal: () => load(true) }
}
