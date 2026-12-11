import type { ReactNode } from 'react'
import { useMe } from '@/api/queries'
import { GlassButton } from '@/components/liquid-glass'
import { CenteredCard, primaryButton } from './CenteredCard'

export function RequireAuth({ children }: { children: ReactNode }) {
  const me = useMe()
  if (me.isPending) {
    return (
      <div className="ts grid place-items-center text-[13px] text-(--ts-text-3)" role="status">
        Loading…
      </div>
    )
  }
  if (me.isError) {
    return (
      <CenteredCard
        title="Can’t reach TeamSpoken"
        description="The server didn’t answer. Try again in a moment."
      >
        <GlassButton material="tinted" className={primaryButton} onClick={() => void me.refetch()}>
          Try again
        </GlassButton>
      </CenteredCard>
    )
  }
  if (!me.data) {
    return (
      <CenteredCard
        title="You’re not signed in"
        description="TeamSpoken is invite-only: open the invite link a friend sent you to join. Already have an account here? Ask whoever runs this TeamSpoken for a sign-in link."
      />
    )
  }
  return children
}
