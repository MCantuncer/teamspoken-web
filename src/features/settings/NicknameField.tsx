import { type FormEvent, useState } from 'react'
import { useMe, useUpdateMe } from '@/api/queries'
import { fieldClass } from '@/components/Dialog'
import { Face } from '@/components/Face'
import { toast } from '@/components/liquid-glass/glass-toast'

export function NicknameField() {
  const me = useMe().data
  const current = me?.nickname ?? ''
  const [nickname, setNickname] = useState(current)
  const update = useUpdateMe()
  const changed = nickname.trim().length >= 2 && nickname.trim() !== current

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
    <form onSubmit={save} className="flex flex-col gap-2">
      <label htmlFor="settings-nickname" className="text-[13px] text-(--ts-text-2)">
        Nickname
      </label>
      <div className="flex items-center gap-3">
        {me && <Face userId={me.id} name={nickname || me.nickname} size={32} />}
        <input
          id="settings-nickname"
          className={fieldClass}
          required
          minLength={2}
          maxLength={32}
          autoComplete="nickname"
          value={nickname}
          onChange={(event) => setNickname(event.target.value)}
        />
        <button
          type="submit"
          disabled={!changed || update.isPending}
          className="h-10 shrink-0 rounded-full bg-white/10 px-4 text-[13px] font-medium outline-none hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-(--ts-accent) disabled:opacity-40"
        >
          Save
        </button>
      </div>
    </form>
  )
}
