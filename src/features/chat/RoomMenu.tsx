import { BubbleChatIcon, Delete02Icon, PencilEdit02Icon, SquareLock01Icon } from '@hugeicons/core-free-icons'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { canManage, useRoomMutations } from '@/api/queries'
import type { MyChannel, Room } from '@/api/types'
import { ConfirmDialog } from '@/components/Dialog'
import { createConfirm, createDialogController } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import { MoreMenu } from '@/components/Menu'
import { NameDialog } from '@/components/NameDialog'

/** The room's "…" for owner and admins: chat off or on, rename, delete. Members see none. */
export function RoomMenu({ channel, room }: { channel: MyChannel; room: Room }) {
  const navigate = useNavigate()
  const { update, remove } = useRoomMutations(channel.id)
  const [rename] = useState(() => createDialogController())
  const [confirmDelete] = useState(() => createConfirm())
  if (!canManage(channel.role)) return null

  const toggleChat = () =>
    update.mutate(
      { id: room.id, chatEnabled: !room.chatEnabled },
      {
        onSuccess: (next) =>
          toast.success(next.chatEnabled ? 'Chat is on' : 'Chat is off', {
            description: next.chatEnabled
              ? 'Everyone can write in this room.'
              : 'Only admins can write in this room.',
          }),
        onError: (error) => toast.error('Chat not changed', { description: error.message }),
      },
    )

  const askDelete = async () => {
    if (!(await confirmDelete())) return
    remove.mutate(room.id, {
      onSuccess: () => navigate(`/c/${channel.id}`, { replace: true }),
      onError: (error) => toast.error('Room not deleted', { description: error.message }),
    })
  }

  return (
    <>
      <MoreMenu
        label="Room options"
        className="-mr-2"
        actions={[
          room.chatEnabled
            ? { label: 'Turn chat off', icon: SquareLock01Icon, onSelect: toggleChat }
            : { label: 'Turn chat on', icon: BubbleChatIcon, onSelect: toggleChat },
          { label: 'Rename room', icon: PencilEdit02Icon, onSelect: () => void rename.open() },
          null,
          { label: 'Delete room', icon: Delete02Icon, onSelect: () => void askDelete() },
        ]}
      />
      <NameDialog
        controller={rename}
        title="Rename room"
        description="Everyone in the channel sees the new name."
        label="Room name"
        submitLabel="Save"
        initial={room.name}
        onSubmit={(name) =>
          update.mutate(
            { id: room.id, name },
            { onError: (error) => toast.error('Room not renamed', { description: error.message }) },
          )
        }
      />
      <ConfirmDialog
        controller={confirmDelete.controller}
        title={`Delete ${room.name}?`}
        description="Its chat history goes with it and its call ends. You can’t undo this."
        confirmLabel="Delete"
      />
    </>
  )
}
