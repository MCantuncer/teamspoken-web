import {
  Delete02Icon,
  Logout01Icon,
  PencilEdit02Icon,
  UserAdd01Icon,
  UserGroupIcon,
} from '@hugeicons/core-free-icons'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { canManage, useChannelMutations } from '@/api/queries'
import type { MyChannel } from '@/api/types'
import { ConfirmDialog } from '@/components/Dialog'
import { createConfirm, createDialogController } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import { type MenuAction, MoreMenu } from '@/components/Menu'
import { NameDialog } from '@/components/NameDialog'
import { voice } from '@/features/voice/session'
import { inviteToChannel } from './invite'
import { MembersDialog } from './MembersDialog'

/** The channel's "…": invite, members, rename, and leave or delete. */
export function ChannelMenu({ channel, meId }: { channel: MyChannel; meId: string }) {
  const navigate = useNavigate()
  const { update, remove, leave } = useChannelMutations()
  const [members] = useState(() => createDialogController())
  const [rename] = useState(() => createDialogController())
  const [confirmLeave] = useState(() => createConfirm())
  const [confirmDelete] = useState(() => createConfirm())
  const admin = canManage(channel.role)
  const owner = channel.role === 'owner'

  const gone = () => {
    if (voice.getSnapshot().channelId === channel.id) void voice.leave()
    navigate('/', { replace: true })
  }

  const askLeave = async () => {
    if (!(await confirmLeave())) return
    leave.mutate(
      { channelId: channel.id, userId: meId },
      { onSuccess: gone, onError: (error) => toast.error('Couldn’t leave', { description: error.message }) },
    )
  }

  const askDelete = async () => {
    if (!(await confirmDelete())) return
    remove.mutate(channel.id, {
      onSuccess: gone,
      onError: (error) => toast.error('Channel not deleted', { description: error.message }),
    })
  }

  const actions: (MenuAction | null)[] = [
    admin
      ? {
          label: 'Invite people',
          icon: UserAdd01Icon,
          onSelect: () => void inviteToChannel(channel.id, channel.name),
        }
      : null,
    { label: 'Members', icon: UserGroupIcon, onSelect: () => void members.open() },
    admin ? { label: 'Rename channel', icon: PencilEdit02Icon, onSelect: () => void rename.open() } : null,
    null,
    owner
      ? { label: 'Delete channel', icon: Delete02Icon, onSelect: () => void askDelete() }
      : { label: 'Leave channel', icon: Logout01Icon, onSelect: () => void askLeave() },
  ]

  return (
    <>
      <MoreMenu label="Channel options" actions={actions} className="-mr-3" />
      <MembersDialog controller={members} channel={channel} meId={meId} />
      <NameDialog
        controller={rename}
        title="Rename channel"
        description="Everyone in the channel sees the new name."
        label="Channel name"
        submitLabel="Save"
        initial={channel.name}
        onSubmit={(name) =>
          update.mutate(
            { id: channel.id, name },
            { onError: (error) => toast.error('Channel not renamed', { description: error.message }) },
          )
        }
      />
      <ConfirmDialog
        controller={confirmLeave.controller}
        title={`Leave ${channel.name}?`}
        description="You can come back only with a new invite."
        confirmLabel="Leave"
      />
      <ConfirmDialog
        controller={confirmDelete.controller}
        title={`Delete ${channel.name}?`}
        description="Its rooms, chat history and invites go with it, for everyone. You can’t undo this."
        confirmLabel="Delete"
      />
    </>
  )
}
