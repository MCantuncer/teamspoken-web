import { useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useEffect, useId, useRef, useState } from 'react'
import { api } from '@/api/endpoints'
import { upsertChannel, useFeatures } from '@/api/queries'
import type { InvitePolicy, MyChannel } from '@/api/types'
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
import { GlassDialog } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import { isThemeId, THEME_IDS, THEMES, type ThemeId } from '@/features/theme/themes'
import type { DialogController } from '@/lib/dialog'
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

const INVITE_POLICIES = [
  { value: 'admins', label: 'Admins' },
  { value: 'everyone', label: 'Everyone' },
] as const

/** The icon as it stands in the form: the saved one, a picked one, or none (the colour tile). */
type IconDraft = { kind: 'saved' } | { kind: 'picked'; blob: Blob; url: string } | { kind: 'none' }

type Props = { controller: DialogController; channel: MyChannel }

/**
 * Channel settings, for admins and the owner: the channel's icon, name, colour and theme, who may
 * invite, and slow mode for its chat. Nothing is saved until Save; then each change goes in turn.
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
  const [theme, setTheme] = useState<ThemeId | null>(isThemeId(channel.theme) ? channel.theme : null)
  const picker = useRef<HTMLInputElement>(null)
  const ids = { color: useId(), invite: useId(), slow: useId(), icon: useId(), theme: useId() }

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
      ...(theme !== (isThemeId(channel.theme) ? channel.theme : null) ? { theme } : {}),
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
      <div className="-mx-3 flex min-h-0 flex-col gap-6 overflow-x-hidden overflow-y-auto px-3 pb-1">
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

        <div className="flex flex-col gap-2">
          <span className="flex flex-col">
            <span className="text-[15px] leading-5 text-(--ts-text)" id={ids.theme}>
              Theme
            </span>
            <span className="text-[13px] leading-5 text-pretty text-(--ts-text-2)">
              {theme
                ? `Everyone sees ${THEMES[theme].name} while they are in this channel.`
                : 'Everyone keeps the theme they picked.'}
            </span>
          </span>
          {/* One row, like the colours above it: the card stays short enough for a small window. */}
          <div
            role="radiogroup"
            aria-labelledby={ids.theme}
            className="-mx-1 flex h-10 items-center justify-between"
          >
            {[null, ...THEME_IDS].map((id) => {
              const option = id ? THEMES[id] : null
              const checked = id === theme
              return (
                <label
                  key={id ?? 'none'}
                  className="group grid size-10 cursor-pointer place-items-center rounded-full has-focus-visible:ring-2 has-focus-visible:ring-(--ts-accent)"
                >
                  <input
                    type="radio"
                    name={ids.theme}
                    className="sr-only"
                    checked={checked}
                    onChange={() => setTheme(id)}
                    aria-label={option ? option.name : 'No theme'}
                  />
                  <span
                    className={`grid size-8 place-items-center rounded-full border transition-[border-color] duration-150 ${
                      checked ? 'border-(--ts-text)' : 'border-transparent group-hover:border-(--ts-line-lit)'
                    }`}
                  >
                    <span
                      className={`size-6 rounded-full ${option ? '' : 'ts-no-theme border border-(--ts-text-3)'}`}
                      style={
                        option
                          ? {
                              background: `radial-gradient(circle at 32% 26%, ${option.ring[3]} 0%, ${option.accent} 38%, ${option.ring[1]} 100%)`,
                            }
                          : undefined
                      }
                    />
                  </span>
                </label>
              )
            })}
          </div>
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
      </div>
      <DialogFooter>
        <DialogCancel>Cancel</DialogCancel>
        <DialogMain type="submit">Save</DialogMain>
      </DialogFooter>
    </form>
  )
}
