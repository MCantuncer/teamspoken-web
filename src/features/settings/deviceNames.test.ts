import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deviceName, deviceOptions } from './deviceNames.ts'

const device = (deviceId: string, label: string) => ({ deviceId, label })

test('a USB device loses the ids Chrome puts after its name, and nothing else', () => {
  assert.equal(
    deviceName('Microphone (2- fifine Microphone) (3142:a001)'),
    'Microphone (2- fifine Microphone)',
  )
  assert.equal(deviceName('USB Audio Device (0D8C:0014)'), 'USB Audio Device')
  assert.equal(deviceName('Headphones (BX4 BT) (Bluetooth)'), 'Headphones (BX4 BT) (Bluetooth)')
  assert.equal(deviceName('Speakers (Realtek(R) Audio)'), 'Speakers (Realtek(R) Audio)')
  assert.equal(deviceName('MacBook Pro Microphone (Built-in)'), 'MacBook Pro Microphone (Built-in)')
  assert.equal(deviceName('Studio (2024:01)'), 'Studio (2024:01)')
})

test('the default and communications entries are named in English, whatever the system speaks', () => {
  const options = deviceOptions(
    [
      device('default', 'Varsayılan - Microphone (2- fifine Microphone) (3142:a001)'),
      device('communications', 'İletişim - Microphone (2- fifine Microphone) (3142:a001)'),
      device('a1', 'Microphone (2- fifine Microphone) (3142:a001)'),
      device('a2', 'Microphone Array (Realtek(R) Audio)'),
    ],
    'Microphone',
  )
  assert.deepEqual(options, [
    { value: 'default', label: 'Default · Microphone (2- fifine Microphone)' },
    { value: 'communications', label: 'Communications · Microphone (2- fifine Microphone)' },
    { value: 'a1', label: 'Microphone (2- fifine Microphone)' },
    { value: 'a2', label: 'Microphone Array (Realtek(R) Audio)' },
  ])
})

test('a device whose own name holds " - " keeps all of it behind Default', () => {
  const options = deviceOptions(
    [device('default', 'Default - Line In - Front (USB Mixer)'), device('m', 'Line In - Front (USB Mixer)')],
    'Microphone',
  )
  assert.equal(options[0]?.label, 'Default · Line In - Front (USB Mixer)')
})

test('with the real device missing from the list, the name is what follows the first dash', () => {
  const options = deviceOptions([device('default', 'Standard - Lautsprecher (Realtek(R) Audio)')], 'Speaker')
  assert.equal(options[0]?.label, 'Default · Lautsprecher (Realtek(R) Audio)')
})

test('a default entry with nothing after it is just Default', () => {
  assert.equal(deviceOptions([device('default', 'Default')], 'Speaker')[0]?.label, 'Default')
})

test('devices without a name are numbered, and one without an id is left out', () => {
  const options = deviceOptions([device('', ''), device('x', ''), device('y', '')], 'Microphone')
  assert.deepEqual(options, [
    { value: 'x', label: 'Microphone 1' },
    { value: 'y', label: 'Microphone 2' },
  ])
})
