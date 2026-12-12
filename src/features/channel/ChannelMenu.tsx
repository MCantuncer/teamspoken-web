import {
  Delete02Icon,
  Logout01Icon,
  Settings02Icon,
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
import { voice } from '@/features/voice/session'
import { ChannelSettingsDialog } from './ChannelSettingsDialog'
import { InviteDialog } from './InviteDialog'
import { MembersDialog } from './MembersDialog'

/** The channel's "…": invite, members, channel settings, and leave or delete. */
export function ChannelMenu({ channel, meId }: { channel: MyChannel; meId: string }) {
  const navigate = useNavigate()
  const { remove, leave } = useChannelMutations()
  const [members] = useState(() => createDialogController())
  const [settings] = useState(() => createDialogController())
  const [invite] = useState(() => createDialogController())
  const [confirmLeave] = useState(() => createConfirm())
  const [confirmDelete] = useState(() => createConfirm())
  const admin = canManage(channel.role)
  const owner = channel.role === 'owner'
  const canInvite = admin || channel.invitePolicy === 'everyone'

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
    canInvite ? { label: 'Invite people', icon: UserAdd01Icon, onSelect: () => void invite.open() } : null,
    { label: 'Members', icon: UserGroupIcon, onSelect: () => void members.open() },
    admin ? { label: 'Channel settings', icon: Settings02Icon, onSelect: () => void settings.open() } : null,
    null,
    owner
      ? { label: 'Delete channel', icon: Delete02Icon, onSelect: () => void askDelete() }
      : { label: 'Leave channel', icon: Logout01Icon, onSelect: () => void askLeave() },
  ]

  return (
    <>
      <MoreMenu label="Channel options" actions={actions} className="-mr-3" />
      <MembersDialog controller={members} channel={channel} meId={meId} />
      <InviteDialog controller={invite} channel={channel} />
      <ChannelSettingsDialog controller={settings} channel={channel} />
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
