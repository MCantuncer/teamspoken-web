import {
  Delete02Icon,
  Logout01Icon,
  Settings02Icon,
  UserAdd01Icon,
  UserGroupIcon,
} from '@hugeicons/core-free-icons'
import { useEffect, useState } from 'react'
import { useMatch, useNavigate } from 'react-router'
import { canManage, useChannel, useChannelMutations } from '@/api/queries'
import type { MyChannel } from '@/api/types'
import { ConfirmDialog } from '@/components/Dialog'
import { createConfirm, createDialogController } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import { type MenuAction, MoreMenu } from '@/components/Menu'
import { voice } from '@/features/voice/session'
import { ChannelSettingsDialog } from './ChannelSettingsDialog'
import { InviteDialog } from './InviteDialog'
import { MembersDialog } from './MembersDialog'

type Ask = 'invite' | 'members' | 'settings' | 'leave' | 'delete'

/**
 * What I can do to a channel: invite, members, channel settings, and leave or delete.
 * `actionsFor(channel)` gives them for its "…" in the room list or a right-click on its mark in the
 * dock. The dialogs are drawn only for the channel last asked about, so the dock does not load
 * every channel's members and settings up front.
 */
export function useChannelActions(meId: string | undefined) {
  const [ask, setAsk] = useState<{ channelId: string; what: Ask; n: number } | null>(null)
  const open = (channel: MyChannel, what: Ask) => () =>
    setAsk((last) => ({ channelId: channel.id, what, n: (last?.n ?? 0) + 1 }))

  const actionsFor = (channel: MyChannel): (MenuAction | null)[] => {
    const admin = canManage(channel.role)
    const canInvite = admin || channel.invitePolicy === 'everyone'
    return [
      canInvite ? { label: 'Invite people', icon: UserAdd01Icon, onSelect: open(channel, 'invite') } : null,
      { label: 'Members', icon: UserGroupIcon, onSelect: open(channel, 'members') },
      admin ? { label: 'Channel settings', icon: Settings02Icon, onSelect: open(channel, 'settings') } : null,
      null,
      channel.role === 'owner'
        ? { label: 'Delete channel', icon: Delete02Icon, onSelect: open(channel, 'delete') }
        : { label: 'Leave channel', icon: Logout01Icon, onSelect: open(channel, 'leave') },
    ]
  }

  const dialogs = ask && meId && (
    <ChannelDialogs key={ask.channelId} channelId={ask.channelId} what={ask.what} n={ask.n} meId={meId} />
  )
  return { actionsFor, dialogs }
}

/** One channel's dialogs; opens the one asked for each time `n` changes. */
function ChannelDialogs({
  channelId,
  what,
  n,
  meId,
}: {
  channelId: string
  what: Ask
  n: number
  meId: string
}) {
  const channel = useChannel(channelId)
  const navigate = useNavigate()
  const here = useMatch('/c/:channelId/*')?.params.channelId === channelId
  const { remove, leave } = useChannelMutations()
  const [members] = useState(() => createDialogController())
  const [settings] = useState(() => createDialogController())
  const [invite] = useState(() => createDialogController())
  const [confirmLeave] = useState(() => createConfirm())
  const [confirmDelete] = useState(() => createConfirm())

  // biome-ignore lint/correctness/useExhaustiveDependencies: `n` is the ask; each new one opens its dialog once.
  useEffect(() => {
    const gone = () => {
      if (voice.getSnapshot().channelId === channelId) void voice.leave()
      // From the dock, another channel may be open: stay there.
      if (here) navigate('/', { replace: true })
    }
    if (what === 'invite') void invite.open()
    else if (what === 'members') void members.open()
    else if (what === 'settings') void settings.open()
    else if (what === 'leave')
      void confirmLeave().then((yes) => {
        if (!yes) return
        leave.mutate(
          { channelId, userId: meId },
          {
            onSuccess: gone,
            onError: (error) => toast.error('Couldn’t leave', { description: error.message }),
          },
        )
      })
    else
      void confirmDelete().then((yes) => {
        if (!yes) return
        remove.mutate(channelId, {
          onSuccess: gone,
          onError: (error) => toast.error('Channel not deleted', { description: error.message }),
        })
      })
  }, [n])

  if (!channel) return null
  return (
    <>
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

/** The channel's "…" in the room list (see useChannelActions). */
export function ChannelMenu({ channel, meId }: { channel: MyChannel; meId: string }) {
  const { actionsFor, dialogs } = useChannelActions(meId)
  return (
    <>
      <MoreMenu label="Channel options" actions={actionsFor(channel)} className="-mr-3" />
      {dialogs}
    </>
  )
}
