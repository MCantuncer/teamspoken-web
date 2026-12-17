import { createContext, useContext } from 'react'

/** What any part of the shell can open. */
export type Shell = {
  openSettings: () => void
  /** The keyboard shortcuts card, in place of Settings; closing it goes back to Settings. */
  openShortcuts: () => void
  /** The work profile card, in place of Settings; closing it goes back to Settings. */
  openWorkProfile: () => void
  openAddChannel: () => void
  /** The quick switcher (Ctrl+K / ⌘K): go to any room by name. */
  openSwitcher: () => void
  /** Phone: the sheet with the channels and rooms. */
  openNavigation: () => void
}

export const ShellContext = createContext<Shell | null>(null)

export function useShell(): Shell {
  const shell = useContext(ShellContext)
  if (!shell) throw new Error('useShell outside the app shell')
  return shell
}
