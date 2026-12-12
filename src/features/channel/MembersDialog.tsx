import { useMembers } from '@/api/queries'
import type { Member, MyChannel } from '@/api/types'
import {
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/Dialog'
import { Face } from '@/components/Face'
import { GlassDialog } from '@/components/liquid-glass/glass-dialog'
import { MoreMenu } from '@/components/Menu'
import { byRole, NameWithRole, roleName, StatusDot } from '@/features/members/roles'
import { useMemberActions } from '@/features/members/useMemberActions'
import type { DialogController } from '@/lib/dialog'

type Props = { controller: DialogController; channel: MyChannel; meId: string }

/**
 * Everyone in the channel with their role. Managers and up moderate the people ranked below them;
 * admins and the owner also change roles (see useMemberActions).
 */
export function MembersDialog({ controller, channel, meId }: Props) {
  const { data: members = [], isPending } = useMembers(channel.id)
  const { actionsFor, dialogs } = useMemberActions(channel, meId)
  const sorted = [...members].sort((a, b) => byRole(a.role, b.role) || a.nickname.localeCompare(b.nickname))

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
                <span className="relative shrink-0">
                  <Face userId={member.id} name={member.nickname} size={28} />
                  <StatusDot online={member.online || member.id === meId} />
                </span>
                <div className="flex min-w-0 flex-col">
                  <NameWithRole name={member.nickname} role={member.role} className="text-[15px] leading-5">
                    {member.id === meId && <span className="text-(--ts-text-3)"> (you)</span>}
                  </NameWithRole>
                  <span className="text-[13px] leading-4 text-(--ts-text-3)">{status(member)}</span>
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
      {dialogs}
    </>
  )
}

/** The role, then what holds them back: "Member · Muted · Timed out". */
function status(member: Member) {
  return [roleName[member.role], member.voiceMuted && 'Muted', member.timedOutUntil && 'Timed out']
    .filter(Boolean)
    .join(' · ')
}
