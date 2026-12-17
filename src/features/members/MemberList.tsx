import { UserGroupIcon } from '@hugeicons/core-free-icons'
import { useChannel, useMe, useMembers, useRooms } from '@/api/queries'
import type { Member } from '@/api/types'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { ContextMenu, type MenuAction, MoreMenu } from '@/components/Menu'
import { Panel } from '@/components/Panel'
import { HideChat } from '@/features/shell/ChatToggle'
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

/**
 * Everyone in the channel, online first, as Discord does: there is no need to join a call to see
 * who is around. Someone in one of the channel's calls is online too, whatever their tab says.
 * Highest role first within each, then by name. Offline people are dimmed. Managers and up find
 * what they may do to someone in the "…" beside their name.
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
  return (
    <div
      aria-busy={isPending}
      className="-mx-3 mt-2 min-h-0 flex-1 overflow-y-auto px-3 [scrollbar-width:thin]"
    >
      {channel ? (
        <Moderated channel={channel} meId={meId} online={online} offline={offline} />
      ) : (
        <>
          <Section title="Online" members={online} meId={meId} />
          <Section title="Offline" members={offline} meId={meId} />
        </>
      )}
    </div>
  )
}

function Moderated({
  channel,
  meId,
  online,
  offline,
}: {
  channel: NonNullable<ReturnType<typeof useChannel>>
  meId: string | undefined
  online: Member[]
  offline: Member[]
}) {
  const { actionsFor, dialogs } = useMemberActions(channel, meId)
  return (
    <>
      <Section title="Online" members={online} meId={meId} actionsFor={actionsFor} />
      <Section title="Offline" members={offline} meId={meId} actionsFor={actionsFor} />
      {dialogs}
    </>
  )
}

function Section({
  title,
  members,
  meId,
  actionsFor = () => [],
}: {
  title: string
  members: Member[]
  meId: string | undefined
  actionsFor?: (member: Member) => (MenuAction | null)[]
}) {
  if (!members.length) return null
  const headingId = `members-${title.toLowerCase()}`
  const online = title === 'Online'
  return (
    <section aria-labelledby={headingId} className="mb-4 last:mb-0">
      <h3 id={headingId} className="flex h-8 items-center text-[13px] text-(--ts-text-3)">
        {title}
        <span className="ml-2 tabular-nums">{members.length}</span>
      </h3>
      <ul>
        {members.map((member) => (
          <li key={member.id}>
            {/* A right-click on someone offers what their "…" does. */}
            <ContextMenu
              actions={actionsFor(member)}
              className={`group flex items-center gap-3 ${member.work?.role ? 'h-12' : 'h-10'}`}
            >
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
              <MoreMenu
                label={`Options for ${member.nickname}`}
                actions={actionsFor(member)}
                className="-mr-3 ml-auto opacity-0 group-hover:opacity-100 group-data-[open]:opacity-100 focus-visible:opacity-100 data-[popup-open]:opacity-100 [@media(hover:none)]:opacity-100"
              />
            </ContextMenu>
          </li>
        ))}
      </ul>
    </section>
  )
}
