import { useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useEffect, useId, useRef, useState } from 'react'
import { api } from '@/api/endpoints'
import { keys, upsertChannel, useBans, useFeatures } from '@/api/queries'
import type { ChannelBan, ChannelKind, InvitePolicy, MyChannel } from '@/api/types'
import { ChannelTile } from '@/components/ChannelTile'
import { Choice } from '@/components/Choice'
import {
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogMain,
  DialogTitle,
  fieldClass,
  listButton,
} from '@/components/Dialog'
import { Face } from '@/components/Face'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import { GlassDialog } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import { useTheme } from '@/features/theme/useTheme'
import type { DialogController } from '@/lib/dialog'
import { formatDate, formatFull } from '@/lib/format'
import { hueOf, portrait } from '@/lib/portrait/portrait'
import { squareIcon } from '@/lib/squareImage'

/** The channel colours on offer: soft, readable lights, ten across. */
export const CHANNEL_COLORS = [
  { value: '#f87171', name: 'Coral' },
  { value: '#fb923c', name: 'Tangerine' },
  { value: '#fbbf24', name: 'Amber' },
  { value: '#a3e635', name: 'Lime' },
  { value: '#34d399', name: 'Emerald' },
  { value: '#2dd4bf', name: 'Teal' },
  { value: '#38bdf8', name: 'Sky' },
  { value: '#818cf8', name: 'Indigo' },
  { value: '#a78bfa', name: 'Violet' },
  { value: '#f472b6', name: 'Pink' },
] as const

const SLOW_MODES = [
  { value: 0, label: 'Off' },
  { value: 5, label: '5 s', 'aria-label': '5 seconds' },
  { value: 30, label: '30 s', 'aria-label': '30 seconds' },
  { value: 60, label: '1 min', 'aria-label': '1 minute' },
  { value: 300, label: '5 min', 'aria-label': '5 minutes' },
] as const

const KIND_CHOICES = [
  { value: 'work', label: 'Work' },
  { value: 'friends', label: 'Friends' },
] as const

const INVITE_POLICIES = [
  { value: 'admins', label: 'Admins' },
  { value: 'everyone', label: 'Everyone' },
] as const

/** The icon as it stands in the form: the saved one, a picked one, or none (the colour tile). */
type IconDraft = { kind: 'saved' } | { kind: 'picked'; blob: Blob; url: string } | { kind: 'none' }

type Props = { controller: DialogController; channel: MyChannel }

/**
 * Channel settings, for admins and the owner: the channel's icon, name and colour, who may invite,
 * slow mode for its chat, Calendar and Tasks, and who is banned. Nothing is saved until Save; then each change goes in
 * turn.
 */
export function ChannelSettingsDialog({ controller, channel }: Props) {
  // A fresh form each time it opens, from the channel as it is now.
  const [session, setSession] = useState(0)
  return (
    <GlassDialog controller={controller} onOpenChange={(open) => open && setSession((n) => n + 1)}>
      <DialogContent className="w-[min(30rem,calc(100%-2rem))] text-[13px]">
        <DialogTitle>Channel settings</DialogTitle>
        <DialogDescription>Everyone in {channel.name} sees these.</DialogDescription>
        <SettingsForm key={session} channel={channel} />
      </DialogContent>
    </GlassDialog>
  )
}

function SettingsForm({ channel }: { channel: MyChannel }) {
  const client = useQueryClient()
  const filesOn = useFeatures().data?.files === true
  const [name, setName] = useState(channel.name)
  const [color, setColor] = useState(channel.color)
  const [icon, setIcon] = useState<IconDraft>(channel.iconUrl ? { kind: 'saved' } : { kind: 'none' })
  const [invitePolicy, setInvitePolicy] = useState<InvitePolicy>(channel.invitePolicy ?? 'admins')
  const [slowMode, setSlowMode] = useState(channel.slowModeSeconds ?? 0)
  const [calendarOn, setCalendarOn] = useState(channel.calendarEnabled === true)
  const [tasksOn, setTasksOn] = useState(channel.tasksEnabled === true)
  const [kind, setKind] = useState<ChannelKind>(channel.kind ?? 'friends')
  const [funOn, setFunOn] = useState(channel.funEnabled !== false)
  const owner = channel.role === 'owner'
  const bans = useBans(channel.id)
  /** Bans to lift on Save. */
  const [unbans, setUnbans] = useState<ReadonlySet<string>>(new Set())
  const toggleUnban = (userId: string) =>
    setUnbans((current) => {
      const next = new Set(current)
      if (!next.delete(userId)) next.add(userId)
      return next
    })
  const picker = useRef<HTMLInputElement>(null)
  const ids = { kind: useId(), color: useId(), invite: useId(), slow: useId(), icon: useId(), bans: useId() }

  // A picked image's preview lives as long as it is the one shown.
  useEffect(() => () => (icon.kind === 'picked' ? URL.revokeObjectURL(icon.url) : undefined), [icon])

  const pick = async (file: File | undefined) => {
    if (!file) return
    try {
      const blob = await squareIcon(file)
      setIcon({ kind: 'picked', blob, url: URL.createObjectURL(blob) })
    } catch {
      toast.error('Couldn’t use that image', { description: 'Try a PNG, JPEG or WebP picture.' })
    }
  }

  const save = (event: FormEvent) => {
    const trimmed = name.trim()
    const patch = {
      ...(trimmed && trimmed !== channel.name ? { name: trimmed } : {}),
      ...(color !== channel.color ? { color } : {}),
      ...(invitePolicy !== channel.invitePolicy ? { invitePolicy } : {}),
      ...(slowMode !== channel.slowModeSeconds ? { slowModeSeconds: slowMode } : {}),
      ...(calendarOn !== (channel.calendarEnabled === true) ? { calendarEnabled: calendarOn } : {}),
      ...(tasksOn !== (channel.tasksEnabled === true) ? { tasksEnabled: tasksOn } : {}),
      ...(kind !== (channel.kind ?? 'friends') ? { kind } : {}),
      ...(funOn !== (channel.funEnabled !== false) ? { funEnabled: funOn } : {}),
    }
    if (!trimmed) event.preventDefault()
    const iconChange =
      icon.kind === 'picked'
        ? () => api.setChannelIcon(channel.id, icon.blob)
        : icon.kind === 'none' && channel.iconUrl
          ? () => api.removeChannelIcon(channel.id)
          : null
    void (async () => {
      try {
        if (Object.keys(patch).length) upsertChannel(client, await api.updateChannel(channel.id, patch))
        if (iconChange) upsertChannel(client, await iconChange())
        if (unbans.size) {
          try {
            for (const userId of unbans) await api.unban(channel.id, userId)
            toast.success(unbans.size === 1 ? 'Ban lifted' : `${unbans.size} bans lifted`)
          } finally {
            void client.invalidateQueries({ queryKey: keys.bans(channel.id) })
          }
        }
      } catch (error) {
        toast.error('Some settings weren’t saved', {
          description: error instanceof Error ? error.message : 'Try again in a moment.',
        })
      }
    })()
  }

  const preview = icon.kind === 'picked' ? icon.url : null
  const shown = { ...channel, color, iconUrl: icon.kind === 'none' ? null : channel.iconUrl }

  return (
    <form method="dialog" className="flex min-h-0 flex-col gap-4" onSubmit={save}>
      <div className="-mx-3 flex min-h-0 scroll-py-2 flex-col gap-6 overflow-x-hidden overflow-y-auto px-3 pb-1">
        {/* Icon: the tile as it will look; beside it, what it is and the ways to change it. */}
        <div className="flex items-center gap-4">
          <ChannelTile channel={shown} preview={preview} size={88} />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <span className="flex flex-col">
              <span className="text-[15px] leading-5 text-(--ts-text)" id={ids.icon}>
                Icon
              </span>
              <span className="text-[13px] leading-5 text-pretty text-(--ts-text-2)">
                {filesOn ? 'A square picture works best.' : 'Pictures are off on this server.'}
              </span>
            </span>
            {filesOn && (
              <div className="-ml-1 flex items-center gap-1">
                <button
                  type="button"
                  aria-describedby={ids.icon}
                  className={`${listButton} ml-1`}
                  onClick={() => picker.current?.click()}
                >
                  {icon.kind === 'none' ? 'Upload picture' : 'Change'}
                </button>
                {icon.kind !== 'none' && (
                  <button
                    type="button"
                    className="ts-row h-10 cursor-pointer rounded-full px-3 text-[13px] font-medium text-(--ts-text-2) outline-none hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent)"
                    onClick={() => setIcon({ kind: 'none' })}
                  >
                    Remove
                  </button>
                )}
                <input
                  ref={picker}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  hidden
                  tabIndex={-1}
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    void pick(file)
                  }}
                />
              </div>
            )}
          </div>
        </div>

        <label className="flex flex-col gap-2">
          <span className="text-[15px] leading-5 text-(--ts-text)">Name</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            maxLength={50}
            autoComplete="off"
            className={fieldClass}
          />
        </label>

        <div className="flex flex-col gap-2">
          {/* The tile above shows what the colour does: it lights the tile when there is no icon. */}
          <span className="text-[15px] leading-5 text-(--ts-text)" id={ids.color}>
            Colour
          </span>
          <div
            role="radiogroup"
            aria-labelledby={ids.color}
            className="-mx-1 flex h-10 items-center justify-between"
          >
            {CHANNEL_COLORS.map((option) => {
              const checked = option.value === color
              return (
                <label
                  key={option.value}
                  className="group grid size-10 cursor-pointer place-items-center rounded-full has-focus-visible:ring-2 has-focus-visible:ring-(--ts-accent)"
                >
                  <input
                    type="radio"
                    name="color"
                    className="sr-only"
                    checked={checked}
                    onChange={() => setColor(option.value)}
                    aria-label={option.name}
                  />
                  <span
                    className={`grid size-8 place-items-center rounded-full border transition-[border-color] duration-150 ${
                      checked ? 'border-(--ts-text)' : 'border-transparent group-hover:border-(--ts-line-lit)'
                    }`}
                  >
                    <img
                      src={portrait(channel.id, hueOf(option.value)).src}
                      alt=""
                      draggable={false}
                      className="size-6 rounded-full"
                    />
                  </span>
                </label>
              )
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2" data-channel-kind>
          <span className="flex flex-col">
            <span className="text-[15px] leading-5 text-(--ts-text)" id={ids.kind}>
              What it’s for
            </span>
            <span className="text-[13px] leading-5 text-pretty text-(--ts-text-2)">
              {owner
                ? kind === 'work'
                  ? 'A team, a company or a client project. Changing it keeps the settings below.'
                  : 'Friends, a gaming group or a club. Changing it keeps the settings below.'
                : `${kind === 'work' ? 'Work' : 'Friends'}. Only the owner changes it.`}
            </span>
          </span>
          {owner && <Choice options={KIND_CHOICES} value={kind} onChange={setKind} labelledBy={ids.kind} />}
        </div>

        <div className="flex flex-col gap-2">
          <span className="flex flex-col">
            <span className="text-[15px] leading-5 text-(--ts-text)" id={ids.invite}>
              Who can invite
            </span>
            <span className="text-[13px] leading-5 text-pretty text-(--ts-text-2)">
              {invitePolicy === 'admins'
                ? 'Only admins and the owner make invite links.'
                : 'Any member can make an invite link.'}
            </span>
          </span>
          <Choice
            options={INVITE_POLICIES}
            value={invitePolicy}
            onChange={setInvitePolicy}
            labelledBy={ids.invite}
          />
        </div>

        <div className="flex flex-col gap-2">
          <span className="flex flex-col">
            <span className="text-[15px] leading-5 text-(--ts-text)" id={ids.slow}>
              Slow mode
            </span>
            <span className="text-[13px] leading-5 text-pretty text-(--ts-text-2)">
              {slowMode ? 'Members wait between messages in a room.' : 'Members write as fast as they like.'}
            </span>
          </span>
          <Choice options={SLOW_MODES} value={slowMode} onChange={setSlowMode} labelledBy={ids.slow} />
        </div>

        <div className="flex flex-col gap-2">
          <ToolSwitch
            title="Calendar"
            body={
              calendarOn
                ? 'Members plan meetings, each with a room of its own.'
                : 'Turn on to plan meetings in this channel.'
            }
            checked={calendarOn}
            onChange={setCalendarOn}
          />
          <ToolSwitch
            title="Tasks"
            body={
              tasksOn
                ? 'Members track work in projects and sprints.'
                : 'Turn on to track work in this channel.'
            }
            checked={tasksOn}
            onChange={setTasksOn}
          />
          <ToolSwitch
            title="Themes and big emoji"
            body={
              funOn
                ? 'Special-day themes show here, and a message of only emoji is drawn large.'
                : 'This channel keeps everyone’s usual theme and draws emoji at text size.'
            }
            checked={funOn}
            onChange={setFunOn}
          />
        </div>

        <section aria-labelledby={ids.bans} className="flex flex-col gap-2">
          <span className="flex flex-col">
            <span className="text-[15px] leading-5 text-(--ts-text)" id={ids.bans}>
              Banned people
            </span>
            <span className="text-[13px] leading-5 text-pretty text-(--ts-text-2)">
              {bans.isPending
                ? 'Loading…'
                : bans.isError
                  ? 'Couldn’t load the list.'
                  : bans.data.length
                    ? 'They can’t join again, even with an invite.'
                    : 'Nobody is banned. Ban someone from their “…” in Members.'}
            </span>
          </span>
          {!!bans.data?.length && (
            <ul className="flex flex-col">
              {bans.data.map((ban) => (
                <BanRow
                  key={ban.user.id}
                  ban={ban}
                  lifting={unbans.has(ban.user.id)}
                  onToggle={() => toggleUnban(ban.user.id)}
                />
              ))}
            </ul>
          )}
        </section>
      </div>
      <DialogFooter>
        <DialogCancel>Cancel</DialogCancel>
        <DialogMain type="submit">Save</DialogMain>
      </DialogFooter>
    </form>
  )
}

/** A part of the channel turned on or off for everyone in it (Calendar, Tasks, themes). Saved with Save. */
function ToolSwitch({
  title,
  body,
  checked,
  onChange,
}: {
  title: string
  body: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  const { accent } = useTheme()
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the kit's Switch renders a button[role=switch] inside, which this label names.
    <label className="flex min-h-10 cursor-pointer items-center justify-between gap-4">
      <span className="flex flex-col">
        <span className="text-[15px] leading-5 text-(--ts-text)">{title}</span>
        <span className="text-[13px] leading-5 text-pretty text-(--ts-text-2)">{body}</span>
      </span>
      <Switch label="" checked={checked} onChange={onChange} color={accent} theme="dark" />
    </label>
  )
}

/** One banned person: who banned them and when, and Unban (lifted on Save; Undo until then). */
function BanRow({ ban, lifting, onToggle }: { ban: ChannelBan; lifting: boolean; onToggle: () => void }) {
  return (
    <li className="flex h-14 items-center gap-3">
      <Face
        userId={ban.user.id}
        name={ban.user.nickname}
        size={32}
        look={{ photo: ban.user.avatarUrl, seed: ban.user.avatarSeed }}
        className={`transition-opacity duration-150 ${lifting ? 'opacity-50' : ''}`}
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[15px] leading-5 text-(--ts-text)">{ban.user.nickname}</span>
        <span className="truncate text-[13px] leading-5 text-(--ts-text-3)" title={formatFull(ban.bannedAt)}>
          {lifting
            ? 'Unbanned when you save'
            : `Banned ${formatDate(ban.bannedAt)}${ban.bannedBy ? ` by ${ban.bannedBy.nickname}` : ''}`}
        </span>
      </span>
      <button
        type="button"
        aria-label={lifting ? `Keep ${ban.user.nickname} banned` : `Unban ${ban.user.nickname}`}
        aria-pressed={lifting}
        className="ts-row -mr-3 h-10 shrink-0 cursor-pointer rounded-full px-3 text-[13px] font-medium text-(--ts-text-2) outline-none hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset"
        onClick={onToggle}
      >
        {lifting ? 'Undo' : 'Unban'}
      </button>
    </li>
  )
}
