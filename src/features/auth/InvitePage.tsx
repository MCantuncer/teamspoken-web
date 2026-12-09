import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Field, FieldLabel } from '@ui-sdk/react/field'
import { type FormEvent, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ApiError } from '@/api/client'
import { api } from '@/api/endpoints'
import { keys, rememberGroupName } from '@/api/queries'
import { GlassButton } from '@/components/liquid-glass'
import { GlassInput, GlassInputError } from '@/components/liquid-glass/glass-input'
import { CenteredCard } from './CenteredCard'

const NICKNAME_MAX = 32

export function InvitePage() {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const client = useQueryClient()
  const [nickname, setNickname] = useState('')

  const invite = useQuery({
    queryKey: ['invite', code],
    queryFn: () => api.checkInvite(code),
    retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
  })

  const join = useMutation({
    mutationFn: () => api.join(code, nickname.trim()),
    onSuccess: (user) => {
      const groupName = invite.data?.groupName ?? 'TeamSpoken'
      rememberGroupName(groupName)
      client.setQueryData(keys.me, { user, groupName })
      navigate('/', { replace: true })
    },
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (nickname.trim()) join.mutate()
  }

  if (invite.isPending) {
    return <CenteredCard title="Checking your invite…" />
  }

  if (invite.isError && !(invite.error instanceof ApiError && invite.error.status < 500)) {
    return (
      <CenteredCard
        title="Can’t reach TeamSpoken"
        description="The server didn’t answer. Check your connection and try again."
      >
        <GlassButton size="lg" className="w-full" onClick={() => void invite.refetch()}>
          Try again
        </GlassButton>
      </CenteredCard>
    )
  }

  if (!invite.data?.valid) {
    return (
      <CenteredCard
        title="This invite doesn’t work"
        description="It may have expired or been used up. Ask a friend in the group for a fresh link."
      />
    )
  }

  const groupName = invite.data.groupName ?? 'your friends'

  return (
    <CenteredCard
      title={`Join ${groupName}`}
      description="Pick the name your friends will see. You can change it later."
    >
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <Field name="nickname" className="flex flex-col gap-2">
          <FieldLabel className="text-sm font-medium text-white/75">Nickname</FieldLabel>
          <GlassInput
            size="lg"
            className="w-full"
            required
            autoFocus
            autoComplete="nickname"
            minLength={2}
            maxLength={NICKNAME_MAX}
            placeholder="What should we call you?"
            clearLabel="Clear nickname"
            value={nickname}
            onValueChange={(value) => setNickname(value)}
          />
          <GlassInputError match="valueMissing">Pick a nickname first.</GlassInputError>
          <GlassInputError match="tooShort">Use at least 2 characters.</GlassInputError>
        </Field>
        {join.isError && (
          <p role="alert" className="text-sm text-rose-300">
            {join.error instanceof ApiError && join.error.code === 'nickname_taken'
              ? 'That nickname is taken. Try another.'
              : join.error.message || 'Could not join. Try again.'}
          </p>
        )}
        <GlassButton
          type="submit"
          size="lg"
          material="tinted"
          className="w-full bg-accent text-neutral-950"
          disabled={join.isPending}
        >
          {join.isPending ? 'Joining…' : 'Join'}
        </GlassButton>
      </form>
    </CenteredCard>
  )
}
