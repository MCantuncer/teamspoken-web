import { Clock01Icon, Copy01Icon, Mail01Icon, Tick02Icon, VolumeHighIcon } from '@hugeicons/core-free-icons'
import { Popover, PopoverContent, PopoverTrigger } from '@ui-sdk/react/popover'
import { type ReactNode, useEffect, useState } from 'react'
import type { Member, MyChannel, Room } from '@/api/types'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { behindOrAhead, offsetMinutes, timeIn } from '@/features/work/workName'
import { roleName } from './roles'

/** The clock on a card, kept to the minute while it is open. */
function useMinute(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const tick = setInterval(() => setNow(new Date()), 15_000)
    return () => clearInterval(tick)
  }, [])
  return now
}

function Line({ icon, children }: { icon: typeof Mail01Icon; children: ReactNode }) {
  return (
    <li className="flex min-h-6 items-center gap-2.5 text-[13px] leading-5 text-(--ts-text-2)">
      <span className="grid shrink-0 text-(--ts-text-3)">
        <Icon icon={icon} size={14} />
      </span>
      {children}
    </li>
  )
}

/** Their email with a copy button that says it copied. */
function Email({ email }: { email: string }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const done = setTimeout(() => setCopied(false), 1600)
    return () => clearTimeout(done)
  }, [copied])
  return (
    <li className="flex min-h-6 items-center gap-2.5 text-[13px] leading-5">
      <span className="grid shrink-0 text-(--ts-text-3)">
        <Icon icon={Mail01Icon} size={14} />
      </span>
      <span className="min-w-0 truncate text-(--ts-text) select-all">{email}</span>
      <button
        type="button"
        aria-label={copied ? 'Copied' : `Copy ${email}`}
        title={copied ? 'Copied' : 'Copy email'}
        onClick={() => void navigator.clipboard?.writeText(email).then(() => setCopied(true))}
        className={`ts-row -my-1 -mr-1 ml-auto grid size-8 shrink-0 cursor-pointer place-items-center rounded-full outline-none hover:bg-white/[0.07] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) ${
          copied ? 'text-(--ts-accent)' : 'text-(--ts-text-3)'
        }`}
      >
        <Icon icon={copied ? Tick02Icon : Copy01Icon} size={14} />
      </button>
    </li>
  )
}

/**
 * A person's card, from their row in the member list. A Work channel's card adds what their work
 * profile gives: their role, work email and local time. A Friends channel's card never shows them,
 * only the nickname, the channel and the call they are in.
 */
export function MemberCard({
  member,
  channel,
  rooms,
  isMe,
  children,
}: {
  member: Member
  channel: MyChannel
  rooms: Room[]
  isMe: boolean
  /** The row's face and name: the card's trigger. */
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const work = member.work
  const room = rooms.find((each) => each.voice.includes(member.id))
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={`${member.nickname}’s card`}
        className="-ml-1 flex min-w-0 cursor-pointer items-center gap-3 rounded-lg py-0.5 pr-2 pl-1 text-left outline-none hover:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-(--ts-accent)"
      >
        {children}
      </PopoverTrigger>
      <PopoverContent
        aria-label={`${member.nickname}’s card`}
        side="left"
        align="start"
        sideOffset={12}
        collisionPadding={12}
        className="ts-menu z-50 w-[min(20rem,calc(100vw-1.5rem))] rounded-[20px] p-4 outline-none"
        data-member-card={work ? 'work' : 'friends'}
      >
        {open && <Card member={member} channel={channel} room={room} isMe={isMe} />}
      </PopoverContent>
    </Popover>
  )
}

function Card({
  member,
  channel,
  room,
  isMe,
}: {
  member: Member
  channel: MyChannel
  room: Room | undefined
  isMe: boolean
}) {
  const now = useMinute()
  const work = member.work
  const first = work?.firstName ?? member.nickname
  const zone = work?.timeZone
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <Face userId={member.id} name={member.nickname} size={56} />
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-[17px] leading-6 font-semibold text-(--ts-text)">
            {member.nickname}
          </span>
          {work?.role && (
            <span className="truncate text-[13px] leading-5 text-(--ts-text-2)">{work.role}</span>
          )}
          <span className="truncate text-[13px] leading-5 text-(--ts-text-3)">
            {channel.name} · {roleName[member.role]}
          </span>
        </div>
      </div>
      {(work?.email || zone || room) && (
        <ul className="m-0 flex list-none flex-col gap-1.5 border-t border-white/[0.07] p-0 pt-3">
          {work?.email && <Email email={work.email} />}
          {zone && (
            <Line icon={Clock01Icon}>
              <span>
                <span className="text-(--ts-text) tabular-nums">{timeIn(zone, now)}</span>
                {isMe
                  ? ' for you'
                  : ` for ${first}, ${behindOrAhead(offsetMinutes(zone, now), -now.getTimezoneOffset())}`}
              </span>
            </Line>
          )}
          {room && <Line icon={VolumeHighIcon}>In {room.name} now</Line>}
        </ul>
      )}
    </div>
  )
}
