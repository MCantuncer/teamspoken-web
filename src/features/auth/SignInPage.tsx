import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router'
import { ApiError, errorCode } from '@/api/client'
import { api } from '@/api/endpoints'
import { keys, useMe } from '@/api/queries'
import { GlassButton } from '@/components/liquid-glass'
import { CenteredCard, primaryButton } from './CenteredCard'

/**
 * `/sign-in/:token`: the way back into an account with no password yet, or a forgotten one.
 * Whoever runs the server makes this one-time link (`pnpm sign-in-link <nickname>` in
 * teamspoken-api); once in, the person sets a password in Settings.
 *
 * The link is used by the press, never by opening the page: a chat app's link preview or a
 * browser's prefetch must not be able to spend it.
 */
export function SignInPage() {
  const { token = '' } = useParams()
  const navigate = useNavigate()
  const client = useQueryClient()
  const me = useMe()

  const signIn = useMutation({
    mutationFn: () => api.signIn(token),
    onSuccess: (user) => {
      // Whatever another account left in this browser's cache is not this one's.
      client.clear()
      client.setQueryData(keys.me, user)
      // Learns whether the account has a password yet, to ask for one if not.
      void client.invalidateQueries({ queryKey: keys.me })
      navigate('/', { replace: true })
    },
  })

  if (signIn.isError && errorCode(signIn.error) === 'invalid_link') {
    return (
      <CenteredCard
        title="This link doesn’t work"
        description="It has expired or was already used. Ask whoever runs this server for a new one."
      />
    )
  }

  const problem = signIn.isError
    ? signIn.error instanceof ApiError && signIn.error.status === 429
      ? 'Too many tries. Wait a few minutes, then try again.'
      : 'The server didn’t answer. Check your connection and try again.'
    : null

  return (
    <CenteredCard
      title="Sign in to Speik"
      description={
        me.data
          ? `This browser is signed in as ${me.data.nickname}. The link signs it in to the account it was made for, once.`
          : 'This link signs you back in. It works once.'
      }
    >
      {problem && (
        <p role="alert" className="text-[13px] leading-5 text-(--ts-text-2)">
          {problem}
        </p>
      )}
      <GlassButton
        material="tinted"
        className={primaryButton}
        disabled={signIn.isPending}
        onClick={() => signIn.mutate()}
      >
        {signIn.isPending ? 'Signing in…' : 'Sign in'}
      </GlassButton>
    </CenteredCard>
  )
}
