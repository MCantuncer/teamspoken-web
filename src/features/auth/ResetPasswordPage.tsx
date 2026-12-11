import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { errorCode } from '@/api/client'
import { api } from '@/api/endpoints'
import { keys } from '@/api/queries'
import { GlassButton } from '@/components/liquid-glass'
import { toast } from '@/components/liquid-glass/glass-toast'
import { CenteredCard, FormProblem, primaryButton, textAction } from './CenteredCard'
import { describeAuthError } from './errors'
import { PASSWORD_MIN, PasswordInput } from './PasswordInput'

/**
 * `/reset-password/:token`, from the "Forgot password" email. The link is spent by the press,
 * never by opening the page, so a mail scanner that opens links cannot use it up.
 */
export function ResetPasswordPage() {
  const { token = '' } = useParams()
  const navigate = useNavigate()
  const client = useQueryClient()
  const [password, setPassword] = useState('')
  const [tooShort, setTooShort] = useState(false)

  const reset = useMutation({
    mutationFn: () => api.resetPassword(token, password),
    onSuccess: (user) => {
      client.clear()
      client.setQueryData(keys.me, user)
      void client.invalidateQueries({ queryKey: keys.me })
      toast.success('Password changed', { description: 'You’re logged in. Other devices were logged out.' })
      navigate('/', { replace: true })
    },
  })

  if (reset.isError && errorCode(reset.error) === 'invalid_link') {
    return (
      <CenteredCard
        title="This link doesn’t work"
        description="It has expired or was already used. Ask for a new one."
      >
        <Link to="/forgot-password" className={textAction}>
          Send a new link
        </Link>
      </CenteredCard>
    )
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if ([...password].length >= PASSWORD_MIN) return reset.mutate()
    setTooShort(true)
    event.currentTarget.querySelector('input')?.focus()
  }
  const problem = tooShort
    ? `Use at least ${PASSWORD_MIN} characters.`
    : reset.isError
      ? describeAuthError(reset.error)
      : null

  return (
    <CenteredCard
      title="Pick a new password"
      description={`At least ${PASSWORD_MIN} characters. You’ll be logged out everywhere else.`}
    >
      <form className="flex flex-col gap-3" noValidate onSubmit={submit}>
        <label htmlFor="reset-password" className="sr-only">
          New password
        </label>
        <PasswordInput
          id="reset-password"
          autoFocus
          autoComplete="new-password"
          placeholder="New password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value)
            setTooShort(false)
          }}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? 'reset-error' : undefined}
        />
        {problem && <FormProblem id="reset-error">{problem}</FormProblem>}
        <GlassButton type="submit" material="tinted" className={primaryButton} disabled={reset.isPending}>
          {reset.isPending ? 'Saving…' : 'Save password'}
        </GlassButton>
      </form>
    </CenteredCard>
  )
}
