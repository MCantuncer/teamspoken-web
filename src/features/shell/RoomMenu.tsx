import { Delete02Icon, MoreHorizontalIcon, PencilEdit02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useRoomMutations } from '@/api/queries'
import type { Room } from '@/api/types'
import {
  createConfirm,
  createDialogController,
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from '@/components/liquid-glass/glass-dialog'
import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuSeparator,
  GlassDropdownMenuTrigger,
} from '@/components/liquid-glass/glass-dropdown-menu'
import { toast } from '@/components/liquid-glass/glass-toast'
import { RoomNameDialog } from './RoomNameDialog'

/** Owner actions for a room: rename and delete. */
export function RoomMenu({ room }: { room: Room }) {
  const [rename] = useState(() => createDialogController())
  const [confirmDelete] = useState(() => createConfirm())
  const { remove } = useRoomMutations()
  const navigate = useNavigate()

  const askDelete = async () => {
    if (!(await confirmDelete())) return
    remove.mutate(room.id, {
      onSuccess: () => navigate('/', { replace: true }),
      onError: (error) => toast.error('Room not deleted', { description: error.message }),
    })
  }

  return (
    <>
      <GlassDropdownMenu>
        <GlassDropdownMenuTrigger aria-label={`Options for ${room.name}`} className="w-10 !px-0">
          <HugeiconsIcon icon={MoreHorizontalIcon} />
        </GlassDropdownMenuTrigger>
        <GlassDropdownMenuContent align="end">
          <GlassDropdownMenuItem onSelect={() => void rename.open()}>
            <HugeiconsIcon icon={PencilEdit02Icon} />
            Rename
          </GlassDropdownMenuItem>
          <GlassDropdownMenuSeparator />
          <GlassDropdownMenuItem destructive onSelect={() => void askDelete()}>
            <HugeiconsIcon icon={Delete02Icon} />
            Delete
          </GlassDropdownMenuItem>
        </GlassDropdownMenuContent>
      </GlassDropdownMenu>

      <RoomNameDialog controller={rename} mode="rename" roomId={room.id} currentName={room.name} />

      <GlassDialog alert controller={confirmDelete.controller}>
        <GlassDialogContent>
          <GlassDialogTitle>Delete “{room.name}”?</GlassDialogTitle>
          <GlassDialogDescription>Its chat history goes with it. You can’t undo this.</GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>Cancel</GlassDialogClose>
            <GlassDialogClose variant="solid" value="confirm">
              Delete Room
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </>
  )
}
