import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { errorCode } from '@/api/client'
import { api } from '@/api/endpoints'
import { keys, useMe } from '@/api/queries'
import { fieldClass } from '@/components/Dialog'
import { GlassButton } from '@/components/liquid-glass'
import type { Wash } from '@/lib/wash'
import { CenteredCard, FormProblem, inlineLink, primaryButton, textAction } from './CenteredCard'
import { describeAuthError } from './errors'
import { LoginScene } from './LoginScene'
import { PasswordInput } from './PasswordInput'

/** Where to go after logging in: a path of this app from `?next=`, never another site. */
export const safeNext = (next: string | null) =>
  next?.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : '/'

/** `/login`: email and password, from any device. New people sign up, or join with an invite. */
export function LoginPage() {
  const navigate = useNavigate()
  const client = useQueryClient()
  const me = useMe()
  const next = safeNext(useSearchParams()[0].get('next'))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [missing, setMissing] = useState<'email' | 'password' | null>(null)
  const [light, setLight] = useState<Wash | undefined>(undefined)

  const login = useMutation({
    mutationFn: () => api.login(email.trim(), password),
    onSuccess: (user) => {
      // Whatever another account left in this browser's cache is not this one's.
      client.clear()
      client.setQueryData(keys.me, user)
      void client.invalidateQueries({ queryKey: keys.me })
      navigate(next, { replace: true })
    },
  })

  if (me.isPending) return null
  if (me.data && login.isIdle) return <Navigate to={next} replace />

  // The button stays live (a greyed-out one reads as a broken page); an empty field gets a line.
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const empty = !email.trim() ? 'email' : !password ? 'password' : null
    setMissing(empty)
    if (!empty) return login.mutate()
    event.currentTarget.querySelector<HTMLInputElement>(`#login-${empty}`)?.focus()
  }

  const problem =
    missing === 'email'
      ? 'Enter your email.'
      : missing === 'password'
        ? 'Enter your password.'
        : login.isError
          ? errorCode(login.error) === 'invalid_credentials'
            ? 'Wrong email or password.'
            : describeAuthError(login.error)
          : null
  const signUp = `/sign-up${next === '/' ? '' : `?next=${encodeURIComponent(next)}`}`
  const forgot = `/forgot-password${email.trim() ? `?email=${encodeURIComponent(email.trim())}` : ''}`

  return (
    <CenteredCard
      title="Log in to Speik"
      description="Use the email and password you joined with."
      wash={light}
      beside={<LoginScene onLight={setLight} busy={email !== '' || password !== ''} />}
    >
      <form className="flex flex-col gap-3" noValidate onSubmit={submit}>
        <label htmlFor="login-email" className="sr-only">
          Email
        </label>
        <input
          id="login-email"
          type="email"
          className={fieldClass}
          // biome-ignore lint/a11y/noAutofocus: the page's first field, its one task.
          autoFocus
          autoComplete="username"
          inputMode="email"
          maxLength={254}
          placeholder="Email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value)
            setMissing(null)
          }}
          aria-invalid={problem && missing !== 'password' ? true : undefined}
          aria-describedby={problem ? 'login-error' : undefined}
        />
        <label htmlFor="login-password" className="sr-only">
          Password
        </label>
        <PasswordInput
          id="login-password"
          autoComplete="current-password"
          placeholder="Password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value)
            setMissing(null)
          }}
          aria-invalid={problem && missing !== 'email' ? true : undefined}
          aria-describedby={problem ? 'login-error' : undefined}
        />
        {problem && <FormProblem id="login-error">{problem}</FormProblem>}
        <GlassButton type="submit" material="tinted" className={primaryButton} disabled={login.isPending}>
          {login.isPending ? 'Logging in…' : 'Log in'}
        </GlassButton>
      </form>
      <div className="flex flex-col items-start text-[13px] leading-5">
        <Link to={forgot} className={textAction}>
          Forgot password?
        </Link>
        <span className="text-(--ts-text-3)">
          New to Speik?{' '}
          <Link to={signUp} className={inlineLink} data-inline-link>
            Create an account
          </Link>
        </span>
      </div>
    </CenteredCard>
  )
}
