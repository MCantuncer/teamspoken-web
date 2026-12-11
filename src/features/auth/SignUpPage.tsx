import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { errorCode } from '@/api/client'
import { api } from '@/api/endpoints'
import { keys, useMe } from '@/api/queries'
import { CenteredCard, inlineLink } from './CenteredCard'
import { safeNext } from './LoginPage'
import { type NewAccount, NewAccountForm } from './NewAccountForm'

/** Whatever the server says when it takes no new accounts: closed, or full for today. */
const CLOSED = new Set(['sign_up_closed', 'sign_ups_full'])

/**
 * `/sign-up`: an account without an invite. It starts in no channel; an invite link joins one,
 * and once the email is confirmed it can create its own.
 */
export function SignUpPage() {
  const navigate = useNavigate()
  const client = useQueryClient()
  const me = useMe()
  const next = safeNext(useSearchParams()[0].get('next'))

  const signUp = useMutation({
    mutationFn: (account: NewAccount) => api.signUp(account),
    // The app's own "Confirm your email" toast greets the new account; no second one here.
    onSuccess: (user) => {
      // Whatever another account left in this browser's cache is not this one's.
      client.clear()
      client.setQueryData(keys.me, user)
      void client.invalidateQueries({ queryKey: keys.me })
      navigate(next, { replace: true })
    },
  })

  if (me.isPending) return null
  if (me.data && signUp.isIdle) return <Navigate to={next} replace />

  const login = `/login${next === '/' ? '' : `?next=${encodeURIComponent(next)}`}`
  return (
    <CenteredCard
      title="Create your account"
      description="Pick the name people will see. Your email and password are how you log in."
    >
      <NewAccountForm
        action="Create account"
        pending="Creating account…"
        isPending={signUp.isPending}
        error={signUp.error}
        describe={(error) => (CLOSED.has(errorCode(error) ?? '') ? error.message : null)}
        onSubmit={(account) => signUp.mutate(account)}
      />
      <p className="text-[13px] leading-5 text-(--ts-text-3)">
        Already have an account?{' '}
        <Link to={login} className={inlineLink} data-inline-link>
          Log in
        </Link>
      </p>
    </CenteredCard>
  )
}
