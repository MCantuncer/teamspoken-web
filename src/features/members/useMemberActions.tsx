import {
  ComputerRemoveIcon,
  Flag01Icon,
  GavelIcon,
  HourglassIcon,
  HourglassOffIcon,
  Mic01Icon,
  MicOff01Icon,
  MoveToIcon,
  Shield01Icon,
  UserBlock01Icon,
  UserIcon,
  UserMinus01Icon,
} from '@hugeicons/core-free-icons'
import { useState } from 'react'
import type { TimeOutMinutes } from '@/api/endpoints'
import { hasVoice, useMemberMutations, useRooms } from '@/api/queries'
import type { Member, MyChannel, Role } from '@/api/types'
import { ChoiceDialog } from '@/components/ChoiceDialog'
import { ConfirmDialog } from '@/components/Dialog'
import { createConfirm, createDialogController } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import type { MenuAction } from '@/components/Menu'
import { useReport } from '@/features/safety/useReport'
import { useVoice } from '@/features/voice/useVoice'
import { formatTime } from '@/lib/format'
import { canModerate, OwnerCrownIcon, outranks, roleName } from './roles'

const TIME_OUTS: { minutes: TimeOutMinutes; label: string }[] = [
  { minutes: 10, label: '10 minutes' },
  { minutes: 60, label: '1 hour' },
  { minutes: 1440, label: '1 day' },
]

const failed = (title: string) => (error: Error) => toast.error(title, { description: error.message })

/**
 * What I may do to someone in the channel, as "…" menu actions, and the dialogs those open. Anyone
 * can report anyone else. Only people ranked below me get the rest: managers mute, time out, stop
 * a share, move and remove; admins also make managers and admins, and ban; the owner also hands
 * the channel over.
 */
export function useMemberActions(channel: MyChannel, meId: string | undefined) {
  const { setRole, kick, mute, timeOut, stopShare, move, ban } = useMemberMutations(channel.id)
  const { data: rooms = [] } = useRooms(channel.id)
  const call = useVoice()
  const [confirmKick] = useState(() => createConfirm())
  const [confirmBan] = useState(() => createConfirm())
  const [confirmOwner] = useState(() => createConfirm())
  const [timeOutDialog] = useState(() => createDialogController())
  const [moveDialog] = useState(() => createDialogController())
  const [target, setTarget] = useState<Member | null>(null)
  const { reportMember, reportDialog } = useReport()
  const name = target?.nickname ?? 'them'
  const myRole = channel.role

  const changeRole = (member: Member, role: Role) =>
    setRole.mutate(
      { userId: member.id, role },
      {
        onSuccess: () =>
          toast.success(
            role === 'owner'
              ? `${member.nickname} owns ${channel.name} now`
              : `${member.nickname} is ${role === 'member' ? 'a member' : `an ${roleName[role].toLowerCase()}`} now`,
          ),
        onError: failed('Role not changed'),
      },
    )

  const ask = (member: Member, open: () => unknown) => {
    setTarget(member)
    open()
  }

  const askOwner = async (member: Member) => {
    setTarget(member)
    if (await confirmOwner()) changeRole(member, 'owner')
  }

  const askKick = async (member: Member) => {
    setTarget(member)
    if (!(await confirmKick())) return
    kick.mutate(member.id, {
      onSuccess: () => toast.success(`${member.nickname} was removed`),
      onError: failed('Not removed'),
    })
  }

  const askBan = async (member: Member) => {
    setTarget(member)
    if (!(await confirmBan())) return
    ban.mutate(member.id, {
      onSuccess: () => toast.success(`${member.nickname} was banned`),
      onError: failed('Not banned'),
    })
  }

  const setMuted = (member: Member, muted: boolean) =>
    mute.mutate(
      { userId: member.id, muted },
      {
        onSuccess: () =>
          toast.success(
            muted ? `${member.nickname} is muted in calls` : `${member.nickname} can speak again`,
          ),
        onError: failed(muted ? 'Not muted' : 'Not unmuted'),
      },
    )

  const setTimeOut = (member: Member, minutes: TimeOutMinutes | null) =>
    timeOut.mutate(
      { userId: member.id, minutes },
      {
        onSuccess: (next) =>
          toast.success(
            next.timedOutUntil
              ? `${member.nickname} is timed out until ${formatTime(next.timedOutUntil)}`
              : `${member.nickname}’s time-out ended`,
          ),
        onError: failed('Time-out not changed'),
      },
    )

  const roomOf = (member: Member) => rooms.find((room) => room.voice.includes(member.id))
  const isSharing = (member: Member) =>
    call.channelId === channel.id &&
    call.people.some((person) => person.identity === member.id && person.sharing)

  const actionsFor = (member: Member): (MenuAction | null)[] => {
    if (member.id === meId) return []
    // Anyone can report anyone else; only Speik's admins see reports.
    const report: MenuAction = {
      label: 'Report',
      icon: Flag01Icon,
      onSelect: () => reportMember(channel.id, member.id, member.nickname),
    }
    if (!outranks(myRole, member.role) || !canModerate(myRole)) return [report]
    const actions: (MenuAction | null)[] = []
    if (myRole === 'owner' || myRole === 'admin') {
      for (const role of ['admin', 'manager', 'member'] as const) {
        if (member.role === role) continue
        actions.push({
          label: `Make ${roleName[role].toLowerCase()}`,
          icon: role === 'admin' ? Shield01Icon : role === 'manager' ? GavelIcon : UserIcon,
          onSelect: () => changeRole(member, role),
        })
      }
      if (myRole === 'owner') {
        actions.push({ label: 'Make owner', icon: OwnerCrownIcon, onSelect: () => void askOwner(member) })
      }
      actions.push(null)
    }
    actions.push(
      member.voiceMuted
        ? { label: 'Let speak in calls', icon: Mic01Icon, onSelect: () => setMuted(member, false) }
        : { label: 'Mute in calls', icon: MicOff01Icon, onSelect: () => setMuted(member, true) },
      member.timedOutUntil
        ? { label: 'End time-out', icon: HourglassOffIcon, onSelect: () => setTimeOut(member, null) }
        : { label: 'Time out', icon: HourglassIcon, onSelect: () => ask(member, () => timeOutDialog.open()) },
    )
    const room = roomOf(member)
    if (room && rooms.some((other) => other.id !== room.id && hasVoice(other))) {
      actions.push({
        label: 'Move to',
        icon: MoveToIcon,
        onSelect: () => ask(member, () => moveDialog.open()),
      })
    }
    if (room && isSharing(member)) {
      actions.push({
        label: 'Stop screen share',
        icon: ComputerRemoveIcon,
        onSelect: () =>
          stopShare.mutate(member.id, {
            onSuccess: () => toast.success(`${member.nickname}’s screen share stopped`),
            onError: failed('Share not stopped'),
          }),
      })
    }
    actions.push(null, {
      label: 'Remove from channel',
      icon: UserMinus01Icon,
      onSelect: () => void askKick(member),
    })
    // A ban is for admins and the owner; managers remove, and an admin can ban after.
    if (myRole === 'owner' || myRole === 'admin') {
      actions.push({ label: 'Ban from channel', icon: UserBlock01Icon, onSelect: () => void askBan(member) })
    }
    actions.push(null, report)
    return actions
  }

  const from = target ? roomOf(target) : undefined
  const dialogs = (
    <>
      {reportDialog}
      <ConfirmDialog
        controller={confirmKick.controller}
        title={`Remove ${name}?`}
        description={`They leave ${channel.name} and its calls. They can come back only with a new invite.`}
        confirmLabel="Remove"
      />
      <ConfirmDialog
        controller={confirmBan.controller}
        title={`Ban ${name}?`}
        description={`They leave ${channel.name} and can’t come back, even with an invite, until an admin lifts the ban in Channel settings.`}
        confirmLabel="Ban"
      />
      <ConfirmDialog
        controller={confirmOwner.controller}
        title={`Make ${name} the owner?`}
        description="You become an admin. Only the new owner can give ownership back."
        confirmLabel="Make owner"
      />
      <ChoiceDialog
        controller={timeOutDialog}
        title={`Time out ${name}?`}
        description="They can read and listen, but not write, speak or share, until it ends."
        choices={TIME_OUTS.map(({ minutes, label }) => ({
          label,
          onChoose: () => target && setTimeOut(target, minutes),
        }))}
      />
      <ChoiceDialog
        controller={moveDialog}
        title={`Move ${name} to`}
        description={from ? `They are in ${from.name} now.` : 'They are not in a call now.'}
        choices={rooms
          .filter((room) => hasVoice(room) && room.id !== from?.id)
          .map((room) => ({
            label: room.name,
            onChoose: () =>
              target &&
              move.mutate(
                { userId: target.id, roomId: room.id },
                {
                  onSuccess: () => toast.success(`${target.nickname} moved to ${room.name}`),
                  onError: failed('Not moved'),
                },
              ),
          }))}
      />
    </>
  )

  return { actionsFor, dialogs }
}
