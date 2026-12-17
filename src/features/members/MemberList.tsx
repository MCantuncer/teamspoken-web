import { UserGroupIcon } from '@hugeicons/core-free-icons'
import { useChannel, useMe, useMembers, useRooms } from '@/api/queries'
import type { Member, MyChannel, Room } from '@/api/types'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { ContextMenu, type MenuAction, MoreMenu } from '@/components/Menu'
import { Panel } from '@/components/Panel'
import { HideChat } from '@/features/shell/ChatToggle'
import { MemberCard } from './MemberCard'
import { useMembersOpen } from './membersOpen'
import { byRole, NameWithRole, StatusDot } from './roles'
import { useMemberActions } from './useMemberActions'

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

/** A Work channel's sections: one per role people gave, by name, and the rest under "Other". */
export function byWorkRole(members: Member[]): { title: string; members: Member[] }[] {
  const groups = new Map<string, Member[]>()
  for (const member of members) {
    const role = member.work?.role?.trim() || ''
    groups.set(role, [...(groups.get(role) ?? []), member])
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (!a ? 1 : !b ? -1 : a.localeCompare(b)))
    .map(([role, list]) => ({ title: role || 'Other', members: list }))
}

/**
 * Everyone in the channel. A Friends channel lists them online first, as Discord does: there is
 * no need to join a call to see who is around. A Work channel groups them by the role they work
 * in, online first in each, and dims who is offline. Someone in one of the channel's calls is
 * online too, whatever their tab says. Highest channel role first, then by name. A press on a
 * person opens their card; managers and up find what they may do in the "…" beside their name.
 */
export function MemberList({ channelId }: { channelId: string }) {
  const { data: members = [], isPending } = useMembers(channelId)
  const { data: rooms = [] } = useRooms(channelId)
  const channel = useChannel(channelId)
  const meId = useMe().data?.id
  const inCalls = new Set(rooms.flatMap((room) => room.voice))
  const isOnline = (member: Member) => member.online || member.id === meId || inCalls.has(member.id)
  const sorted = [...members].sort((a, b) => byRole(a.role, b.role) || a.nickname.localeCompare(b.nickname))
  const online = sorted.filter(isOnline)
  const offline = sorted.filter((member) => !isOnline(member))
  const sections =
    channel?.kind === 'work'
      ? byWorkRole([...online, ...offline])
      : [
          { title: 'Online', members: online },
          { title: 'Offline', members: offline },
        ]
  const common = { meId, isOnline, channel, rooms }
  return (
    <div
      aria-busy={isPending}
      className="-mx-3 mt-2 min-h-0 flex-1 overflow-y-auto px-3 [scrollbar-width:thin]"
    >
      {channel ? (
        <Moderated sections={sections} {...common} channel={channel} />
      ) : (
        sections.map((section) => <Section key={section.title} {...section} {...common} />)
      )}
    </div>
  )
}

type Common = {
  meId: string | undefined
  isOnline: (member: Member) => boolean
  channel: MyChannel | undefined
  rooms: Room[]
}

function Moderated({
  sections,
  ...common
}: Common & { channel: MyChannel; sections: { title: string; members: Member[] }[] }) {
  const { actionsFor, dialogs } = useMemberActions(common.channel, common.meId)
  return (
    <>
      {sections.map((section) => (
        <Section key={section.title} {...section} {...common} actionsFor={actionsFor} />
      ))}
      {dialogs}
    </>
  )
}

function Section({
  title,
  members,
  meId,
  isOnline,
  channel,
  rooms,
  actionsFor = () => [],
}: Common & {
  title: string
  members: Member[]
  actionsFor?: (member: Member) => (MenuAction | null)[]
}) {
  if (!members.length) return null
  const headingId = `members-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
  return (
    <section aria-labelledby={headingId} className="mb-4 last:mb-0">
      <h3 id={headingId} className="flex h-8 items-center text-[13px] text-(--ts-text-3)">
        <span className="truncate">{title}</span>
        <span className="ml-2 tabular-nums">{members.length}</span>
      </h3>
      <ul>
        {members.map((member) => {
          const online = isOnline(member)
          const who = (
            <>
              <span className={`relative shrink-0 ${online ? '' : 'opacity-50'}`}>
                <Face userId={member.id} name={member.nickname} size={28} />
                <StatusDot online={online} />
              </span>
              <span className={`flex min-w-0 flex-col ${online ? '' : 'opacity-50'}`}>
                <NameWithRole
                  name={member.nickname}
                  role={member.role}
                  className="text-[15px] leading-5 text-(--ts-text)"
                >
                  {member.id === meId && <span className="text-(--ts-text-3)"> (you)</span>}
                </NameWithRole>
                {/* A Work channel's member: their role at work, under their real name. */}
                {member.work?.role && (
                  <span className="truncate text-[12px] leading-4 text-(--ts-text-3)">
                    {member.work.role}
                  </span>
                )}
              </span>
            </>
          )
          return (
            <li key={member.id}>
              {/* A right-click on someone offers what their "…" does. */}
              <ContextMenu
                actions={actionsFor(member)}
                className={`group flex items-center gap-3 ${member.work?.role ? 'h-12' : 'h-10'}`}
              >
                {channel ? (
                  <MemberCard member={member} channel={channel} rooms={rooms} isMe={member.id === meId}>
                    {who}
                  </MemberCard>
                ) : (
                  who
                )}
                <MoreMenu
                  label={`Options for ${member.nickname}`}
                  actions={actionsFor(member)}
                  className="-mr-3 ml-auto opacity-0 group-hover:opacity-100 group-data-[open]:opacity-100 focus-visible:opacity-100 data-[popup-open]:opacity-100 [@media(hover:none)]:opacity-100"
                />
              </ContextMenu>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
