import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { api } from '@/api/endpoints'
import { fieldClass } from '@/components/Dialog'
import { GlassButton } from '@/components/liquid-glass'
import { CenteredCard, FormProblem, primaryButton, textAction } from './CenteredCard'
import { describeAuthError } from './errors'

/** `/forgot-password`: mails a reset link. The server answers the same whether the email has an account. */
export function ForgotPasswordPage() {
  const [email, setEmail] = useState(useSearchParams()[0].get('email') ?? '')
  const [empty, setEmpty] = useState(false)
  const send = useMutation({ mutationFn: () => api.forgotPassword(email.trim()) })

  const back = (
    <Link to="/login" className={textAction}>
      Back to log in
    </Link>
  )

  if (send.isSuccess) {
    return (
      <CenteredCard
        title="Check your email"
        description={`If ${email.trim()} has a Speik account, a link to reset its password is on its way. It works for 30 minutes.`}
      >
        {back}
      </CenteredCard>
    )
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (email.trim()) return send.mutate()
    setEmpty(true)
    event.currentTarget.querySelector('input')?.focus()
  }
  const problem = empty ? 'Enter your email.' : send.isError ? describeAuthError(send.error) : null

  return (
    <CenteredCard title="Reset your password" description="We’ll email you a link to pick a new one.">
      <form className="flex flex-col gap-3" noValidate onSubmit={submit}>
        <label htmlFor="forgot-email" className="sr-only">
          Email
        </label>
        <input
          id="forgot-email"
          type="email"
          className={fieldClass}
          // biome-ignore lint/a11y/noAutofocus: the page's one field, its one task.
          autoFocus
          autoComplete="email"
          inputMode="email"
          maxLength={254}
          placeholder="Email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value)
            setEmpty(false)
          }}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? 'forgot-error' : undefined}
        />
        {problem && <FormProblem id="forgot-error">{problem}</FormProblem>}
        <GlassButton type="submit" material="tinted" className={primaryButton} disabled={send.isPending}>
          {send.isPending ? 'Sending…' : 'Send link'}
        </GlassButton>
      </form>
      {back}
    </CenteredCard>
  )
}
