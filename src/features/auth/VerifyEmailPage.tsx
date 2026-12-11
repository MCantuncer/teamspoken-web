import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { Link, useParams } from 'react-router'
import { errorCode } from '@/api/client'
import { api } from '@/api/endpoints'
import { keys, useMe } from '@/api/queries'
import type { Me } from '@/api/types'
import { GlassButton } from '@/components/liquid-glass'
import { CenteredCard, primaryButton } from './CenteredCard'
import { describeAuthError } from './errors'

/**
 * `/verify-email/:token`, from the "Confirm your email" email. Confirms on opening: the link
 * only says the address is real, so a mail scanner opening it first does no harm. Works signed
 * out too, as on a phone's mail app.
 */
export function VerifyEmailPage() {
  const { token = '' } = useParams()
  const client = useQueryClient()
  const me = useMe()
  const verify = useMutation({
    mutationFn: () => api.verifyEmail(token),
    onSuccess: () =>
      client.setQueryData<Me | null>(
        keys.me,
        (data) => data?.account && { ...data, account: { ...data.account, emailVerified: true } },
      ),
  })
  // Once: a second try (React's development double run) would find the link already spent.
  const started = useRef(false)
  const { mutate } = verify
  useEffect(() => {
    if (started.current) return
    started.current = true
    mutate()
  }, [mutate])

  const open = (
    <GlassButton asChild material="tinted" className={primaryButton}>
      <Link to={me.data ? '/' : '/login'}>{me.data ? 'Open Speik' : 'Log in'}</Link>
    </GlassButton>
  )

  if (verify.isSuccess) {
    return (
      <CenteredCard
        title="Email confirmed"
        description="If you forget your password, a reset link can reach you."
      >
        {open}
      </CenteredCard>
    )
  }
  if (verify.isError) {
    return (
      <CenteredCard
        title={errorCode(verify.error) === 'invalid_link' ? 'This link doesn’t work' : 'Couldn’t confirm'}
        description={
          errorCode(verify.error) === 'invalid_link'
            ? 'It has expired, was already used, or is for an email you’ve since changed. Settings can send a new one.'
            : describeAuthError(verify.error)
        }
      >
        {open}
      </CenteredCard>
    )
  }
  return <CenteredCard title="Confirming your email…" />
}
