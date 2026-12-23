import {
  ArrowDown01Icon,
  ArrowLeft01Icon,
  Calendar03Icon,
  Cancel01Icon,
  Delete02Icon,
  Message01Icon,
  PencilEdit02Icon,
} from '@hugeicons/core-free-icons'
import { type ReactNode, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { canManage, useMe, useMemberMap, useMembers, useRooms } from '@/api/queries'
import type { MyChannel } from '@/api/types'
import { ConfirmDialog, fieldClass } from '@/components/Dialog'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { createConfirm, createDialogController } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import { MoreMenu } from '@/components/Menu'
import { NameDialog } from '@/components/NameDialog'
import { Panel } from '@/components/Panel'
import { ToolEmpty, ToolScreen } from '@/features/channel/ToolScreen'
import { useIsPhone } from '@/lib/media'
import {
  type Item,
  type ItemInput,
  isWork,
  type Project,
  useItem,
  useItems,
  useProjects,
  useSprints,
  useTaskMutations,
  WORK_TYPES,
} from './api'
import { FollowButton } from './FollowButton'
import {
  assigneeOptions,
  BACKLOG,
  NO_ONE,
  pointOptions,
  pointsFrom,
  pointsValue,
  priorityOptions,
  sprintOptions,
  statusOptions,
} from './fields'
import { ItemActivity, ItemCommentBox } from './ItemActivity'
import { EpicProgress, EpicTree, ParentLine, SubTasks } from './ItemFamily'
import { ItemLinks } from './ItemLinks'
import { FlowMark, PRIORITY_NAMES, PriorityMark, StatusIcon, TYPE_NAMES, TypeGlyph } from './marks'
import { PickMenu } from './PickMenu'
import { useCreateKey, useMinute } from './TasksScreen'

const quietButton =
  'grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-(--ts-text-2) outline-none hover:bg-white/[0.07] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent)'
const picker =
  'flex h-10 w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border border-(--ts-line) bg-white/[0.02] px-3 text-left text-[13px] text-(--ts-text) outline-none transition-colors hover:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-(--ts-accent) data-[popup-open]:bg-white/[0.05]'
const NO_EPIC = 'none'
const created = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

function Chevron() {
  return (
    <span className="ml-auto grid shrink-0 text-(--ts-text-3)">
      <Icon icon={ArrowDown01Icon} size={14} />
    </span>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[13px] leading-5 text-(--ts-text-3)">{label}</span>
      {children}
    </div>
  )
}

/**
 * One item at /c/:channelId/tasks/ATL-142: its title, where it is in the flow and its description
 * in the panel; its status, priority, who has it, due date and type beside it (under it on a
 * phone). Everything saves as it changes.
 */
export function ItemScreen({ channel }: { channel: MyChannel }) {
  const { key = '' } = useParams()
  const navigate = useNavigate()
  const isPhone = useIsPhone()
  const now = useMinute()
  const meId = useMe().data?.id
  const { data: item, isPending, isError } = useItem(channel.id, key)
  const project = useProjects(channel.id).data?.find((p) => p.id === item?.projectId)
  const projectItems = useItems(project?.id).data ?? []
  const memberMap = useMemberMap(channel.id)
  const { updateItem, deleteItem } = useTaskMutations()
  const [rename] = useState(() => createDialogController())
  const [confirmDelete] = useState(() => createConfirm())
  const back = () => navigate(`/c/${channel.id}/tasks${project ? `?project=${project.id}` : ''}`)
  // C still makes a new item: from the list.
  useCreateKey(back, false)

  // Escape goes back to the list.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      const target = event.target as HTMLElement
      if (target.closest('input, textarea, [contenteditable]')) return
      if (document.querySelector('[role=dialog],[role=alertdialog],[role=menu]')) return
      back()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (isPending) return null
  if (isError || !item || !project)
    return (
      <ToolScreen channel={channel} name="tasks" title="Tasks" subtitle={key.toUpperCase()}>
        <ToolEmpty
          title={`No item ${key.toUpperCase()}`}
          body="It may have been deleted, or its project renamed."
        />
      </ToolScreen>
    )

  const save = (patch: Partial<ItemInput>) =>
    updateItem.mutate(
      { item, patch },
      { onError: (error) => toast.error('Not saved', { description: error.message }) },
    )
  const canDelete = item.reporterId === meId || canManage(channel.role)

  const details = (
    <ItemDetails
      item={item}
      project={project}
      items={projectItems}
      channelId={channel.id}
      onSave={save}
      phone={isPhone}
    />
  )

  return (
    <ToolScreen
      channel={channel}
      name="tasks"
      oneLine
      title={
        <span className="flex min-w-0 items-center gap-3">
          <TypeGlyph type={item.type} size={22} />
          <span className="truncate">{item.title}</span>
        </span>
      }
      subtitle={`${project.name} / ${item.key}`}
      actions={
        <div className="flex items-center gap-1">
          <FollowButton itemId={item.id} compact={isPhone} />
          <MoreMenu
            label="Item options"
            actions={[
              { label: 'Rename', icon: PencilEdit02Icon, onSelect: () => void rename.open() },
              ...(canDelete
                ? [
                    null,
                    {
                      label: 'Delete item',
                      icon: Delete02Icon,
                      onSelect: async () => {
                        if (!(await confirmDelete())) return
                        deleteItem.mutate(item, {
                          onSuccess: () => {
                            toast.success(`${item.key} deleted`)
                            back()
                          },
                          onError: (error) => toast.error('Item not deleted', { description: error.message }),
                        })
                      },
                    },
                  ]
                : []),
            ]}
          />
          <button
            type="button"
            aria-label="Back to the list"
            title="Back to the list (Esc)"
            onClick={back}
            className={quietButton}
          >
            <Icon icon={isPhone ? ArrowLeft01Icon : Cancel01Icon} />
          </button>
        </div>
      }
      aside={
        <Panel as="aside" name="item" label={`${item.key} details`} className="col-[4] overflow-y-auto">
          {details}
        </Panel>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-2 pt-5 pb-2">
        <ItemLinks
          place="banner"
          item={item}
          project={project}
          items={projectItems}
          members={memberMap}
          now={now}
          phone={isPhone}
        />
        <ParentLine item={item} items={projectItems} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2" data-item-flow>
          <FlowMark item={item} project={project} now={now} />
          <span className="flex items-center gap-2 text-[13px] text-(--ts-text-2)">
            <PriorityMark priority={item.priority} />
            {PRIORITY_NAMES[item.priority]}
          </span>
        </div>
        {item.type === 'epic' && (
          <>
            <EpicProgress epic={item} project={project} items={projectItems} />
            <EpicTree epic={item} project={project} items={projectItems} members={memberMap} now={now} />
          </>
        )}
        <Description
          key={`${item.id}-${item.updatedAt}`}
          item={item}
          onSave={(description) => save({ description })}
        />
        <SubTasks item={item} project={project} items={projectItems} members={memberMap} now={now} />
        <ItemLinks
          place="body"
          item={item}
          project={project}
          items={projectItems}
          members={memberMap}
          now={now}
          phone={isPhone}
        />
        {isPhone && <div className="border-t border-(--ts-line) pt-5">{details}</div>}
        <ItemActivity item={item} channel={channel} now={now} />
      </div>
      <div className="shrink-0 px-2 pt-2 pb-2">
        <ItemCommentBox item={item} channel={channel} />
      </div>
      <NameDialog
        controller={rename}
        title="Rename item"
        description={`${item.key} keeps its key.`}
        label="Title"
        submitLabel="Save"
        initial={item.title}
        maxLength={200}
        onSubmit={(title) => save({ title })}
      />
      <ConfirmDialog
        controller={confirmDelete.controller}
        title={`Delete ${item.key}?`}
        description="It goes for everyone. Its key is not used again."
        confirmLabel="Delete item"
      />
    </ToolScreen>
  )
}

/** The description: plain text, edited in place, saved when the field is left. */
function Description({ item, onSave }: { item: Item; onSave: (description: string) => void }) {
  const [text, setText] = useState(item.description)
  const commit = () => {
    if (text !== item.description) onSave(text)
  }
  return (
    <label className="flex flex-col gap-2">
      <span className="text-[13px] leading-5 text-(--ts-text-3)">Description</span>
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) event.currentTarget.blur()
          if (event.key === 'Escape') {
            setText(item.description)
            event.currentTarget.blur()
          }
        }}
        placeholder="What is it, and when is it done?"
        maxLength={20_000}
        rows={Math.min(16, Math.max(4, text.split('\n').length + 1))}
        className="w-full resize-none rounded-[14px] border border-transparent bg-transparent px-3 py-2.5 -mx-3 text-[15px] leading-6 text-(--ts-text) outline-none transition-colors placeholder:text-(--ts-text-3) hover:border-(--ts-line) focus:border-(--ts-accent)/40 focus:bg-(--ts-raised)"
      />
    </label>
  )
}

function ItemDetails({
  item,
  project,
  items,
  channelId,
  onSave,
  phone,
}: {
  item: Item
  project: Project
  items: Item[]
  channelId: string
  onSave: (patch: Partial<ItemInput>) => void
  phone: boolean
}) {
  const members = useMembers(channelId).data ?? []
  const sprints = (useSprints(project.id).data?.sprints ?? []).filter((each) => each.state !== 'done')
  const sprint = item.sprintId ? sprintNameOf(item.sprintId, sprints) : 'Backlog'
  const memberMap = useMemberMap(channelId)
  const status = project.statuses.find((s) => s.id === item.statusId)
  const assignee = item.assigneeId ? memberMap.get(item.assigneeId) : undefined
  const reporter = item.reporterId ? memberMap.get(item.reporterId) : undefined
  const epics = items.filter((each) => each.type === 'epic')
  const epic = epics.find((each) => each.id === item.parentId)
  // A sub-task keeps its type; the rest move between the work types and epic.
  const types = item.type === 'subtask' ? [] : (['epic', ...WORK_TYPES] as const)
  return (
    <div className={`flex flex-col gap-5 ${phone ? '' : 'pt-1'}`} data-item-details>
      <Field label="Status">
        <PickMenu
          label={`Status: ${status?.name ?? ''}`}
          value={item.statusId}
          options={statusOptions(project, undefined, undefined, item.statusId)}
          onPick={(statusId) => onSave({ statusId })}
          className={picker}
        >
          {status && (
            <span className="grid size-6 place-items-center rounded-full border border-(--ts-accent)/50 bg-(--ts-accent)/[0.14] text-[#b6f5e4]">
              <StatusIcon icon={status.icon} size={13} />
            </span>
          )}
          <span className="truncate">{status?.name}</span>
          <Chevron />
        </PickMenu>
      </Field>
      <Field label="Priority">
        <PickMenu
          label={`Priority: ${PRIORITY_NAMES[item.priority]}`}
          value={item.priority}
          options={priorityOptions()}
          onPick={(priority) => onSave({ priority })}
          className={picker}
        >
          <PriorityMark priority={item.priority} />
          <span className="truncate">{PRIORITY_NAMES[item.priority]}</span>
          <Chevron />
        </PickMenu>
      </Field>
      {item.type !== 'epic' && (
        <Field label="Points">
          <PickMenu
            label={`Points: ${item.points ?? 'none'}`}
            value={pointsValue(item.points)}
            options={pointOptions()}
            onPick={(value) => onSave({ points: pointsFrom(value) })}
            className={picker}
          >
            <span className="ts-nums grid h-6 min-w-6 place-items-center rounded-md bg-white/[0.06] px-[8px] text-[12px] text-(--ts-text-2)">
              {item.points ?? '–'}
            </span>
            <span className={`truncate ${item.points === null ? 'text-(--ts-text-2)' : ''}`}>
              {item.points === null
                ? 'No points'
                : `${item.points} ${item.points === 1 ? 'point' : 'points'}`}
            </span>
            <Chevron />
          </PickMenu>
        </Field>
      )}
      <Field label="Assignee">
        <PickMenu
          label={`Assignee: ${assignee?.nickname ?? 'no one'}`}
          value={item.assigneeId ?? NO_ONE}
          options={assigneeOptions(members)}
          onPick={(id) => onSave({ assigneeId: id === NO_ONE ? null : id })}
          className={picker}
        >
          {assignee ? (
            <Face userId={assignee.id} name={assignee.nickname} size={24} />
          ) : (
            <span className="size-6 rounded-[5.3px] border border-dashed border-white/20" />
          )}
          <span className={`truncate ${assignee ? '' : 'text-(--ts-text-2)'}`}>
            {assignee?.nickname ?? 'No one'}
          </span>
          <Chevron />
        </PickMenu>
      </Field>
      {isWork(item.type) && (
        <Field label="Epic">
          <PickMenu
            label={`Epic: ${epic?.title ?? 'none'}`}
            value={item.parentId ?? NO_EPIC}
            options={[
              { value: NO_EPIC, label: 'No epic' },
              ...epics.map((each) => ({
                value: each.id,
                label: each.title,
                hint: each.key,
                mark: <TypeGlyph type="epic" />,
              })),
            ]}
            onPick={(value) => onSave({ parentId: value === NO_EPIC ? null : value })}
            className={picker}
          >
            {epic ? (
              <TypeGlyph type="epic" />
            ) : (
              <span className="size-4 shrink-0 rounded-[4px] border border-dashed border-white/20" />
            )}
            <span className={`truncate ${epic ? '' : 'text-(--ts-text-2)'}`}>{epic?.title ?? 'No epic'}</span>
            <Chevron />
          </PickMenu>
        </Field>
      )}
      {isWork(item.type) && (
        <Field label="Sprint">
          <PickMenu
            label={`Sprint: ${sprint}`}
            value={item.sprintId ?? BACKLOG}
            options={sprintOptions(sprints)}
            onPick={(value) => onSave({ sprintId: value === BACKLOG ? null : value })}
            className={picker}
          >
            <span
              className={`size-2 shrink-0 rounded-full ${
                sprints.find((each) => each.id === item.sprintId)?.state === 'active'
                  ? 'bg-(--ts-accent)'
                  : 'border border-white/30'
              }`}
            />
            <span className={`truncate ${item.sprintId ? '' : 'text-(--ts-text-2)'}`}>{sprint}</span>
            <Chevron />
          </PickMenu>
        </Field>
      )}
      <Field label="Due">
        <span className="flex items-center gap-2">
          <input
            type="date"
            aria-label="Due date"
            value={item.dueOn ?? ''}
            onChange={(event) => onSave({ dueOn: event.target.value || null })}
            className={`${fieldClass} ts-nums min-w-0 flex-1 [color-scheme:dark] ${phone ? '' : '!text-[13px]'}`}
          />
          {item.dueOn && (
            <button
              type="button"
              aria-label="No due date"
              title="No due date"
              onClick={() => onSave({ dueOn: null })}
              className={quietButton}
            >
              <Icon icon={Cancel01Icon} size={14} />
            </button>
          )}
        </span>
      </Field>
      <Field label="Type">
        {types.length ? (
          <PickMenu
            label={`Type: ${TYPE_NAMES[item.type]}`}
            value={item.type}
            options={types.map((each) => ({
              value: each,
              label: TYPE_NAMES[each],
              mark: <TypeGlyph type={each} />,
            }))}
            // An epic sits under nothing, so it leaves its own epic.
            onPick={(type) => onSave(type === 'epic' ? { type, parentId: null } : { type })}
            className={picker}
          >
            <TypeGlyph type={item.type} />
            <span className="truncate">{TYPE_NAMES[item.type]}</span>
            <Chevron />
          </PickMenu>
        ) : (
          <span className="flex h-10 items-center gap-2.5 px-3 text-[13px] text-(--ts-text-2)">
            <TypeGlyph type={item.type} />
            {TYPE_NAMES[item.type]}
          </span>
        )}
      </Field>
      <ItemSources item={item} />
      <p className="flex items-center gap-2 border-t border-(--ts-line) pt-4 text-[13px] leading-5 text-(--ts-text-3)">
        {reporter && <Face userId={reporter.id} name={reporter.nickname} size={20} />}
        <span className="min-w-0 truncate">
          {reporter ? `Reported by ${reporter.nickname}` : 'Reported'} ·{' '}
          {created.format(new Date(item.createdAt))}
        </span>
      </p>
    </div>
  )
}

/** A sprint's name; a finished one is no longer offered but is still named. */
function sprintNameOf(id: string, open: { id: string; name: string }[]) {
  return open.find((each) => each.id === id)?.name ?? 'A finished sprint'
}

const sourceLink =
  'flex min-h-10 items-center gap-2.5 rounded-lg px-2 -mx-2 text-[13px] leading-5 text-(--ts-text-2) outline-none transition-colors duration-150 hover:bg-white/[0.05] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.08]'

/** Where it came from: the message it was made from, the meeting it is on. Links to both. */
function ItemSources({ item }: { item: Item }) {
  const rooms = useRooms(item.channelId).data ?? []
  if (!item.sourceRoomId && !item.meetingId) return null
  const room = rooms.find((each) => each.id === item.sourceRoomId)
  const channel = `/c/${encodeURIComponent(item.channelId)}`
  return (
    <div className="flex flex-col" data-item-sources>
      {item.sourceRoomId && room && !room.meeting && (
        <Link to={`${channel}/r/${encodeURIComponent(room.id)}`} className={sourceLink}>
          <Icon icon={Message01Icon} size={16} />
          <span className="min-w-0 truncate">Made from a message in {room.name}</span>
        </Link>
      )}
      {item.meetingId && (
        <Link to={`${channel}/calendar?meeting=${encodeURIComponent(item.meetingId)}`} className={sourceLink}>
          <Icon icon={Calendar03Icon} size={16} />
          <span className="min-w-0 truncate">
            {item.sourceRoomId ? 'Made in a meeting' : 'On a meeting'} · Open in Calendar
          </span>
        </Link>
      )}
    </div>
  )
}
