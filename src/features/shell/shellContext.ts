import { createContext, useContext } from 'react'

/** What any part of the shell can open. */
export type Shell = {
  openSettings: () => void
  openAddChannel: () => void
  /** Phone: the sheet with the channels and rooms. */
  openNavigation: () => void
}

export const ShellContext = createContext<Shell | null>(null)

export function useShell(): Shell {
  const shell = useContext(ShellContext)
  if (!shell) throw new Error('useShell outside the app shell')
  return shell
}
