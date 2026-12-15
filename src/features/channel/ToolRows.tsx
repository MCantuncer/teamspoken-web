import { Calendar03Icon, CheckListIcon } from '@hugeicons/core-free-icons'
import { Link, useMatch } from 'react-router'
import type { MyChannel } from '@/api/types'
import { Icon } from '@/components/Icon'
import { rowClass } from '@/components/Panel'

export type Tool = 'calendar' | 'tasks'

/** The tools a channel has switched on, in the order they stand above its rooms. */
export function channelTools(channel: MyChannel): Tool[] {
  return [
    ...(channel.calendarEnabled ? (['calendar'] as const) : []),
    ...(channel.tasksEnabled ? (['tasks'] as const) : []),
  ]
}

const TOOLS = {
  calendar: { name: 'Calendar', icon: Calendar03Icon },
  tasks: { name: 'Tasks', icon: CheckListIcon },
} as const

/**
 * Calendar and Tasks above the rooms, when the channel has them on, with a hairline below that
 * keeps them apart from the rooms. Nothing at all when both are off.
 */
export function ToolRows({ channel }: { channel: MyChannel }) {
  const tools = channelTools(channel)
  const open = useMatch('/c/:channelId/:tool')?.params.tool
  if (!tools.length) return null
  return (
    <div className="mb-2 flex flex-col">
      <ul className="flex flex-col gap-2" aria-label="Tools">
        {tools.map((tool) => (
          <li key={tool}>
            <ToolRow channelId={channel.id} tool={tool} current={open === tool} />
          </li>
        ))}
      </ul>
      <div aria-hidden className="mx-3 mt-2 h-px bg-(--ts-line)" />
    </div>
  )
}

function ToolRow({ channelId, tool, current }: { channelId: string; tool: Tool; current: boolean }) {
  const { name, icon } = TOOLS[tool]
  return (
    <Link
      to={`/c/${channelId}/${tool}`}
      aria-current={current ? 'page' : undefined}
      data-row
      data-tool={tool}
      className={`${rowClass} text-[15px] ${
        current
          ? 'bg-(--ts-raised) font-medium text-(--ts-text) shadow-[inset_0_1px_0_rgb(255_255_255/0.04)]'
          : 'text-(--ts-text-2) hover:bg-(--ts-raised)/60'
      }`}
    >
      <span aria-hidden className={`flex shrink-0 ${current ? 'text-(--ts-text-2)' : 'text-(--ts-text-3)'}`}>
        <Icon icon={icon} size={16} />
      </span>
      <span className="truncate">{name}</span>
    </Link>
  )
}
