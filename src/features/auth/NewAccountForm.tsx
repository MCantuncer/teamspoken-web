import { type FormEvent, useState } from 'react'
import { errorCode } from '@/api/client'
import { fieldClass } from '@/components/Dialog'
import { GlassButton } from '@/components/liquid-glass'
import { FormProblem, primaryButton } from './CenteredCard'
import { describeAuthError } from './errors'
import { PASSWORD_MIN, PasswordInput } from './PasswordInput'

const NICKNAME_MIN = 2
const NICKNAME_MAX = 32

type Field = 'nickname' | 'email' | 'password'
export type NewAccount = { nickname: string; email: string; password: string }

type Props = {
  /** The button's word, and its word while the request runs: "Join" / "Joining…". */
  action: string
  pending: string
  isPending: boolean
  error: Error | null
  /** Words for the page's own errors (an invite used up, say); null falls back to the usual ones. */
  describe?: (error: Error) => string | null
  onSubmit: (account: NewAccount) => void
}

/**
 * Nickname, email and password for a new account: the invite page and the sign-up page. The
 * button stays live (a greyed-out one reads as a broken page); a short field gets a line.
 */
export function NewAccountForm({ action, pending, isPending, error, describe, onSubmit }: Props) {
  const [nickname, setNickname] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [tooShort, setTooShort] = useState<Field | null>(null)

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const short: Field | null =
      [...nickname.trim()].length < NICKNAME_MIN
        ? 'nickname'
        : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
          ? 'email'
          : [...password].length < PASSWORD_MIN
            ? 'password'
            : null
    setTooShort(short)
    if (!short) return onSubmit({ nickname: nickname.trim(), email: email.trim(), password })
    event.currentTarget.querySelector<HTMLInputElement>(`#${short}`)?.focus()
  }
  const code = error ? errorCode(error) : undefined
  const failed: Field | null =
    code === 'nickname_taken' ? 'nickname' : code === 'email_taken' ? 'email' : null
  const wrong = tooShort ?? failed
  const problem = tooShort
    ? {
        nickname: `Use at least ${NICKNAME_MIN} characters for your nickname.`,
        email: 'Enter a valid email.',
        password: `Use at least ${PASSWORD_MIN} characters for your password.`,
      }[tooShort]
    : error
      ? code === 'nickname_taken'
        ? 'That nickname is taken. Try another.'
        : code === 'email_taken'
          ? 'That email already has an account. Log in instead.'
          : (describe?.(error) ?? describeAuthError(error))
      : null

  return (
    <form className="flex flex-col gap-3" noValidate onSubmit={submit}>
      <label htmlFor="nickname" className="sr-only">
        Nickname
      </label>
      <input
        id="nickname"
        className={fieldClass}
        required
        // biome-ignore lint/a11y/noAutofocus: the page's first field, its one task.
        autoFocus
        autoComplete="nickname"
        minLength={NICKNAME_MIN}
        maxLength={NICKNAME_MAX}
        placeholder="Your nickname"
        value={nickname}
        onChange={(event) => {
          setNickname(event.target.value)
          setTooShort(null)
        }}
        aria-invalid={wrong === 'nickname' ? true : undefined}
        aria-describedby={problem ? 'new-account-error' : undefined}
      />
      <label htmlFor="email" className="sr-only">
        Email
      </label>
      <input
        id="email"
        type="email"
        className={fieldClass}
        autoComplete="username"
        inputMode="email"
        maxLength={254}
        placeholder="Email"
        value={email}
        onChange={(event) => {
          setEmail(event.target.value)
          setTooShort(null)
        }}
        aria-invalid={wrong === 'email' ? true : undefined}
        aria-describedby={problem ? 'new-account-error' : undefined}
      />
      <label htmlFor="password" className="sr-only">
        Password
      </label>
      <PasswordInput
        id="password"
        autoComplete="new-password"
        placeholder={`Password, ${PASSWORD_MIN}+ characters`}
        value={password}
        onChange={(event) => {
          setPassword(event.target.value)
          setTooShort(null)
        }}
        aria-invalid={wrong === 'password' ? true : undefined}
        aria-describedby={problem ? 'new-account-error' : undefined}
      />
      {problem && <FormProblem id="new-account-error">{problem}</FormProblem>}
      <GlassButton type="submit" material="tinted" className={primaryButton} disabled={isPending}>
        {isPending ? pending : action}
      </GlassButton>
    </form>
  )
}
