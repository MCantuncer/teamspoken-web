import { useEffect, useState } from 'react'
import { useRouteError } from 'react-router'
import { GlassButton } from '@/components/liquid-glass'
import { CenteredCard, primaryButton } from '@/features/auth/CenteredCard'
import { handleNewRelease, isNewRelease } from './newRelease'

/**
 * What a screen shows when it breaks, in place of the router's bare "Unexpected Application
 * Error!". A part that is gone after a release (an old tab) reloads the page by itself.
 */
export function RouteError() {
  const error = useRouteError()
  const release = isNewRelease(error)
  // Decided once, on the first render: handling it twice would read the guard it just set.
  const [updating] = useState(() => release && handleNewRelease())
  useEffect(() => {
    if (!release) console.error(error)
  }, [error, release])

  if (updating) {
    return (
      <div className="ts grid place-items-center text-[13px] text-(--ts-text-3)" role="status">
        Updating Speik…
      </div>
    )
  }
  return (
    <CenteredCard
      title={release ? 'Speik was updated' : 'Something went wrong'}
      description={
        release
          ? 'This page is from the old version. Reload to get the new one.'
          : 'This screen hit a problem. Reloading usually clears it.'
      }
    >
      <GlassButton material="tinted" className={primaryButton} onClick={() => window.location.reload()}>
        Reload
      </GlassButton>
    </CenteredCard>
  )
}
