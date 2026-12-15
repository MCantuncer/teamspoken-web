import { lazy, type ReactNode, Suspense } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useMe } from '@/api/queries'
import { GlassButton } from '@/components/liquid-glass'
import { CenteredCard, primaryButton } from './CenteredCard'

/** speik.app for people who are not logged in: its own chunk, so the app's first visit is unchanged. */
const LandingPage = lazy(() =>
  import('@/features/landing/LandingPage').then((module) => ({ default: module.LandingPage })),
)

export function RequireAuth({ children }: { children: ReactNode }) {
  const me = useMe()
  const location = useLocation()
  if (me.isPending) {
    return (
      <div className="ts grid place-items-center text-[13px] text-(--ts-text-3)" role="status">
        Loading…
      </div>
    )
  }
  if (me.isError) {
    return (
      <CenteredCard title="Can’t reach Speik" description="The server didn’t answer. Try again in a moment.">
        <GlassButton material="tinted" className={primaryButton} onClick={() => void me.refetch()}>
          Try again
        </GlassButton>
      </CenteredCard>
    )
  }
  if (!me.data) {
    // The address itself shows what Speik is; logged in, the same address is the app.
    if (location.pathname === '/') {
      return (
        <Suspense fallback={null}>
          <LandingPage />
        </Suspense>
      )
    }
    // Back to the room that was asked for, once logged in.
    const here = location.pathname + location.search
    return <Navigate to={`/login?next=${encodeURIComponent(here)}`} replace />
  }
  return children
}
