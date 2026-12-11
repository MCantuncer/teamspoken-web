import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError, errorCode } from '@/api/client'
import { api } from '@/api/endpoints'
import { keys, upsertChannel, useMe } from '@/api/queries'
import { GlassButton } from '@/components/liquid-glass'
import { markClass } from '@/features/dock/ChannelMark'
import { CenteredCard, inlineLink, primaryButton } from './CenteredCard'
import { type NewAccount, NewAccountForm } from './NewAccountForm'

/**
 * `/invite/:code`: names the channel; a new user picks a nickname and a password, a signed-in
 * one just joins. Someone with an account on another device logs in first and comes back here.
 */
export function InvitePage() {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const client = useQueryClient()
  const me = useMe()

  const invite = useQuery({
    queryKey: ['invite', code],
    queryFn: () => api.checkInvite(code),
    retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
  })

  const join = useMutation({
    mutationFn: (account: NewAccount) => api.join(code, account),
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

  return (
    <CenteredCard
      lead={lead}
      color={channel.color}
      title={`Join ${channel.name}`}
      description="Pick the name people will see. Your email and password are how you log in."
    >
      <NewAccountForm
        action="Join"
        pending="Joining…"
        isPending={join.isPending}
        error={join.error}
        describe={(error) =>
          errorCode(error) === 'invalid_invite' ? 'This invite was just used up. Ask for a fresh link.' : null
        }
        onSubmit={(account) => join.mutate(account)}
      />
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
