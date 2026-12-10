import { Crown02Icon, UserIcon, UserMinus01Icon, UserShield01Icon } from '@hugeicons/core-free-icons'
import { useState } from 'react'
import { useMemberMutations, useMembers } from '@/api/queries'
import type { Member, MyChannel, Role } from '@/api/types'
import {
  ConfirmDialog,
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/Dialog'
import { Face } from '@/components/Face'
import { createConfirm, GlassDialog } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import { type MenuAction, MoreMenu } from '@/components/Menu'
import type { DialogController } from '@/lib/dialog'

const roleName: Record<Role, string> = { owner: 'Owner', admin: 'Admin', member: 'Member' }
const roleRank: Record<Role, number> = { owner: 0, admin: 1, member: 2 }

type Props = { controller: DialogController; channel: MyChannel; meId: string }

/** Everyone in the channel with their role. The owner changes roles; owner and admins remove people. */
export function MembersDialog({ controller, channel, meId }: Props) {
  const { data: members = [], isPending } = useMembers(channel.id)
  const { setRole, kick } = useMemberMutations(channel.id)
  const [confirmKick] = useState(() => createConfirm())
  const [confirmOwner] = useState(() => createConfirm())
  const [target, setTarget] = useState<Member | null>(null)

  const sorted = [...members].sort(
    (a, b) => roleRank[a.role] - roleRank[b.role] || a.nickname.localeCompare(b.nickname),
  )

  const changeRole = (member: Member, role: Role) =>
    setRole.mutate(
      { userId: member.id, role },
      {
        onSuccess: () =>
          toast.success(
            role === 'owner'
              ? `${member.nickname} owns ${channel.name} now`
              : `${member.nickname} is now ${roleName[role].toLowerCase()}`,
          ),
        onError: (error) => toast.error('Role not changed', { description: error.message }),
      },
    )

  const askOwner = async (member: Member) => {
    setTarget(member)
    if (await confirmOwner()) changeRole(member, 'owner')
  }

  const askKick = async (member: Member) => {
    setTarget(member)
    if (!(await confirmKick())) return
    kick.mutate(member.id, {
      onSuccess: () => toast.success(`${member.nickname} was removed`),
      onError: (error) => toast.error('Not removed', { description: error.message }),
    })
  }

  const actionsFor = (member: Member): (MenuAction | null)[] => {
    if (member.id === meId || member.role === 'owner') return []
    const isOwner = channel.role === 'owner'
    const canKick = isOwner || (channel.role === 'admin' && member.role === 'member')
    const actions: (MenuAction | null)[] = []
    if (isOwner) {
      actions.push(
        member.role === 'admin'
          ? { label: 'Make member', icon: UserIcon, onSelect: () => changeRole(member, 'member') }
          : { label: 'Make admin', icon: UserShield01Icon, onSelect: () => changeRole(member, 'admin') },
        { label: 'Make owner', icon: Crown02Icon, onSelect: () => void askOwner(member) },
      )
    }
    if (canKick) {
      if (actions.length) actions.push(null)
      actions.push({
        label: 'Remove from channel',
        icon: UserMinus01Icon,

        onSelect: () => void askKick(member),
      })
    }
    return actions
  }

  return (
    <>
      <GlassDialog controller={controller}>
        <DialogContent>
          <DialogTitle>Members</DialogTitle>
          <DialogDescription>
            {members.length} {members.length === 1 ? 'person' : 'people'} in {channel.name}.
          </DialogDescription>
          <ul
            aria-label="Members"
            aria-busy={isPending}
            className="-mx-3 flex max-h-[50vh] flex-col overflow-y-auto px-3 [scrollbar-width:thin]"
          >
            {sorted.map((member) => (
              <li key={member.id} className="flex h-12 items-center gap-3">
                <Face userId={member.id} color={member.color} size={28} />
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-[15px] leading-5">
                    {member.nickname}
                    {member.id === meId && <span className="text-(--ts-text-3)"> (you)</span>}
                  </span>
                  <span className="text-[13px] leading-4 text-(--ts-text-3)">
                    {roleName[member.role]}
                    {member.online ? ' · Online' : ''}
                  </span>
                </div>
                <MoreMenu
                  label={`Options for ${member.nickname}`}
                  actions={actionsFor(member)}
                  className="-mr-3 ml-auto"
                />
              </li>
            ))}
          </ul>
          <DialogFooter>
            <DialogCancel>Done</DialogCancel>
          </DialogFooter>
        </DialogContent>
      </GlassDialog>
      <ConfirmDialog
        controller={confirmKick.controller}
        title={`Remove ${target?.nickname ?? 'them'}?`}
        description={`They leave ${channel.name} and its calls. They can come back only with a new invite.`}
        confirmLabel="Remove"
      />
      <ConfirmDialog
        controller={confirmOwner.controller}
        title={`Make ${target?.nickname ?? 'them'} the owner?`}
        description="You become an admin. Only the new owner can give ownership back."
        confirmLabel="Make owner"
      />
    </>
  )
}
