import { createContext, useContext } from 'react'

export type Shell = {
  openSettings: () => void
  /** Small screens: the sidebar slides over the page. */
  navOpen: boolean
  setNavOpen: (open: boolean) => void
}

export const ShellContext = createContext<Shell>({
  openSettings: () => {},
  navOpen: false,
  setNavOpen: () => {},
})

export const useShell = () => useContext(ShellContext)
