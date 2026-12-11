import { useSyncExternalStore } from 'react'

const KEY = 'teamspoken.membersOpen'
const listeners = new Set<() => void>()
let open = read()

function read() {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

/** Whether the member list is showing. Remembered on this device, the same in every room. */
export function useMembersOpen(): [boolean, (next: boolean) => void] {
  const value = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => open,
  )
  return [value, setMembersOpen]
}

export function setMembersOpen(next: boolean) {
  open = next
  try {
    localStorage.setItem(KEY, next ? '1' : '0')
  } catch {}
  for (const listener of listeners) listener()
}
