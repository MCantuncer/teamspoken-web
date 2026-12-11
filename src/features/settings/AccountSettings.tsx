import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, type ReactNode, useState } from 'react'
import { errorCode } from '@/api/client'
import { api } from '@/api/endpoints'
import { keys, useMe } from '@/api/queries'
import type { Account, Me } from '@/api/types'
import { fieldClass } from '@/components/Dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import { textAction } from '@/features/auth/CenteredCard'
import { PASSWORD_MIN, PasswordInput } from '@/features/auth/PasswordInput'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const saveButton =
  'h-10 shrink-0 rounded-full bg-white/10 px-4 text-[13px] font-medium outline-none transition-[background-color,scale] duration-150 hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:scale-[0.97] disabled:opacity-40 disabled:active:scale-100'

const why = (error: Error) => {
  switch (errorCode(error)) {
    case 'wrong_password':
      return 'Your current password isn’t right.'
    case 'email_taken':
      return 'That email already has an account.'
  }
  return error.message
}

function useSetAccount() {
  const client = useQueryClient()
  return (patch: Partial<Account>) =>
    client.setQueryData<Me | null>(
      keys.me,
      (me) => me?.account && { ...me, account: { ...me.account, ...patch } },
    )
}

/** Email and password: how this account logs in. Accounts made before emails add both at once. */
export function AccountSettings() {
  const account = useMe().data?.account
  if (!account) return null
  if (!account.email && !account.hasPassword) return <FirstLogin />
  return (
    <>
      <EmailField account={account} />
      <PasswordField first={!account.hasPassword} />
    </>
  )
}

function Section({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-[13px] text-(--ts-text-2)">
        {label}
      </label>
      {children}
    </div>
  )
}

function FirstLogin() {
  const setAccount = useSetAccount()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const ready = EMAIL.test(email.trim()) && [...password].length >= PASSWORD_MIN
  const save = useMutation({
    mutationFn: async () => {
      const account = await api.setEmail({ email: email.trim() })
      setAccount(account)
      await api.setPassword({ newPassword: password })
      setAccount({ hasPassword: true })
    },
    onSuccess: () =>
      toast.success('You can log in anywhere now', { description: 'Check your email to confirm it.' }),
    onError: (error) => toast.error('Not saved', { description: why(error) }),
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (ready && !save.isPending) save.mutate()
  }
  return (
    <form onSubmit={submit}>
      <Section id="settings-email" label="Log in">
        <p className="text-[13px] leading-5 text-(--ts-text-3)">
          Add an email and a password ({PASSWORD_MIN}+ characters) to log in on any device.
        </p>
        <input
          id="settings-email"
          type="email"
          className={fieldClass}
          autoComplete="username"
          inputMode="email"
          maxLength={254}
          placeholder="Email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
          <div className="min-w-0 flex-1">
            <PasswordInput
              aria-label="Password"
              autoComplete="new-password"
              placeholder="Password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          <button
            type="submit"
            disabled={!ready || save.isPending}
            className={`${saveButton} self-end sm:self-auto`}
          >
            Save
          </button>
        </div>
      </Section>
    </form>
  )
}

function EmailField({ account }: { account: Account }) {
  const setAccount = useSetAccount()
  const [email, setEmail] = useState(account.email ?? '')
  const [password, setPassword] = useState('')
  const changed = email.trim().toLowerCase() !== (account.email ?? '').toLowerCase()
  const needsPassword = changed && account.hasPassword
  const ready = changed && EMAIL.test(email.trim()) && (!needsPassword || password.length > 0)

  const save = useMutation({
    mutationFn: () =>
      api.setEmail({ email: email.trim(), ...(account.hasPassword ? { currentPassword: password } : {}) }),
    onSuccess: (next) => {
      setAccount(next)
      setPassword('')
      toast.success('Email changed', { description: `Check ${next.email} to confirm it.` })
    },
    onError: (error) => toast.error('Email not changed', { description: why(error) }),
  })
  const resend = useMutation({
    mutationFn: api.resendVerification,
    onSuccess: ({ sent }) =>
      sent
        ? toast.success('Link sent', { description: `Check ${account.email}.` })
        : toast.info('Link already sent', { description: 'Wait a minute before asking again.' }),
    onError: (error) => toast.error('Link not sent', { description: why(error) }),
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (ready && !save.isPending) save.mutate()
  }

  return (
    <form onSubmit={submit}>
      <Section id="settings-email" label="Email">
        <div className="flex items-center gap-3">
          <input
            id="settings-email"
            type="email"
            className={fieldClass}
            autoComplete="username"
            inputMode="email"
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <button type="submit" disabled={!ready || save.isPending} className={saveButton}>
            Save
          </button>
        </div>
        {needsPassword && (
          <PasswordInput
            aria-label="Current password"
            autoComplete="current-password"
            placeholder="Current password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        )}
        {!changed && account.email && !account.emailVerified && (
          <p className="flex flex-wrap items-center gap-x-3 pl-4 text-[13px] leading-5 text-(--ts-text-3)">
            <span>Not confirmed yet.</span>
            <button
              type="button"
              disabled={resend.isPending}
              onClick={() => resend.mutate()}
              className={textAction}
            >
              Send link again
            </button>
          </p>
        )}
      </Section>
    </form>
  )
}

/** Sets the first password or changes it; either way the server logs out the account's other devices. */
function PasswordField({ first }: { first: boolean }) {
  const setAccount = useSetAccount()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const ready = [...next].length >= PASSWORD_MIN && (first || current.length > 0)

  const save = useMutation({
    mutationFn: () =>
      api.setPassword(first ? { newPassword: next } : { currentPassword: current, newPassword: next }),
    onSuccess: () => {
      setAccount({ hasPassword: true })
      setCurrent('')
      setNext('')
      toast.success(first ? 'Password set' : 'Password changed', {
        description: 'Other devices were logged out.',
      })
    },
    onError: (error) => toast.error('Password not saved', { description: why(error) }),
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (ready && !save.isPending) save.mutate()
  }

  return (
    <form onSubmit={submit}>
      <Section id={first ? 'settings-new-password' : 'settings-current-password'} label="Password">
        <p className="text-[13px] leading-5 text-(--ts-text-3)">
          {PASSWORD_MIN}+ characters. Changing it logs out your other devices.
        </p>
        {!first && (
          <PasswordInput
            id="settings-current-password"
            autoComplete="current-password"
            placeholder="Current password"
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
          />
        )}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
          <div className="min-w-0 flex-1">
            <PasswordInput
              id="settings-new-password"
              aria-label={first ? 'Password' : 'New password'}
              autoComplete="new-password"
              placeholder={first ? 'Password' : 'New password'}
              value={next}
              onChange={(event) => setNext(event.target.value)}
            />
          </div>
          <button
            type="submit"
            disabled={!ready || save.isPending}
            className={`${saveButton} self-end sm:self-auto`}
          >
            {first ? 'Set' : 'Change'}
          </button>
        </div>
      </Section>
    </form>
  )
}
