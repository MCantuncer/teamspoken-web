import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { isUnauthorized } from '@/api/client'
import { watchForNewRelease } from '@/app/newRelease'
import { router } from '@/app/router'
import {
  GlassToast,
  GlassToastAction,
  GlassToastDescription,
  GlassToaster,
  GlassToastTitle,
} from '@/components/liquid-glass/glass-toast'
import { loadPrerenderedLanding } from '@/features/landing/prerendered'
import { useApplyTheme, useTheme } from '@/features/theme/useTheme'
import { relayOnly, setRelayOnly } from '@/features/voice/connectionPath'
import { voice } from '@/features/voice/session'
import './index.css'

// Checks for a real call, typed in the browser console (production too: they only read this
// tab's own call, and the launch-day tests run on the live server):
//   teamspoken.screenStats()     how my share is being sent, and what holds it back
//   teamspoken.watchStats()      how the screens I watch arrive, and what is lost on this side
//   teamspoken.noiseStats()      what is cleaning my mic and what it costs
//   teamspoken.noiseModel(false) the browser's suppression on this device, to compare (true: the model)
//   teamspoken.connection()      direct or through the relay, and the round trip
//   teamspoken.relayOnly(true)   force the relay from the next join on; false turns it off
Object.assign(window, {
  teamspoken: {
    noiseStats: () => voice.noiseStats(),
    noiseModel: async (on: boolean) => {
      await voice.setNoiseModel(on)
      return voice.noiseStats()
    },
    screenStats: async () => {
      const stats = await voice.screenStats()
      if (!stats) return 'Not sharing a screen.'
      const { layers, ...share } = stats
      console.table(layers)
      return share
    },
    watchStats: async () => {
      const streams = await voice.watchStats()
      if (!streams?.length) return 'Not watching a shared screen.'
      console.table(streams.map(({ reading: _, ...numbers }) => numbers))
      return Object.fromEntries(streams.map(({ from, reading }) => [from, reading]))
    },
    connection: async () => (await voice.connectionPath()) ?? 'Not in a call.',
    relayOnly: (on?: boolean) => {
      if (on !== undefined) setRelayOnly(on)
      const now = relayOnly()
      return now ? 'Relay only: on. Leave and join voice again to use it.' : 'Relay only: off.'
    },
  },
})

watchForNewRelease()

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (count, error) => !isUnauthorized(error) && count < 2,
      refetchOnWindowFocus: false,
    },
  },
})

/** The theme's accent on every page, signed in or not. */
function Theme() {
  useApplyTheme(useTheme())
  return null
}

const root = document.getElementById('root')
if (!root) throw new Error('No #root element')

// A pre-rendered landing page loads its own code before the first render, which then draws over it.
void loadPrerenderedLanding(root).then(() =>
  createRoot(root).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <Theme />
        <RouterProvider router={router} />
        <GlassToaster side="top" align="center" aria-label="Notifications">
          {/* The kit's parts in the app's type: 15 / 13 px at weight 500 / 400 (its own are 14 px
            semibold), and a description that wraps anywhere, so a link never runs out of it. */}
          {() => (
            <GlassToast>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <GlassToastTitle className="!text-[15px] !leading-5 !font-medium" />
                <GlassToastDescription className="!text-[13px] !leading-5 text-(--ts-text-2) !opacity-100 [overflow-wrap:anywhere] empty:hidden" />
              </div>
              <GlassToastAction />
            </GlassToast>
          )}
        </GlassToaster>
      </QueryClientProvider>
    </StrictMode>,
  ),
)
