import {
  BubbleChatIcon,
  Delete02Icon,
  HashtagIcon,
  PencilEdit02Icon,
  SquareLock01Icon,
  VolumeHighIcon,
} from '@hugeicons/core-free-icons'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { canManage, hasVoice, useRoomMutations } from '@/api/queries'
import type { MyChannel, Room } from '@/api/types'
import { ConfirmDialog } from '@/components/Dialog'
import { createConfirm, createDialogController } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import { MoreMenu } from '@/components/Menu'
import { NameDialog } from '@/components/NameDialog'

/** The room's "…" for owner and admins: chat off or on, voice off or on, rename, delete. Members see none. */
export function RoomMenu({
  channel,
  room,
  className = '-mr-3',
}: {
  channel: MyChannel
  room: Room
  className?: string
}) {
  const navigate = useNavigate()
  const { update, remove } = useRoomMutations(channel.id)
  const [rename] = useState(() => createDialogController())
  const [confirmDelete] = useState(() => createConfirm())
  const [confirmVoiceOff] = useState(() => createConfirm())
  // A meeting's room follows its meeting: it is changed from the Calendar.
  if (!canManage(channel.role) || room.meeting) return null
  const voice = hasVoice(room)

  /** Chat only ends the room's call, so with people in it that is asked first. */
  const toggleVoice = async () => {
    if (voice && room.voice.length > 0 && !(await confirmVoiceOff())) return
    update.mutate(
      { id: room.id, voiceEnabled: !voice },
      {
        onSuccess: (next) =>
          toast.success(next.voiceEnabled ? 'Voice is on' : 'Room is chat only', {
            description: next.voiceEnabled ? 'Anyone can join its call.' : 'It has no call now.',
          }),
        onError: (error) => toast.error('Voice not changed', { description: error.message }),
      },
    )
  }

  const toggleChat = () =>
    update.mutate(
      { id: room.id, chatEnabled: !room.chatEnabled },
      {
        onSuccess: (next) =>
          toast.success(next.chatEnabled ? 'Chat is on' : 'Chat is off', {
            description: next.chatEnabled
              ? 'Everyone can write in this room.'
              : 'Only admins and managers can write in this room.',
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
        className={className}
        actions={[
          room.chatEnabled
            ? { label: 'Turn chat off', icon: SquareLock01Icon, onSelect: toggleChat }
            : { label: 'Turn chat on', icon: BubbleChatIcon, onSelect: toggleChat },
          voice
            ? { label: 'Make chat only', icon: HashtagIcon, onSelect: () => void toggleVoice() }
            : { label: 'Add voice', icon: VolumeHighIcon, onSelect: () => void toggleVoice() },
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
        controller={confirmVoiceOff.controller}
        title="End the call?"
        description={`${room.name} becomes chat only, and the people in its call are let go.`}
        confirmLabel="Make chat only"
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
