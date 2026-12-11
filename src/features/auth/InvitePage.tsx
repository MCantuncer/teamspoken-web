import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError, errorCode } from '@/api/client'
import { api } from '@/api/endpoints'
import { keys, upsertChannel, useMe } from '@/api/queries'
import { fieldClass } from '@/components/Dialog'
import { GlassButton } from '@/components/liquid-glass'
import { markClass } from '@/features/dock/ChannelMark'
import { CenteredCard, FormProblem, inlineLink, primaryButton } from './CenteredCard'
import { describeAuthError } from './errors'
import { PASSWORD_MIN, PasswordInput } from './PasswordInput'

const NICKNAME_MIN = 2
const NICKNAME_MAX = 32

type Field = 'nickname' | 'email' | 'password'

/**
 * `/invite/:code`: names the channel; a new user picks a nickname and a password, a signed-in
 * one just joins. Someone with an account on another device logs in first and comes back here.
 */
export function InvitePage() {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const client = useQueryClient()
  const me = useMe()
  const [nickname, setNickname] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [tooShort, setTooShort] = useState<Field | null>(null)

  const invite = useQuery({
    queryKey: ['invite', code],
    queryFn: () => api.checkInvite(code),
    retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
  })

  const join = useMutation({
    mutationFn: () => api.join(code, { nickname: nickname.trim(), email: email.trim(), password }),
    onSuccess: ({ user, channel }) => {
      client.setQueryData(keys.me, user)
      void client.invalidateQueries({ queryKey: keys.me })
      client.setQueryData(keys.channels, [channel])
      void client.invalidateQueries({ queryKey: keys.channels })
      navigate(`/c/${channel.id}`, { replace: true })
    },
  })

  const accept = useMutation({
    mutationFn: () => api.acceptInvite(code),
    onSuccess: (channel) => {
      upsertChannel(client, channel)
      void client.invalidateQueries({ queryKey: keys.channels })
      navigate(`/c/${channel.id}`, { replace: true })
    },
  })

  if (invite.isPending || me.isPending) return <CenteredCard title="Checking your invite…" />

  if (invite.isError && !(invite.error instanceof ApiError && invite.error.status < 500)) {
    return (
      <CenteredCard
        title="Can’t reach Speik"
        description="The server didn’t answer. Check your connection and try again."
      >
        <GlassButton material="tinted" className={primaryButton} onClick={() => void invite.refetch()}>
          Try again
        </GlassButton>
      </CenteredCard>
    )
  }

  if (!invite.data?.valid) {
    return (
      <CenteredCard
        title="This invite doesn’t work"
        description="It may have expired or been used up. Ask someone in the channel for a fresh link."
      />
    )
  }

  const channel = invite.data.channel
  const lead = (
    <div className="flex items-center gap-3">
      <span aria-hidden className={markClass(true)}>
        {channel.initials}
      </span>
      <span className="text-[13px] text-(--ts-text-2)">You’re invited</span>
    </div>
  )

  if (me.data) {
    return (
      <CenteredCard
        lead={lead}
        color={channel.color}
        title={`Join ${channel.name}`}
        description={`You’re signed in as ${me.data.nickname}.`}
      >
        {accept.isError && (
          <p role="alert" className="text-[13px] text-(--ts-text-2)">
            {errorCode(accept.error) === 'invalid_invite'
              ? 'This invite was just used up.'
              : accept.error.message}
          </p>
        )}
        <GlassButton
          material="tinted"
          className={primaryButton}
          disabled={accept.isPending}
          onClick={() => accept.mutate()}
        >
          {accept.isPending ? 'Joining…' : `Join ${channel.name}`}
        </GlassButton>
      </CenteredCard>
    )
  }

  // The button stays live (a greyed-out one reads as a broken page); a short field gets a line.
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
    if (!short) return join.mutate()
    event.currentTarget.querySelector<HTMLInputElement>(`#${short}`)?.focus()
  }
  const failed: Field | null = join.isError
    ? errorCode(join.error) === 'nickname_taken'
      ? 'nickname'
      : errorCode(join.error) === 'email_taken'
        ? 'email'
        : null
    : null
  const wrong = tooShort ?? failed
  const problem = tooShort
    ? {
        nickname: `Use at least ${NICKNAME_MIN} characters for your nickname.`,
        email: 'Enter a valid email.',
        password: `Use at least ${PASSWORD_MIN} characters for your password.`,
      }[tooShort]
    : join.isError
      ? errorCode(join.error) === 'nickname_taken'
        ? 'That nickname is taken. Try another.'
        : errorCode(join.error) === 'email_taken'
          ? 'That email already has an account. Log in instead.'
          : errorCode(join.error) === 'invalid_invite'
            ? 'This invite was just used up. Ask for a fresh link.'
            : describeAuthError(join.error)
      : null

  return (
    <CenteredCard
      lead={lead}
      color={channel.color}
      title={`Join ${channel.name}`}
      description="Pick the name people will see. Your email and password are how you log in."
    >
      <form className="flex flex-col gap-3" noValidate onSubmit={submit}>
        <label htmlFor="nickname" className="sr-only">
          Nickname
        </label>
        <input
          id="nickname"
          className={fieldClass}
          required
          // biome-ignore lint/a11y/noAutofocus: the page's one field, its one task.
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
          aria-describedby={problem ? 'join-error' : undefined}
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
          aria-describedby={problem ? 'join-error' : undefined}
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
          aria-describedby={problem ? 'join-error' : undefined}
        />
        {problem && <FormProblem id="join-error">{problem}</FormProblem>}
        <GlassButton type="submit" material="tinted" className={primaryButton} disabled={join.isPending}>
          {join.isPending ? 'Joining…' : 'Join'}
        </GlassButton>
      </form>
      <p className="text-[13px] leading-5 text-(--ts-text-3)">
        Already have an account?{' '}
        <Link
          to={`/login?next=${encodeURIComponent(`/invite/${code}`)}`}
          className={inlineLink}
          data-inline-link
        >
          Log in
        </Link>
      </p>
    </CenteredCard>
  )
}
