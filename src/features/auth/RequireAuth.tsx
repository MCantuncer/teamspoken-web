import type { ReactNode } from 'react'
import { useMe } from '@/api/queries'
import { GlassButton } from '@/components/liquid-glass'
import { CenteredCard } from './CenteredCard'

export function RequireAuth({ children }: { children: ReactNode }) {
  const me = useMe()
  if (me.isPending) {
    return (
      <div className="grid h-dvh place-items-center text-sm text-white/50" role="status">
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
        <GlassButton size="lg" className="w-full" onClick={() => void me.refetch()}>
          Try again
        </GlassButton>
      </CenteredCard>
    )
  }
  if (!me.data) {
    return (
      <CenteredCard
        title="You’re not signed in"
        description="TeamSpoken is invite-only. Open the invite link a friend sent you to join."
      />
    )
  }
  return children
}
