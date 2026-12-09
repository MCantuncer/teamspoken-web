import { type FormEvent, useState } from 'react'
import { useNavigate } from 'react-router'
import { useRoomMutations } from '@/api/queries'
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import type { DialogController } from '@/lib/dialog'

type Props = {
  controller: DialogController
} & ({ mode: 'create' } | { mode: 'rename'; roomId: string; currentName: string })

const NAME_MAX = 50

/** Names a new room, or renames one. Owner only. */
export function RoomNameDialog(props: Props) {
  const { create, rename } = useRoomMutations()
  const navigate = useNavigate()
  const initial = props.mode === 'rename' ? props.currentName : ''
  const [key, setKey] = useState(0)

  const submit = (event: FormEvent<HTMLFormElement>) => {
    const name = String(new FormData(event.currentTarget).get('name') ?? '').trim()
    if (!name) return
    if (props.mode === 'create') {
      create.mutate(name, {
        onSuccess: (room) => navigate(`/rooms/${room.id}`),
        onError: (error) => toast.error('Room not created', { description: error.message }),
      })
    } else if (name !== props.currentName) {
      rename.mutate(
        { id: props.roomId, name },
        { onError: (error) => toast.error('Room not renamed', { description: error.message }) },
      )
    }
  }

  return (
    <GlassDialog controller={props.controller} onOpenChange={(open) => open && setKey((k) => k + 1)}>
      <GlassDialogContent>
        <GlassDialogTitle>{props.mode === 'create' ? 'New Room' : 'Rename Room'}</GlassDialogTitle>
        <GlassDialogDescription>
          {props.mode === 'create'
            ? 'Every room has its own voice call and chat.'
            : 'Everyone in the group will see the new name.'}
        </GlassDialogDescription>
        <form key={key} method="dialog" className="flex flex-col gap-4" onSubmit={submit}>
          <input
            name="name"
            aria-label="Room name"
            placeholder="Room name"
            defaultValue={initial}
            required
            maxLength={NAME_MAX}
            autoComplete="off"
            className="-mx-2 h-12 rounded-full bg-current/8 px-5 outline-none placeholder:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3291FF]"
          />
          <GlassDialogFooter>
            <GlassDialogClose>Cancel</GlassDialogClose>
            <GlassDialogClose type="submit" variant="solid">
              {props.mode === 'create' ? 'Create' : 'Save'}
            </GlassDialogClose>
          </GlassDialogFooter>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  )
}
