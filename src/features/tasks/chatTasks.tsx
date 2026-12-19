import { useState } from 'react'
import { Link } from 'react-router'
import { useChannels, useMemberMap, useMembers } from '@/api/queries'
import type { Message, Room } from '@/api/types'
import { Face } from '@/components/Face'
import { createDialogController } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import { plainBody } from '@/features/chat/mentions'
import {
  type Item,
  type Project,
  useItem,
  useMeetingTasks,
  useProjects,
  useRoomTasks,
  useTaskMutations,
} from './api'
import { CreateItemDialog } from './CreateItemDialog'
import { FlowMark, PriorityMark, TypeGlyph } from './marks'
import { useMinute } from './TasksScreen'

/** A key typed in a message, such as ATL-142. */
const KEY = /\b([A-Z][A-Z0-9]{1,9}-\d{1,9})\b/g
/** At most this many typed keys in one message become cards. */
const MAX_CARDS = 3
const shortDay = new Intl.DateTimeFormat('en-GB', { weekday: 'short' })

/** Whether the room's channel has Tasks on and a project to put items in. */
export function useTasksHere(room: Room) {
  const channel = useChannels().data?.find((each) => each.id === room.channelId)
  const on = !!channel?.tasksEnabled
  const projects = useProjects(room.channelId)
  return { on, projects: on ? (projects.data ?? []) : [] }
}

/**
 * T on a message: a new task from it, its words as the title. The task links back to the
 * message, and the message shows the task's live status. Returns the opener and the dialog.
 */
export function useTaskFromMessage(room: Room) {
  const { on, projects } = useTasksHere(room)
  const members = useMembers(room.channelId).data ?? []
  const memberMap = useMemberMap(room.channelId)
  const { createItem } = useTaskMutations()
  const [controller] = useState(() => createDialogController())
  const [message, setMessage] = useState<Message | null>(null)
  const first = projects[0]
  const open = (picked: Message) => {
    setMessage(picked)
    void controller.open()
  }
  const initial = message
    ? plainBody(message.body ?? '', memberMap)
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 200)
    : ''
  const dialog = first ? (
    <CreateItemDialog
      controller={controller}
      project={first}
      projects={projects}
      members={members}
      initial={initial}
      note="The task links back here, and this message shows its status."
      onCreate={(input, project) =>
        createItem
          .mutateAsync({ projectId: project.id, input: { ...input, sourceMessageId: message?.id } })
          .then((item) => toast.success(`${item.key} created`, { description: item.title }))
          .catch((error: Error) => {
            toast.error('Task not created', { description: error.message })
            throw error
          })
      }
    />
  ) : null
  return { canMake: on && !!first, open, dialog }
}

/**
 * Under a message: the tasks made from it, each a slim live chip (key, where it is in the flow,
 * who has it); and a card for each task key typed in it.
 */
export function MessageTasks({ message, room }: { message: Message; room: Room }) {
  const { on, projects } = useTasksHere(room)
  const made = (useRoomTasks(room.id, on).data ?? []).filter((item) => item.sourceMessageId === message.id)
  const keys = on && message.body ? typedKeys(message.body, projects, made) : []
  if (!on || (!made.length && !keys.length)) return null
  return (
    <div className="mt-1.5 flex flex-col items-start gap-1.5" data-message-tasks>
      {made.map((item) => (
        <TaskChip key={item.id} item={item} project={projects.find((p) => p.id === item.projectId)} />
      ))}
      {keys.map((key) => (
        <TaskCard key={key} channelId={room.channelId} itemKey={key} projects={projects} />
      ))}
    </div>
  )
}

/** Keys of this channel's projects typed in the words, once each, not ones already shown as chips. */
function typedKeys(body: string, projects: Project[], made: Item[]) {
  const known = new Set(projects.map((project) => project.key))
  const shown = new Set(made.map((item) => item.key))
  const keys = [...new Set([...body.matchAll(KEY)].map((match) => match[1] as string))]
  return keys.filter((key) => known.has(key.split('-')[0] ?? '') && !shown.has(key)).slice(0, MAX_CARDS)
}

const path = (item: Item) => `/c/${encodeURIComponent(item.channelId)}/tasks/${encodeURIComponent(item.key)}`

/** The task a message became: one slim line that opens it. */
function TaskChip({ item, project }: { item: Item; project: Project | undefined }) {
  const now = useMinute()
  const members = useMemberMap(item.channelId)
  const assignee = item.assigneeId ? members.get(item.assigneeId) : undefined
  return (
    <Link
      to={path(item)}
      data-task-chip={item.key}
      aria-label={`${item.key} ${item.title}`}
      className="flex h-8 max-w-full items-center gap-2 rounded-full border border-(--ts-line) bg-white/[0.03] pr-2 pl-2.5 text-[13px] text-(--ts-text-2) outline-none transition-colors duration-150 hover:border-(--ts-line-lit) hover:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset active:bg-white/[0.08]"
    >
      <TypeGlyph type={item.type} size={14} />
      <span className="shrink-0 tabular-nums">{item.key}</span>
      {project && <FlowMark item={item} project={project} now={now} showTime={false} />}
      {assignee && <Face userId={assignee.id} name={assignee.nickname} size={18} />}
    </Link>
  )
}

/** A task named by its key in a message: its title, where it is, priority, who has it, due day. */
function TaskCard({
  channelId,
  itemKey,
  projects,
}: {
  channelId: string
  itemKey: string
  projects: Project[]
}) {
  const { data: item } = useItem(channelId, itemKey)
  const now = useMinute()
  const members = useMemberMap(channelId)
  if (!item) return null
  const project = projects.find((each) => each.id === item.projectId)
  const assignee = item.assigneeId ? members.get(item.assigneeId) : undefined
  return (
    <Link
      to={path(item)}
      data-task-card={item.key}
      className="flex w-[min(28rem,100%)] flex-col gap-1.5 rounded-[12px] border border-(--ts-line) bg-white/[0.03] px-3.5 py-2.5 outline-none transition-colors duration-150 hover:border-(--ts-line-lit) hover:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset active:bg-white/[0.08]"
    >
      <span className="truncate text-[15px] leading-5 font-medium text-(--ts-text)">{item.title}</span>
      <span className="flex min-w-0 items-center gap-2 text-[13px] leading-5 text-(--ts-text-2)">
        <TypeGlyph type={item.type} size={14} />
        <span className="shrink-0 tabular-nums">{item.key}</span>
        {project && <FlowMark item={item} project={project} now={now} showTime={false} />}
        <span className="ml-auto flex shrink-0 items-center gap-2">
          <PriorityMark priority={item.priority} size={16} />
          {assignee && <Face userId={assignee.id} name={assignee.nickname} size={18} />}
          {item.dueOn && (
            <span className="tabular-nums">{shortDay.format(new Date(`${item.dueOn}T12:00:00`))}</span>
          )}
        </span>
      </span>
    </Link>
  )
}

/**
 * A meeting's tasks, in its details: made in its room or put on it. Each row opens the task;
 * nothing shows when there are none or the channel has Tasks off.
 */
export function MeetingTasks({
  meetingId,
  channelId,
  on,
}: {
  meetingId: string
  channelId: string
  on: boolean
}) {
  const items = useMeetingTasks(meetingId, on).data ?? []
  const projects = useProjects(channelId).data ?? []
  const now = useMinute()
  const members = useMemberMap(channelId)
  if (!on || !items.length) return null
  return (
    <section className="flex flex-col gap-2" aria-label="Tasks" data-meeting-tasks>
      <span className="flex items-baseline justify-between text-[13px]">
        <span className="text-(--ts-text-2)">Tasks</span>
        <span className="text-(--ts-text-3) tabular-nums">{items.length}</span>
      </span>
      <ul className="-mx-2 flex flex-col">
        {items.map((item) => {
          const project = projects.find((each) => each.id === item.projectId)
          const assignee = item.assigneeId ? members.get(item.assigneeId) : undefined
          return (
            <li key={item.id}>
              <Link
                to={path(item)}
                className="flex min-h-12 flex-col justify-center gap-0.5 rounded-lg px-2 py-1.5 outline-none transition-colors duration-150 hover:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset active:bg-white/[0.08]"
              >
                <span className="truncate text-[13px] leading-5 text-(--ts-text)">{item.title}</span>
                <span className="flex min-w-0 items-center gap-2 text-[12px] leading-5 text-(--ts-text-3)">
                  <TypeGlyph type={item.type} size={13} />
                  <span className="shrink-0 tabular-nums">{item.key}</span>
                  {project && <FlowMark item={item} project={project} now={now} showTime={false} />}
                  {assignee && (
                    <span className="ml-auto shrink-0">
                      <Face userId={assignee.id} name={assignee.nickname} size={18} />
                    </span>
                  )}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
