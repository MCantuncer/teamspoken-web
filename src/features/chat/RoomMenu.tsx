import {
  BubbleChatIcon,
  Delete02Icon,
  HashtagIcon,
  PencilEdit02Icon,
  SquareLock01Icon,
  VolumeHighIcon,
} from '@hugeicons/core-free-icons'
import { useState } from 'react'
import { useMatch, useNavigate } from 'react-router'
import { canManage, hasVoice, useRoomMutations } from '@/api/queries'
import type { MyChannel, Room } from '@/api/types'
import { ConfirmDialog } from '@/components/Dialog'
import { createConfirm, createDialogController } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import { type MenuAction, MoreMenu } from '@/components/Menu'
import { NameDialog } from '@/components/NameDialog'

/**
 * What the owner and admins can do to a channel's rooms: chat off or on, voice off or on, rename,
 * delete. Members get none. One set of dialogs serves every room: `actionsFor(room)` gives a room's
 * actions, for its "…" in the chat header or a right-click on its row in the room list.
 */
export function useRoomActions(channel: MyChannel) {
  const navigate = useNavigate()
  const openId = useMatch('/c/:channelId/r/:roomId')?.params.roomId
  const { update, remove } = useRoomMutations(channel.id)
  const [rename] = useState(() => createDialogController())
  const [confirmDelete] = useState(() => createConfirm())
  const [confirmVoiceOff] = useState(() => createConfirm())
  const [target, setTarget] = useState<Room | null>(null)
  const name = target?.name ?? 'this room'

  /** Chat only ends the room's call, so with people in it that is asked first. */
  const toggleVoice = async (room: Room) => {
    const voice = hasVoice(room)
    setTarget(room)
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

  const toggleChat = (room: Room) =>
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

  const askRename = (room: Room) => {
    setTarget(room)
    void rename.open()
  }

  const askDelete = async (room: Room) => {
    setTarget(room)
    if (!(await confirmDelete())) return
    remove.mutate(room.id, {
      // Only leave the room if it was the one open.
      onSuccess: () => {
        if (room.id === openId) navigate(`/c/${channel.id}`, { replace: true })
      },
      onError: (error) => toast.error('Room not deleted', { description: error.message }),
    })
  }

  const actionsFor = (room: Room): (MenuAction | null)[] => {
    // A meeting's room follows its meeting: it is changed from the Calendar.
    if (!canManage(channel.role) || room.meeting) return []
    return [
      room.chatEnabled
        ? { label: 'Turn chat off', icon: SquareLock01Icon, onSelect: () => toggleChat(room) }
        : { label: 'Turn chat on', icon: BubbleChatIcon, onSelect: () => toggleChat(room) },
      hasVoice(room)
        ? { label: 'Make chat only', icon: HashtagIcon, onSelect: () => void toggleVoice(room) }
        : { label: 'Add voice', icon: VolumeHighIcon, onSelect: () => void toggleVoice(room) },
      { label: 'Rename room', icon: PencilEdit02Icon, onSelect: () => askRename(room) },
      null,
      { label: 'Delete room', icon: Delete02Icon, onSelect: () => void askDelete(room) },
    ]
  }

  const dialogs = canManage(channel.role) && (
    <>
      <NameDialog
        controller={rename}
        title="Rename room"
        description="Everyone in the channel sees the new name."
        label="Room name"
        submitLabel="Save"
        initial={target?.name}
        onSubmit={(next) =>
          target &&
          update.mutate(
            { id: target.id, name: next },
            { onError: (error) => toast.error('Room not renamed', { description: error.message }) },
          )
        }
      />
      <ConfirmDialog
        controller={confirmVoiceOff.controller}
        title="End the call?"
        description={`${name} becomes chat only, and the people in its call are let go.`}
        confirmLabel="Make chat only"
      />
      <ConfirmDialog
        controller={confirmDelete.controller}
        title={`Delete ${name}?`}
        description="Its chat history goes with it and its call ends. You can’t undo this."
        confirmLabel="Delete"
      />
    </>
  )

  return { actionsFor, dialogs }
}

/** The room's "…" for owner and admins (see useRoomActions). Members see none. */
export function RoomMenu({
  channel,
  room,
  className = '-mr-3',
}: {
  channel: MyChannel
  room: Room
  className?: string
}) {
  const { actionsFor, dialogs } = useRoomActions(channel)
  return (
    <>
      <MoreMenu label="Room options" className={className} actions={actionsFor(room)} />
      {dialogs}
    </>
  )
}
