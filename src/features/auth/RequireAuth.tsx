import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useMe } from '@/api/queries'
import { GlassButton } from '@/components/liquid-glass'
import { CenteredCard, primaryButton } from './CenteredCard'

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
    // Back to the room that was asked for, once logged in.
    const here = location.pathname + location.search
    return <Navigate to={here === '/' ? '/login' : `/login?next=${encodeURIComponent(here)}`} replace />
  }
  return children
}
