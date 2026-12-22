import {
  Add01Icon,
  ArrowLeft02Icon,
  ArrowRight02Icon,
  Cancel01Icon,
  Copy01Icon,
  Link01Icon,
} from '@hugeicons/core-free-icons'
import { type FormEvent, useEffect, useState } from 'react'
import { Link as RouterLink } from 'react-router'
import type { Member } from '@/api/types'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { toast } from '@/components/liquid-glass/glass-toast'
import { isTyping } from '@/features/shortcuts/keys'
import {
  type Item,
  LINK_WAYS,
  type Link,
  type LinkWay,
  type Project,
  useItemLinks,
  useLinkMutations,
  useProjects,
  wayOf,
} from './api'
import { StatusRing } from './fields'
import { FlowMark, StatusIcon, TypeGlyph } from './marks'
import { PickMenu } from './PickMenu'

const itemPath = (item: Item) => `/c/${encodeURIComponent(item.channelId)}/tasks/${item.key}`

export const WAY_NAMES: Record<LinkWay, string> = {
  blocked_by: 'Blocked by',
  blocks: 'Blocks',
  relates: 'Relates to',
  duplicates: 'Duplicate of',
  duplicated_by: 'Duplicated by',
}
const WAY_ICONS = {
  blocked_by: ArrowLeft02Icon,
  blocks: ArrowRight02Icon,
  relates: Link01Icon,
  duplicates: Copy01Icon,
  duplicated_by: Copy01Icon,
} as const

type Linked = { link: Link; way: LinkWay; other: Item; project: Project | undefined; done: boolean }

/**
 * An item's links with the items at their other ends, live: the project's loaded items win over
 * the copies the links came with, so a move elsewhere shows at once.
 */
function useLinked(item: Item, items: Item[]): Linked[] {
  const data = useItemLinks(item.id).data
  const projects = useProjects(item.channelId).data ?? []
  if (!data) return []
  const live = new Map(items.map((each) => [each.id, each]))
  return data.links.flatMap((link) => {
    const otherId = link.fromId === item.id ? link.toId : link.fromId
    const other = live.get(otherId) ?? data.items.find((each) => each.id === otherId)
    if (!other) return []
    const project = projects.find((each) => each.id === other.projectId)
    const done = project?.statuses.find((each) => each.id === other.statusId)?.category === 'done'
    return [{ link, way: wayOf(link, item.id), other, project, done }]
  })
}

/**
 * Above everything on an item that waits: what it waits on, where that is and with whom, and a
 * way to open it. Gone once every blocker is done.
 */
function WaitingBanner({ blockers, members }: { blockers: Linked[]; members: Map<string, Member> }) {
  const first = blockers[0]
  if (!first) return null
  const status = first.project?.statuses.find((each) => each.id === first.other.statusId)
  const who = first.other.assigneeId ? members.get(first.other.assigneeId)?.nickname : undefined
  const more = blockers.length - 1
  return (
    <section
      aria-label="Waiting"
      data-waiting-banner
      className="flex items-center gap-4 rounded-[16px] border border-[#f5c26b]/25 bg-[#f5c26b]/[0.06] py-3 pr-3 pl-4"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-[#f5c26b]/[0.12] text-[#f5c26b]">
        <Icon icon={Link01Icon} size={16} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-baseline gap-2 text-[14px] leading-5">
          <span className="shrink-0 text-(--ts-text)">Waiting on</span>
          <span className="ts-nums shrink-0 text-[12px] text-(--ts-text-3)">{first.other.key}</span>
          <span className="min-w-0 truncate text-(--ts-text)">{first.other.title}</span>
        </span>
        <span className="text-[13px] leading-5 text-(--ts-text-2)">
          {status ? `It is ${status.name.toLowerCase()}` : 'It is not done yet'}
          {who ? ` with ${who}` : ''}.
          {more > 0 ? ` ${more} more ${more === 1 ? 'blocks' : 'block'} it too.` : ''}
        </span>
      </span>
      <RouterLink
        to={itemPath(first.other)}
        className="flex h-10 shrink-0 items-center rounded-full border border-white/[0.12] px-4 text-[13px] font-medium text-(--ts-text) outline-none transition-colors hover:bg-white/[0.06] focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.1]"
      >
        Open {first.other.key}
      </RouterLink>
    </section>
  )
}

/** One end of the chain: what blocks this, this item, or what waits for it. */
function ChainCard({
  label,
  item,
  project,
  members,
  self = false,
  done = false,
}: {
  label: string
  item: Item
  project: Project | undefined
  members: Map<string, Member>
  self?: boolean
  done?: boolean
}) {
  const who = item.assigneeId ? members.get(item.assigneeId) : undefined
  const status = project?.statuses.find((each) => each.id === item.statusId)
  const body = (
    <>
      <span className="text-[12px] leading-4 text-(--ts-text-3)">{label}</span>
      <span
        className={`line-clamp-2 text-[14px] leading-5 ${done ? 'text-(--ts-text-2)' : 'text-(--ts-text)'}`}
      >
        {item.title}
      </span>
      <span className="mt-auto flex min-w-0 items-center gap-2">
        {/* The card is narrow: the status alone, its ring and name, without the flow's beads. */}
        {status && (
          <span className="flex min-w-0 items-center gap-2 text-[13px] leading-5 text-(--ts-text-2)">
            {status.category === 'done' ? (
              <span className="grid size-5 shrink-0 place-items-center text-(--ts-accent)">
                <StatusIcon icon={status.icon} size={13} />
              </span>
            ) : (
              <StatusRing icon={status.icon} />
            )}
            <span className="truncate">{status.name}</span>
          </span>
        )}
        {who && (
          <span className="ml-auto">
            <Face userId={who.id} name={who.nickname} size={20} />
          </span>
        )}
      </span>
    </>
  )
  const box = 'flex min-h-[112px] min-w-0 flex-1 flex-col gap-2 rounded-[14px] border p-3'
  if (self)
    return (
      <div className={`${box} border-[#f5c26b]/35 bg-[#f5c26b]/[0.04]`} data-chain-self>
        {body}
      </div>
    )
  return (
    <RouterLink
      to={itemPath(item)}
      className={`${box} border-(--ts-line) bg-white/[0.02] outline-none transition-colors hover:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.08]`}
    >
      {body}
    </RouterLink>
  )
}

/**
 * The link between two cards, drawn as diagram tools draw one: a dot where it leaves, a hairline,
 * a fine chevron where it lands, and "blocks" in a small tag on the line. Amber while the blocker
 * is open, quiet once it is done.
 */
function ChainArrow({ phone, open }: { phone: boolean; open: boolean }) {
  const tone = open ? 'text-[#f5c26b]/75' : 'text-white/30'
  const tag = (
    <span
      className={`relative z-10 grid h-5 place-items-center rounded-full border bg-(--ts-surface) px-2 text-[11px] leading-none ${
        open ? 'border-[#f5c26b]/30 text-[#f5c26b]' : 'border-(--ts-line) text-(--ts-text-3)'
      }`}
    >
      blocks
    </span>
  )
  return (
    <span
      aria-hidden
      className={`relative flex shrink-0 items-center justify-center self-center ${tone} ${
        phone ? 'mx-auto my-2 h-14 w-16 flex-col' : 'mx-2 h-12 w-[92px]'
      }`}
    >
      <svg
        aria-hidden
        className="absolute inset-0 size-full overflow-visible"
        viewBox={phone ? '0 0 64 56' : '0 0 92 48'}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {phone ? (
          <>
            <circle cx="32" cy="2.5" r="2.5" fill="currentColor" stroke="none" />
            <path d="M32 5v46.5" />
            <path d="M28 47.5l4 4 4-4" />
          </>
        ) : (
          <>
            <circle cx="2.5" cy="24" r="2.5" fill="currentColor" stroke="none" />
            <path d="M5 24h83.5" />
            <path d="M84.5 20l4 4-4 4" />
          </>
        )}
      </svg>
      {tag}
    </span>
  )
}

/** The chain: what blocks this item, the item, and what waits for it, left to right. */
function Chain({
  item,
  project,
  linked,
  members,
  phone,
}: {
  item: Item
  project: Project
  linked: Linked[]
  members: Map<string, Member>
  phone: boolean
}) {
  const before = linked.filter((each) => each.way === 'blocked_by')
  const after = linked.filter((each) => each.way === 'blocks')
  if (!before.length && !after.length) return null
  const count = 1 + before.length + after.length
  const side = (list: Linked[], label: string) => {
    const [first] = list
    if (!first) return null
    return (
      <ChainCard
        label={list.length > 1 ? `${label} · ${list.length - 1} more` : label}
        item={first.other}
        project={first.project}
        members={members}
        done={first.done}
      />
    )
  }
  return (
    <section aria-labelledby="chain-title" className="flex flex-col gap-2" data-chain>
      <h2 id="chain-title" className="flex items-baseline gap-2 text-[13px] leading-5 text-(--ts-text-3)">
        The chain <span className="ts-nums">{count} items</span>
      </h2>
      <div
        className={`flex rounded-[16px] border border-(--ts-line) p-3 ${phone ? 'flex-col' : 'items-stretch'}`}
      >
        {side(before, 'Blocks this')}
        {before.length > 0 && <ChainArrow phone={phone} open={before.some((each) => !each.done)} />}
        <ChainCard label="This item" item={item} project={project} members={members} self />
        {after.length > 0 && <ChainArrow phone={phone} open={false} />}
        {side(after, 'Waits for this')}
      </div>
    </section>
  )
}

/**
 * Everything about an item's links: the waiting banner on top, the chain of blocks, then every
 * link as a row with a way to take it off, and Link an item (L) at the end.
 */
export function ItemLinks({
  item,
  project,
  items,
  members,
  now,
  phone,
  place,
}: {
  item: Item
  project: Project
  items: Item[]
  members: Map<string, Member>
  now: Date
  phone: boolean
  /** The banner sits at the top of the page; the chain and the list lower down. */
  place: 'banner' | 'body'
}) {
  const linked = useLinked(item, items)
  if (place === 'banner')
    return (
      <WaitingBanner
        blockers={linked.filter((each) => each.way === 'blocked_by' && !each.done)}
        members={members}
      />
    )
  return (
    <>
      <Chain item={item} project={project} linked={linked} members={members} phone={phone} />
      <LinkList item={item} items={items} linked={linked} members={members} now={now} />
    </>
  )
}

function LinkList({
  item,
  items,
  linked,
  members,
  now,
}: {
  item: Item
  items: Item[]
  linked: Linked[]
  members: Map<string, Member>
  now: Date
}) {
  const { removeLink } = useLinkMutations()
  const [adding, setAdding] = useState(false)
  const order = (way: LinkWay) => LINK_WAYS.indexOf(way)
  const rows = [...linked].sort((a, b) => order(a.way) - order(b.way))

  // L links an item, from anywhere on the page.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'l' || event.metaKey || event.ctrlKey || event.altKey) return
      if (isTyping(event.target) || document.querySelector('[role=dialog],[role=menu]')) return
      event.preventDefault()
      setAdding(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <section aria-labelledby="links-title" className="flex flex-col gap-2" data-links>
      <h2 id="links-title" className="flex items-baseline gap-2 text-[13px] leading-5 text-(--ts-text-3)">
        Links {rows.length > 0 && <span className="ts-nums">{rows.length}</span>}
      </h2>
      <div className="@container rounded-[16px] border border-(--ts-line)">
        {rows.length > 0 && (
          <ul className="flex flex-col border-b border-(--ts-line) py-1">
            {rows.map(({ link, way, other, project, done }) => {
              const who = other.assigneeId ? members.get(other.assigneeId) : undefined
              const open = way === 'blocked_by' && !done
              return (
                <li key={link.id} className="flex items-center gap-1 pr-2 pl-2" data-link-row={way}>
                  <RouterLink
                    to={itemPath(other)}
                    className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-[12px] px-2 outline-none transition-colors hover:bg-white/[0.03] focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset active:bg-white/[0.05]"
                  >
                    <span
                      title={WAY_NAMES[way]}
                      className={`flex shrink-0 items-center gap-2 text-[13px] @[420px]:w-[116px] ${
                        open ? 'text-[#f5c26b]' : 'text-(--ts-text-3)'
                      }`}
                    >
                      <Icon icon={WAY_ICONS[way]} size={14} />
                      {/* On a narrow page the way shows as its arrow; the item gets the room. */}
                      <span className="sr-only @[420px]:not-sr-only">{WAY_NAMES[way]}</span>
                    </span>
                    <TypeGlyph type={other.type} size={16} />
                    <span className="flex min-w-0 flex-1 items-baseline gap-2">
                      <span
                        className={`min-w-0 truncate text-[14px] leading-5 ${done ? 'text-(--ts-text-2)' : 'text-(--ts-text)'}`}
                      >
                        {other.title}
                      </span>
                      <span className="ts-nums hidden shrink-0 text-[12px] leading-5 text-(--ts-text-3) @[420px]:inline">
                        {other.key}
                      </span>
                    </span>
                    <span className="hidden w-[208px] shrink-0 @[640px]:flex">
                      {project && <FlowMark item={other} project={project} now={now} />}
                    </span>
                    <span className="grid w-6 shrink-0 place-items-center">
                      {who && <Face userId={who.id} name={who.nickname} size={22} />}
                    </span>
                  </RouterLink>
                  <button
                    type="button"
                    aria-label={`Take off the link to ${other.key}`}
                    title="Take off the link"
                    onClick={() =>
                      removeLink.mutate(link, {
                        onError: (error) => toast.error('Link not taken off', { description: error.message }),
                      })
                    }
                    className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-(--ts-text-3) outline-none hover:bg-white/[0.07] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.1]"
                  >
                    <Icon icon={Cancel01Icon} size={12} />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        {adding ? (
          <LinkForm item={item} items={items} linked={linked} onDone={() => setAdding(false)} />
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            aria-keyshortcuts="L"
            data-link-add
            className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-b-[16px] px-4 text-left text-[14px] text-(--ts-text-3) outline-none transition-colors hover:bg-white/[0.03] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset active:bg-white/[0.05]"
          >
            <Icon icon={Add01Icon} size={16} />
            Link an item
            <kbd className="grid h-5 place-items-center rounded-[5px] border border-white/15 px-2 text-[11px] leading-none">
              L
            </kbd>
          </button>
        )}
      </div>
    </section>
  )
}

/** How the item links, and to which: words find it by key or title; Enter links the first. */
function LinkForm({
  item,
  items,
  linked,
  onDone,
}: {
  item: Item
  items: Item[]
  linked: Linked[]
  onDone: () => void
}) {
  const { addLink } = useLinkMutations()
  const [way, setWay] = useState<LinkWay>('blocked_by')
  const [text, setText] = useState('')
  const taken = new Set(linked.filter((each) => each.way === way).map((each) => each.other.id))
  const words = text.trim().toLowerCase()
  const matches = items
    .filter((each) => each.id !== item.id && !taken.has(each.id) && each.type !== 'epic')
    .filter((each) => !words || `${each.key} ${each.title}`.toLowerCase().includes(words))
    .slice(0, 6)
  const pick = (other: Item) =>
    addLink.mutate(
      { item, way, other },
      {
        onSuccess: onDone,
        onError: (error) => toast.error('Not linked', { description: error.message }),
      },
    )
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const [first] = matches
    if (first && !addLink.isPending) pick(first)
  }
  return (
    <form
      onSubmit={submit}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !document.querySelector('[role=menu]')) {
          event.stopPropagation()
          onDone()
        }
      }}
      className="flex flex-col gap-1 p-2"
      data-link-form
    >
      <div className="flex items-center gap-2">
        <PickMenu
          label={`How it links: ${WAY_NAMES[way]}`}
          value={way}
          options={LINK_WAYS.map((each) => ({ value: each, label: WAY_NAMES[each] }))}
          onPick={setWay}
          className="flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full border border-(--ts-line) px-3 text-[13px] text-(--ts-text) outline-none transition-colors hover:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.08] data-[popup-open]:bg-white/[0.05]"
        >
          <Icon icon={WAY_ICONS[way]} size={14} />
          {WAY_NAMES[way]}
        </PickMenu>
        <input
          // biome-ignore lint/a11y/noAutofocus: the item to link is what the form asks for.
          autoFocus
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-label="Item to link"
          placeholder="Find an item by key or title"
          className="h-10 min-w-0 flex-1 rounded-full border border-(--ts-line) bg-white/[0.02] px-4 text-[14px] text-(--ts-text) outline-none placeholder:text-(--ts-text-3) focus:border-(--ts-accent)/50"
        />
        <button
          type="button"
          onClick={onDone}
          aria-label="Cancel"
          className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-(--ts-text-3) outline-none hover:bg-white/[0.07] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.1]"
        >
          <Icon icon={Cancel01Icon} size={14} />
        </button>
      </div>
      <ul className="flex flex-col" aria-label="Items to link">
        {matches.map((each, index) => (
          <li key={each.id}>
            <button
              type="button"
              onClick={() => pick(each)}
              className={`flex min-h-10 w-full cursor-pointer items-center gap-3 rounded-[10px] px-3 text-left text-[14px] outline-none transition-colors hover:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset active:bg-white/[0.08] ${
                index === 0 && words ? 'bg-white/[0.04]' : ''
              }`}
            >
              <TypeGlyph type={each.type} size={14} />
              <span className="ts-nums w-14 shrink-0 text-[12px] text-(--ts-text-3)">{each.key}</span>
              <span className="min-w-0 truncate text-(--ts-text)">{each.title}</span>
            </button>
          </li>
        ))}
        {!matches.length && (
          <li className="flex min-h-10 items-center px-3 text-[13px] text-(--ts-text-3)">No item matches</li>
        )}
      </ul>
    </form>
  )
}
