import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError, errorCode } from '@/api/client'
import { api } from '@/api/endpoints'
import { keys, upsertChannel, useMe } from '@/api/queries'
import type { WorkProfileInput } from '@/api/types'
import { ChannelTile } from '@/components/ChannelTile'
import { GlassButton } from '@/components/liquid-glass'
import { useWorkProfileFlow } from '@/features/work/useWorkProfileFlow'
import { WorkEmailCode } from '@/features/work/WorkEmailCode'
import { WorkProfileFields } from '@/features/work/WorkProfileFields'
import { CenteredCard, FormProblem, inlineLink, primaryButton, textAction } from './CenteredCard'
import { type NewAccount, NewAccountForm } from './NewAccountForm'

/**
 * `/invite/:code`: names the channel; a new user picks a nickname and a password, a signed-in
 * one just joins. Someone with an account on another device logs in first and comes back here.
 * A Work channel also asks for a work profile, once: a new account gives it right after its
 * nickname and password, a signed-in one with none yet gives it above the Join button.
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

  // A new account for a Work channel: its nickname and password wait here for the work profile.
  const [newAccount, setNewAccount] = useState<NewAccount | null>(null)
  // Signed in: the profile (and a new work email's code) go first, then the join.
  const flow = useWorkProfileFlow({ me: me.data, done: () => accept.mutate() })
  // A new account saves its profile with the sign-up, without a work email yet.
  const fresh = useWorkProfileFlow({ me: null, done: () => {}, withEmail: false })

  const join = useMutation({
    mutationFn: (account: NewAccount & { workProfile?: WorkProfileInput }) => api.join(code, account),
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
      <ChannelTile channel={{ ...channel, id: channel.id ?? code }} size={40} />
      <span className="text-[13px] text-(--ts-text-2)">You’re invited</span>
    </div>
  )

  const work = channel.kind === 'work'

  if (me.data) {
    const needsProfile = work && !me.data.workProfile
    const codeStep = needsProfile && flow.pending
    const go = () => (needsProfile ? void flow.submit() : accept.mutate())
    const submit = (event: FormEvent) => {
      event.preventDefault()
      go()
    }
    return (
      <CenteredCard
        lead={lead}
        color={channel.color}
        title={codeStep ? 'Confirm your work email' : `Join ${channel.name}`}
        description={
          codeStep
            ? undefined
            : needsProfile
              ? 'Work channels show your real name. You fill this in once, and every Work channel you join uses it.'
              : `You’re signed in as ${me.data.nickname}.`
        }
      >
        {codeStep ? (
          <WorkEmailCode
            email={flow.pending ?? ''}
            formId="work-code-invite"
            problem={flow.problem}
            onConfirm={(code) => void flow.confirm(code)}
            onResend={() => flow.resend()}
            onLater={flow.later}
          />
        ) : (
          needsProfile && (
            <form id="work-profile" noValidate onSubmit={submit} data-work-profile>
              <WorkProfileFields
                draft={flow.draft}
                onChange={flow.setDraft}
                nickname={me.data.nickname}
                missing={flow.missing}
                signInEmail={flow.signInEmail}
              />
            </form>
          )
        )}
        {(accept.isError || (!codeStep && flow.problem)) && (
          <p role="alert" className="text-[13px] text-(--ts-text-2)">
            {accept.isError
              ? errorCode(accept.error) === 'invalid_invite'
                ? 'This invite was just used up.'
                : accept.error.message
              : flow.problem}
          </p>
        )}
        <GlassButton
          type={codeStep ? 'submit' : 'button'}
          form={codeStep ? 'work-code-invite' : undefined}
          material="tinted"
          className={primaryButton}
          disabled={accept.isPending || flow.busy}
          onClick={codeStep ? undefined : go}
        >
          {accept.isPending ? 'Joining…' : codeStep ? 'Confirm and join' : `Join ${channel.name}`}
        </GlassButton>
      </CenteredCard>
    )
  }

  if (newAccount) {
    const submit = (event: FormEvent) => {
      event.preventDefault()
      const read = fresh.read()
      if (read) join.mutate({ ...newAccount, workProfile: read.profile })
    }
    return (
      <CenteredCard
        lead={lead}
        color={channel.color}
        title="Your work profile"
        description={`${channel.name} is a Work channel, so it shows your real name. Every Work channel you join uses this.`}
      >
        <form className="flex flex-col gap-4" noValidate onSubmit={submit} data-work-profile>
          <WorkProfileFields
            draft={fresh.draft}
            onChange={fresh.setDraft}
            nickname={newAccount.nickname}
            missing={fresh.missing}
            showEmail={false}
          />
          {join.isError && <FormProblem id="work-join-problem">{join.error.message}</FormProblem>}
          <GlassButton type="submit" material="tinted" className={primaryButton} disabled={join.isPending}>
            {join.isPending ? 'Joining…' : `Join ${channel.name}`}
          </GlassButton>
        </form>
        <button type="button" className={textAction} onClick={() => setNewAccount(null)}>
          Back
        </button>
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
        onSubmit={(account) => (work ? setNewAccount(account) : join.mutate(account))}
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
