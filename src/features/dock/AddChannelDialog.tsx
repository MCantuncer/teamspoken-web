import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { useNavigate } from 'react-router'
import { errorCode } from '@/api/client'
import { api } from '@/api/endpoints'
import { keys, useChannelMutations, useMe } from '@/api/queries'
import type { ChannelKind } from '@/api/types'
import {
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  fieldClass,
  mainAnswer,
} from '@/components/Dialog'
import { GlassDialog } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import { textAction } from '@/features/auth/CenteredCard'
import { useWorkProfileFlow } from '@/features/work/useWorkProfileFlow'
import { WorkEmailCode } from '@/features/work/WorkEmailCode'
import { WorkProfileFields } from '@/features/work/WorkProfileFields'
import { submitButton } from '@/features/work/WorkProfileSetting'
import type { DialogController } from '@/lib/dialog'
import { ChannelKindPicker } from './ChannelKindPicker'

/** The code from a pasted invite: a whole link (`…/invite/<code>`) or the code alone. */
export function inviteCodeFrom(input: string): string | null {
  const text = input.trim()
  const fromLink = /\/invite\/([A-Za-z0-9_-]+)/.exec(text)
  if (fromLink?.[1]) return fromLink[1]
  return /^[A-Za-z0-9_-]{6,}$/.test(text) ? text : null
}

const secondary =
  'inline-flex h-10 shrink-0 cursor-pointer items-center justify-center rounded-full px-4 text-[13px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent) disabled:cursor-not-allowed disabled:opacity-40'

/** "+" in the dock: create a channel, or join one with an invite link or code. */
export function AddChannelDialog({ controller }: { controller: DialogController }) {
  const { create, accept } = useChannelMutations()
  const navigate = useNavigate()
  const client = useQueryClient()
  const me = useMe().data
  const account = me?.account
  const [name, setName] = useState('')
  const [invite, setInvite] = useState('')
  const [inviteError, setInviteError] = useState<string | null>(null)
  // Creating asks one more thing on its own page: what the channel is for.
  const [asking, setAsking] = useState(false)
  const [kind, setKind] = useState<ChannelKind>('friends')
  // A Work channel needs a work profile first: asked on a page of its own, once.
  const [profileFor, setProfileFor] = useState<null | { to: 'create' } | { to: 'join'; code: string }>(null)
  // Runs after the profile (and its email's code) are through; the action is defined below.
  const flow = useWorkProfileFlow({
    me,
    done: () => (profileFor?.to === 'join' ? joinWith(profileFor.code) : createChannel(undefined, true)),
  })

  const reset = () => {
    setAsking(false)
    setKind('friends')
    setProfileFor(null)
    flow.reset()
    setName('')
    setInvite('')
    setInviteError(null)
    // The email may have been confirmed since, from a phone's mail app say.
    void client.invalidateQueries({ queryKey: keys.me })
  }

  const resend = useMutation({
    mutationFn: api.resendVerification,
    onSuccess: ({ sent }) =>
      sent
        ? toast.success('Link sent', { description: `Check ${account?.email}.` })
        : toast.info('Link already sent', { description: 'Wait a minute before asking again.' }),
    onError: (error) => toast.error('Link not sent', { description: error.message }),
  })

  const next = (event: FormEvent) => {
    event.preventDefault()
    if (name.trim()) setAsking(true)
  }

  const askProfile = (then: NonNullable<typeof profileFor>) => {
    flow.reset()
    setProfileFor(then)
  }

  /** `profiled`: the work profile was just saved (this render's `me` does not have it yet). */
  const createChannel = (event?: FormEvent, profiled = false) => {
    event?.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    if (kind === 'work' && !me?.workProfile && !profiled) return askProfile({ to: 'create' })
    create.mutate(
      { name: trimmed, kind },
      {
        onSuccess: (channel) => {
          controller.setOpen(false)
          navigate(`/c/${channel.id}`)
        },
        onError: (error) => {
          if (errorCode(error) === 'work_profile_required') return askProfile({ to: 'create' })
          if (errorCode(error) === 'email_unconfirmed') void client.invalidateQueries({ queryKey: keys.me })
          toast.error('Channel not created', { description: error.message })
        },
      },
    )
  }

  const joinWith = (code: string) =>
    accept.mutate(code, {
      onSuccess: (channel) => {
        controller.setOpen(false)
        navigate(`/c/${channel.id}`)
        toast.success(`You joined ${channel.name}`)
      },
      onError: (error) => {
        if (errorCode(error) === 'work_profile_required') return askProfile({ to: 'join', code })
        setProfileFor(null)
        setInviteError('This invite doesn’t work. It may have expired or been used up.')
      },
    })

  const join = (event: FormEvent) => {
    event.preventDefault()
    const code = inviteCodeFrom(invite)
    if (!code) {
      setInviteError('Paste an invite link or its code.')
      return
    }
    joinWith(code)
  }

  if (profileFor) {
    const busy = flow.busy || create.isPending || accept.isPending
    const action = profileFor.to === 'join' ? 'Join channel' : 'Create channel'
    const submit = (event: FormEvent) => {
      event.preventDefault()
      void flow.submit()
    }
    return (
      <GlassDialog controller={controller} onOpenChange={(open) => open && reset()}>
        <DialogContent className="w-[min(40rem,calc(100%-2rem))]">
          <DialogTitle>{flow.pending ? 'Confirm your work email' : 'Your work profile'}</DialogTitle>
          {!flow.pending && (
            <DialogDescription>
              Work channels show your real name. You fill this in once, and every Work channel you join uses
              it.
            </DialogDescription>
          )}
          {flow.pending ? (
            <WorkEmailCode
              email={flow.pending}
              formId="work-code-add"
              problem={flow.problem}
              onConfirm={(code) => void flow.confirm(code)}
              onResend={() => flow.resend()}
              onLater={flow.later}
            />
          ) : (
            <form id="work-profile-add" noValidate onSubmit={submit} data-work-profile>
              <WorkProfileFields
                draft={flow.draft}
                onChange={flow.setDraft}
                nickname={me?.nickname}
                missing={flow.missing}
                signInEmail={flow.signInEmail}
              />
              {flow.problem && (
                <p role="alert" className="mt-3 text-[13px] leading-5 text-(--ts-text-2)">
                  {flow.problem}
                </p>
              )}
            </form>
          )}
          <DialogFooter>
            <button
              type="button"
              onClick={() => setProfileFor(null)}
              className={`${secondary} flex-1 bg-white/10 text-(--ts-text) hover:bg-white/15`}
            >
              Back
            </button>
            <button
              type="submit"
              form={flow.pending ? 'work-code-add' : 'work-profile-add'}
              disabled={busy}
              className={`${submitButton} ${mainAnswer}`}
            >
              {flow.pending ? 'Confirm' : action}
            </button>
          </DialogFooter>
        </DialogContent>
      </GlassDialog>
    )
  }

  if (asking)
    return (
      <GlassDialog controller={controller} onOpenChange={(open) => open && reset()}>
        <DialogContent className="w-[min(40rem,calc(100%-2rem))]">
          <DialogTitle>What is {name.trim()} for?</DialogTitle>
          <DialogDescription>
            It sets what the channel starts with. Each part can be switched later in Channel settings.
          </DialogDescription>
          <form className="flex flex-col gap-4" onSubmit={createChannel}>
            <ChannelKindPicker value={kind} onChange={setKind} />
            <DialogFooter>
              <button
                type="button"
                onClick={() => setAsking(false)}
                className={`${secondary} flex-1 bg-white/10 text-(--ts-text) hover:bg-white/15`}
              >
                Back
              </button>
              <button
                type="submit"
                disabled={create.isPending}
                className={`${secondary} flex-1 ${mainAnswer}`}
              >
                Create channel
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </GlassDialog>
    )

  return (
    <GlassDialog controller={controller} onOpenChange={(open) => open && reset()}>
      <DialogContent>
        <DialogTitle>Add a channel</DialogTitle>
        <DialogDescription>Start a new one for a group, or join one you were invited to.</DialogDescription>
        {account && !account.emailVerified ? (
          // Anyone can sign up, so a channel of one's own waits for a confirmed email.
          <div className="flex flex-col gap-2">
            <p className="text-[13px] text-(--ts-text-2)">Create a channel</p>
            <p className="text-[13px] leading-5 text-(--ts-text-3)">
              {account.email
                ? `Confirm your email first. The link went to ${account.email}.`
                : 'Add an email in Settings and confirm it first.'}
            </p>
            {account.email && (
              <button
                type="button"
                disabled={resend.isPending}
                onClick={() => resend.mutate()}
                className={textAction}
              >
                Send link again
              </button>
            )}
          </div>
        ) : (
          <form className="flex flex-col gap-2" onSubmit={next}>
            <label htmlFor="new-channel" className="text-[13px] text-(--ts-text-2)">
              Create a channel
            </label>
            <div className="flex gap-2">
              <input
                id="new-channel"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Channel name"
                maxLength={50}
                autoComplete="off"
                className={fieldClass}
              />
              <button
                type="submit"
                disabled={!name.trim() || create.isPending}
                className={`${secondary} ${mainAnswer}`}
              >
                Next
              </button>
            </div>
          </form>
        )}
        <div aria-hidden className="h-px bg-white/[0.08]" />
        <form className="flex flex-col gap-2" onSubmit={join}>
          <label htmlFor="invite-link" className="text-[13px] text-(--ts-text-2)">
            Join with an invite
          </label>
          <div className="flex gap-2">
            <input
              id="invite-link"
              value={invite}
              onChange={(event) => {
                setInvite(event.target.value)
                setInviteError(null)
              }}
              placeholder="Paste an invite link"
              autoComplete="off"
              aria-invalid={inviteError ? true : undefined}
              aria-describedby={inviteError ? 'invite-error' : undefined}
              className={fieldClass}
            />
            <button
              type="submit"
              disabled={!invite.trim() || accept.isPending}
              className={`${secondary} bg-white/10 text-(--ts-text) hover:bg-white/15`}
            >
              Join
            </button>
          </div>
          {inviteError && (
            <p id="invite-error" role="alert" className="text-[13px] text-(--ts-text-2)">
              {inviteError}
            </p>
          )}
        </form>
        <DialogFooter>
          <DialogCancel>Close</DialogCancel>
        </DialogFooter>
      </DialogContent>
    </GlassDialog>
  )
}
