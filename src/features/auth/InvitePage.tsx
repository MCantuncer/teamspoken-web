import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError, errorCode } from '@/api/client'
import { api } from '@/api/endpoints'
import { keys, upsertChannel, useMe } from '@/api/queries'
import type { WorkProfile } from '@/api/types'
import { ChannelTile } from '@/components/ChannelTile'
import { GlassButton } from '@/components/liquid-glass'
import { draftOf, readDraft, type WorkDraft, WorkProfileFields } from '@/features/work/WorkProfileFields'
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

  const [draft, setDraft] = useState<WorkDraft>(() => draftOf(null))
  const [missing, setMissing] = useState<'firstName' | 'lastName' | null>(null)
  // A new account for a Work channel: its nickname and password wait here for the work profile.
  const [newAccount, setNewAccount] = useState<NewAccount | null>(null)

  /** The work profile from the fields, or null after pointing at what is missing. */
  const readProfile = (): WorkProfile | null => {
    const read = readDraft(draft)
    setMissing(read.missing ?? null)
    if (read.missing) document.querySelector<HTMLInputElement>(`[data-work-field="${read.missing}"]`)?.focus()
    return read.profile ?? null
  }

  const join = useMutation({
    mutationFn: (account: NewAccount & { workProfile?: WorkProfile }) => api.join(code, account),
    onSuccess: ({ user, channel }) => {
      client.setQueryData(keys.me, user)
      void client.invalidateQueries({ queryKey: keys.me })
      client.setQueryData(keys.channels, [channel])
      void client.invalidateQueries({ queryKey: keys.channels })
      navigate(`/c/${channel.id}`, { replace: true })
    },
  })

  const accept = useMutation({
    mutationFn: async (workProfile: WorkProfile | null) => {
      if (workProfile) {
        const saved = await api.setWorkProfile(workProfile)
        client.setQueryData(keys.me, (old: typeof me.data) => old && { ...old, workProfile: saved })
      }
      return api.acceptInvite(code)
    },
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
    const go = () => {
      if (!needsProfile) return accept.mutate(null)
      const profile = readProfile()
      if (profile) accept.mutate(profile)
    }
    const submit = (event: FormEvent) => {
      event.preventDefault()
      go()
    }
    return (
      <CenteredCard
        lead={lead}
        color={channel.color}
        title={`Join ${channel.name}`}
        description={
          needsProfile
            ? 'Work channels show your real name. You fill this in once, and every Work channel you join uses it.'
            : `You’re signed in as ${me.data.nickname}.`
        }
      >
        {needsProfile && (
          <form id="work-profile" noValidate onSubmit={submit} data-work-profile>
            <WorkProfileFields
              draft={draft}
              onChange={setDraft}
              nickname={me.data.nickname}
              missing={missing}
            />
          </form>
        )}
        {accept.isError && (
          <p role="alert" className="text-[13px] text-(--ts-text-2)">
            {errorCode(accept.error) === 'invalid_invite'
              ? 'This invite was just used up.'
              : accept.error.message}
          </p>
        )}
        <GlassButton material="tinted" className={primaryButton} disabled={accept.isPending} onClick={go}>
          {accept.isPending ? 'Joining…' : `Join ${channel.name}`}
        </GlassButton>
      </CenteredCard>
    )
  }

  if (newAccount) {
    const submit = (event: FormEvent) => {
      event.preventDefault()
      const workProfile = readProfile()
      if (workProfile) join.mutate({ ...newAccount, workProfile })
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
            draft={draft}
            onChange={setDraft}
            nickname={newAccount.nickname}
            missing={missing}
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
