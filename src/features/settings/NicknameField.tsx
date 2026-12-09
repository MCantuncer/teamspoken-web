import { Field, FieldLabel } from '@ui-sdk/react/field'
import { type FormEvent, useState } from 'react'
import { useMe, useUpdateMe } from '@/api/queries'
import { GlassButton } from '@/components/liquid-glass'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { toast } from '@/components/liquid-glass/glass-toast'

export function NicknameField() {
  const current = useMe().data?.user.nickname ?? ''
  const [nickname, setNickname] = useState(current)
  const update = useUpdateMe()
  const changed = nickname.trim() !== '' && nickname.trim() !== current

  const save = (event: FormEvent) => {
    event.preventDefault()
    if (!changed) return
    update.mutate(
      { nickname: nickname.trim() },
      {
        onSuccess: () => toast.success('Nickname saved'),
        onError: (error) => toast.error('Nickname not saved', { description: error.message }),
      },
    )
  }

  return (
    <form onSubmit={save}>
      <Field name="nickname" className="flex flex-col gap-2">
        <FieldLabel className="text-sm font-medium">Nickname</FieldLabel>
        <div className="flex items-center gap-2">
          <GlassInput
            className="min-w-0 flex-1"
            required
            minLength={2}
            maxLength={32}
            autoComplete="nickname"
            clearLabel="Clear nickname"
            value={nickname}
            onValueChange={(value) => setNickname(value)}
          />
          <GlassButton type="submit" disabled={!changed || update.isPending}>
            Save
          </GlassButton>
        </div>
      </Field>
    </form>
  )
}
