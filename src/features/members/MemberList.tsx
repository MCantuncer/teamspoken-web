import { Crown02Icon, UserGroupIcon, UserShield01Icon } from '@hugeicons/core-free-icons'
import { useMe, useMembers, useRooms } from '@/api/queries'
import type { Member, Role } from '@/api/types'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { Panel } from '@/components/Panel'
import { HideChat } from '@/features/shell/ChatToggle'
import { useMembersOpen } from './membersOpen'

const roleRank: Record<Role, number> = { owner: 0, admin: 1, member: 2 }

/**
 * The people icon in a chat header: shows or hides the channel's member list. Pressed while it
 * shows, like the chat's other header control (the room's "…").
 */
export function MembersToggle({ className = '' }: { className?: string }) {
  const [open, setOpen] = useMembersOpen()
  const label = open ? 'Hide members' : 'Show members'
  return (
    <button
      type="button"
      aria-pressed={open}
      aria-label={label}
      title={label}
      onClick={() => setOpen(!open)}
      className={`ts-row grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg outline-none hover:bg-(--ts-raised) hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset ${
        open ? 'bg-(--ts-raised) text-(--ts-text)' : 'text-(--ts-text-2)'
      } ${className}`}
    >
      <Icon icon={UserGroupIcon} />
    </button>
  )
}

/**
 * The member list as its own panel, with its title. In the chat's place it carries the toggle that
 * brings the chat back; beside the chat (`closable={false}`) the chat's own toggle does that.
 */
export function MembersPanel({
  channelId,
  closable = true,
  className = '',
}: {
  channelId: string
  closable?: boolean
  className?: string
}) {
  return (
    <Panel label="Members" name="members" className={className}>
      <header className="flex h-10 shrink-0 items-center justify-between gap-2">
        <h2 className="truncate text-[15px] font-medium">Members</h2>
        {closable && (
          <span className="-mr-3 flex shrink-0 items-center">
            <MembersToggle />
            <HideChat />
          </span>
        )}
      </header>
      <MemberList channelId={channelId} />
    </Panel>
  )
}

/**
 * Everyone in the channel, online first, as Discord does: there is no need to join a call to see
 * who is around. Someone in one of the channel's calls is online too, whatever their tab says.
 * Owner and admins first within each, then by name. Offline people are dimmed.
 */
export function MemberList({ channelId }: { channelId: string }) {
  const { data: members = [], isPending } = useMembers(channelId)
  const { data: rooms = [] } = useRooms(channelId)
  const meId = useMe().data?.id
  const inCalls = new Set(rooms.flatMap((room) => room.voice))
  const isOnline = (member: Member) => member.online || member.id === meId || inCalls.has(member.id)
  const sorted = [...members].sort(
    (a, b) => roleRank[a.role] - roleRank[b.role] || a.nickname.localeCompare(b.nickname),
  )
  const online = sorted.filter(isOnline)
  const offline = sorted.filter((member) => !isOnline(member))
  return (
    <div
      aria-busy={isPending}
      className="-mx-3 mt-2 min-h-0 flex-1 overflow-y-auto px-3 [scrollbar-width:thin]"
    >
      <Section title="Online" members={online} meId={meId} />
      <Section title="Offline" members={offline} meId={meId} />
    </div>
  )
}

function Section({ title, members, meId }: { title: string; members: Member[]; meId: string | undefined }) {
  if (!members.length) return null
  const headingId = `members-${title.toLowerCase()}`
  return (
    <section aria-labelledby={headingId} className="mb-4 last:mb-0">
      <h3 id={headingId} className="flex h-8 items-center text-[13px] text-(--ts-text-3)">
        {title}
        <span className="ml-2 tabular-nums">{members.length}</span>
      </h3>
      <ul>
        {members.map((member) => (
          <li
            key={member.id}
            className={`flex h-10 items-center gap-3 ${title === 'Offline' ? 'opacity-50' : ''}`}
          >
            <Face userId={member.id} color={member.color} size={28} />
            <span className="min-w-0 truncate text-[15px] text-(--ts-text)">
              {member.nickname}
              {member.id === meId && <span className="text-(--ts-text-3)"> (you)</span>}
            </span>
            <RoleMark role={member.role} />
          </li>
        ))}
      </ul>
    </section>
  )
}

/** The owner's crown and an admin's shield, after the name; members have none. */
function RoleMark({ role }: { role: Role }) {
  if (role === 'member') return null
  const label = role === 'owner' ? 'Owner' : 'Admin'
  return (
    <>
      <span title={label} aria-hidden className="flex shrink-0 text-(--ts-text-3)">
        <Icon icon={role === 'owner' ? Crown02Icon : UserShield01Icon} size={14} />
      </span>
      <span className="sr-only">, {label}</span>
    </>
  )
}
