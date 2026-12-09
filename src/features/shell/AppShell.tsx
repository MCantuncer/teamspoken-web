import { useMemo, useState } from 'react'
import { Outlet, useLocation } from 'react-router'
import { createDialogController } from '@/components/liquid-glass/glass-dialog'
import { SettingsDialog } from '@/features/settings/SettingsDialog'
import { usePushToTalk } from '@/features/voice/usePushToTalk'
import { useRealtime } from '@/realtime/useRealtime'
import { Sidebar } from './Sidebar'
import { ShellContext } from './shellContext'

export function AppShell() {
  const status = useRealtime(true)
  usePushToTalk()
  const [settings] = useState(() => createDialogController())
  const [navOpen, setNavOpen] = useState(false)
  const location = useLocation()
  const [lastPath, setLastPath] = useState(location.pathname)
  // Picking a room on a phone closes the sidebar.
  if (lastPath !== location.pathname) {
    setLastPath(location.pathname)
    setNavOpen(false)
  }

  const shell = useMemo(
    () => ({ openSettings: () => void settings.open(), navOpen, setNavOpen }),
    [settings, navOpen],
  )

  return (
    <ShellContext.Provider value={shell}>
      <div className="grid h-dvh grid-cols-1 gap-3 p-3 md:grid-cols-[17rem_minmax(0,1fr)]">
        <div
          className={`fixed inset-y-3 left-3 z-30 w-[min(17rem,calc(100%-1.5rem))] md:static md:inset-auto md:z-auto md:block md:w-auto md:min-h-0 ${
            navOpen ? 'block' : 'hidden'
          }`}
        >
          <Sidebar />
        </div>
        {navOpen && (
          <button
            type="button"
            aria-label="Close sidebar"
            className="fixed inset-0 z-20 bg-black/50 md:hidden"
            onClick={() => setNavOpen(false)}
          />
        )}
        <main className="min-h-0 min-w-0">
          <Outlet />
        </main>
      </div>
      {status === 'closed' && (
        <div
          role="status"
          className="fixed top-3 left-1/2 z-40 -translate-x-1/2 rounded-full border border-amber-300/20 bg-amber-950/80 px-4 py-1.5 text-xs font-medium text-amber-100 backdrop-blur"
        >
          Reconnecting…
        </div>
      )}
      <SettingsDialog controller={settings} />
    </ShellContext.Provider>
  )
}
