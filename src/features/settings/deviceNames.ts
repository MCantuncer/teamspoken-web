/**
 * Microphone and speaker names as the pickers show them. A browser hands over the system's own
 * names with additions of its own. Chrome ends a USB device's name with its ids, as in
 * "Microphone (2- fifine Microphone) (3142:a001)", and lists the system's default device (and on
 * Windows its communications device) a second time, as "<a word in the system's language> -
 * <device>": "Varsayılan - Microphone (…)" on a Turkish Windows. The ids are noise and go; the
 * two extra entries get the app's own words, so the list reads the same in every language.
 */
export type DeviceOption = { value: string; label: string }

type Device = Pick<MediaDeviceInfo, 'deviceId' | 'label'>

/** A USB device's vendor and product ids, which Chrome puts after its name. */
const USB_IDS = /\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i

/** The ids Chrome gives the entries that follow the system's choice, and the app's words for them. */
const FOLLOWS: Record<string, string> = { default: 'Default', communications: 'Communications' }

/** The device's own name, without the browser's ids. */
export function deviceName(label: string) {
  return label.replace(USB_IDS, '').trim()
}

/**
 * The device behind a "Default - …" entry: its name without the browser's word for "default".
 * The real device is in the same list, so its name is looked for at the end of the entry's;
 * failing that, the name is what follows the first " - ".
 */
function followed(label: string, devices: Device[]) {
  const real = devices
    .filter((device) => !(device.deviceId in FOLLOWS) && device.label && label.endsWith(` - ${device.label}`))
    .sort((a, b) => b.label.length - a.label.length)[0]
  if (real) return deviceName(real.label)
  const at = label.indexOf(' - ')
  return at < 0 ? '' : deviceName(label.slice(at + 3))
}

/**
 * The picker's options for the devices of one kind. A device with no name yet (the browser hides
 * names until the mic is allowed) is numbered: "Microphone 2".
 */
export function deviceOptions(devices: Device[], noun: string): DeviceOption[] {
  return devices
    .filter((device) => device.deviceId)
    .map((device, index) => {
      const role = FOLLOWS[device.deviceId]
      if (role && device.label) {
        const name = followed(device.label, devices)
        return { value: device.deviceId, label: name ? `${role} · ${name}` : role }
      }
      return { value: device.deviceId, label: deviceName(device.label) || `${noun} ${index + 1}` }
    })
}
