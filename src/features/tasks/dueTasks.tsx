import { Link } from 'react-router'
import { useChannels } from '@/api/queries'
import type { Item } from './api'
import { useProjects } from './api'
import { TypeGlyph } from './marks'

const path = (item: Item) => `/c/${encodeURIComponent(item.channelId)}/tasks/${encodeURIComponent(item.key)}`

/** Whether an item is in its project's last category (done). */
function useIsDone(item: Item) {
  const status = useProjects(item.channelId)
    .data?.find((project) => project.id === item.projectId)
    ?.statuses.find((each) => each.id === item.statusId)
  return status?.category === 'done'
}

/** A due task in the week: a slim line with its glyph and title that opens it; struck once done. */
export function DueChip({ item }: { item: Item }) {
  const done = useIsDone(item)
  return (
    <Link
      to={path(item)}
      data-due-task={item.key}
      title={`${item.key} ${item.title}, due`}
      className="flex h-8 min-w-0 items-center gap-1.5 rounded-md border border-dashed border-white/15 px-2 text-[12px] leading-4 text-(--ts-text-2) outline-none transition-colors duration-150 hover:border-white/30 hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.06]"
    >
      <TypeGlyph type={item.type} size={12} />
      <span className={`truncate ${done ? 'text-(--ts-text-3) line-through' : ''}`}>{item.title}</span>
    </Link>
  )
}

/** Your day's tasks due today, across channels: title, key and channel; each opens the task. */
export function DueToday({ items }: { items: Item[] }) {
  const channels = new Map((useChannels().data ?? []).map((channel) => [channel.id, channel.name]))
  if (!items.length) return null
  return (
    <section aria-label="Due today" className="flex flex-col" data-due-today>
      <h2 className="flex items-baseline gap-2 pb-2 text-[13px] leading-5 text-(--ts-text-3)">
        Due today
        <span className="tabular-nums">{items.length}</span>
      </h2>
      <ul className="-mx-2 flex flex-col">
        {items.map((item) => (
          <li key={item.id}>
            <DueRow item={item} channel={channels.get(item.channelId)} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function DueRow({ item, channel }: { item: Item; channel: string | undefined }) {
  const done = useIsDone(item)
  return (
    <Link
      to={path(item)}
      className="flex min-h-12 items-center gap-3 rounded-lg px-2 py-1.5 outline-none transition-colors duration-150 hover:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset active:bg-white/[0.08]"
    >
      <TypeGlyph type={item.type} size={16} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span
          className={`truncate text-[15px] leading-5 ${done ? 'text-(--ts-text-3) line-through' : 'text-(--ts-text)'}`}
        >
          {item.title}
        </span>
        <span className="truncate text-[13px] leading-5 text-(--ts-text-3)">
          <span className="tabular-nums">{item.key}</span>
          {channel && ` · ${channel}`}
        </span>
      </span>
    </Link>
  )
}
