import { Calendar03Icon, CheckListIcon, Moon02Icon } from '@hugeicons/core-free-icons'
import { useState } from 'react'
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogMain,
  DialogTitle,
  fieldClass,
} from '@/components/Dialog'
import { Icon } from '@/components/Icon'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import { GlassDialog } from '@/components/liquid-glass/glass-dialog'
import { notificationState } from '@/features/alerts/alerts'
import { getSettings, updateSettings, useSettings } from '@/features/settings/settingsStore'
import { useTheme } from '@/features/theme/useTheme'
import type { DialogController } from '@/lib/dialog'
import { useReach } from './api'
import type { InboxKind, Reach } from './kinds'

type Row = { kind: InboxKind; name: string; hint?: string }

const GROUPS: { name: string; icon: typeof Calendar03Icon; rows: Row[] }[] = [
  {
    name: 'Calendar',
    icon: Calendar03Icon,
    rows: [
      { kind: 'meeting.soon', name: 'Meeting starts in 5 minutes' },
      { kind: 'meeting.invited', name: 'Invited to a meeting' },
      { kind: 'meeting.moved', name: 'Meeting moved', hint: 'meetings I’m in' },
      { kind: 'meeting.cancelled', name: 'Meeting cancelled', hint: 'meetings I’m in' },
      { kind: 'meeting.declined', name: 'Someone declined', hint: 'my meetings' },
    ],
  },
  {
    name: 'Tasks',
    icon: CheckListIcon,
    rows: [
      { kind: 'task.assigned', name: 'Given an item' },
      { kind: 'task.asked', name: 'Asked for input' },
      { kind: 'task.mentioned', name: 'Mentioned in a comment' },
      { kind: 'task.answered', name: 'Input answered', hint: 'what I asked' },
      { kind: 'task.commented', name: 'New comment', hint: 'items I follow' },
      { kind: 'task.moved', name: 'Item moved', hint: 'items I follow' },
      { kind: 'task.ready', name: 'Ready to start', hint: 'nothing blocks my item' },
    ],
  },
]

function setReach(kind: InboxKind, reach: Reach) {
  updateSettings({ inboxReach: { ...getSettings().inboxReach, [kind]: reach } })
}

/** Asks the browser for leave once; Inbox alerts need it, mentions keep their own switch in Settings. */
async function allowBrowser() {
  if (typeof Notification === 'undefined') return false
  if (Notification.permission === 'default') await Notification.requestPermission()
  return Notification.permission === 'granted'
}

const columns = 'grid grid-cols-[minmax(0,1fr)_72px_72px] items-center'

/**
 * Notifications: per kind, whether it shows in Speik (the Inbox and the dock's count) and as a
 * browser alert while Speik is in the background; and quiet hours with no browser alerts. On this
 * device, for every channel.
 */
export function NotificationsDialog({ controller }: { controller: DialogController }) {
  const { accent } = useTheme()
  const reach = useReach()
  const { quietHours } = useSettings()
  const [state, setState] = useState(notificationState)
  const blocked = state === 'denied' || state === 'unsupported'

  const toggle = (kind: InboxKind, side: keyof Reach, on: boolean) => {
    setReach(kind, { ...reach[kind], [side]: on })
    if (side === 'browser' && on && state !== 'granted')
      void allowBrowser().then(() => setState(notificationState()))
  }

  return (
    <GlassDialog controller={controller}>
      <DialogContent className="w-[min(34rem,calc(100%-2rem))] text-[13px]">
        <DialogTitle>Notifications</DialogTitle>
        <DialogDescription>
          Pick what reaches you, in Speik and as a browser alert. Saved on this device, for every channel.
        </DialogDescription>
        <div className="-mx-3 flex min-h-0 flex-col overflow-x-hidden overflow-y-auto px-3 pb-1">
          {GROUPS.map((group, index) => (
            <section key={group.name} aria-label={group.name} className="flex flex-col">
              <div className={`${columns} h-8 text-[13px] text-(--ts-text-3) ${index ? 'mt-4' : ''}`}>
                <span className="flex items-center gap-2 text-(--ts-text-2)">
                  <Icon icon={group.icon} size={16} />
                  {group.name}
                </span>
                <span className="text-center">In Speik</span>
                <span className="text-center">Browser</span>
              </div>
              <ul className="flex flex-col">
                {group.rows.map(({ kind, name, hint }) => (
                  <li
                    key={kind}
                    data-reach={kind}
                    className={`${columns} min-h-12 border-t border-(--ts-line)`}
                  >
                    <span className="flex min-w-0 flex-col py-2">
                      <span className="text-[15px] leading-5 text-(--ts-text)">{name}</span>
                      {hint && <span className="text-[13px] leading-5 text-(--ts-text-3)">{hint}</span>}
                    </span>
                    {(['speik', 'browser'] as const).map((side) => (
                      // biome-ignore lint/a11y/noLabelWithoutControl: the kit's Switch renders a button[role=switch] inside, which this label names.
                      <label key={side} className="flex h-12 cursor-pointer items-center justify-center">
                        <span className="sr-only">
                          {name}, {side === 'speik' ? 'in Speik' : 'browser alert'}
                        </span>
                        <Switch
                          label=""
                          checked={side === 'browser' && blocked ? false : reach[kind][side]}
                          disabled={side === 'browser' && blocked}
                          onChange={(on) => toggle(kind, side, on)}
                          color={accent}
                          theme="dark"
                        />
                      </label>
                    ))}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {blocked && (
            <p className="pt-2 text-[13px] leading-5 text-pretty text-(--ts-text-2)">
              {state === 'denied'
                ? 'Browser alerts are blocked for this site. Allow notifications in your browser’s site settings first.'
                : 'This browser does not show alerts from websites.'}
            </p>
          )}
          <div className="mt-4 flex flex-col gap-2 rounded-[14px] border border-(--ts-line) bg-white/[0.02] py-2 pr-3 pl-4">
            {/* biome-ignore lint/a11y/noLabelWithoutControl: as above. */}
            <label className="flex h-10 cursor-pointer items-center gap-3">
              <span className="grid text-(--ts-text-2)">
                <Icon icon={Moon02Icon} size={18} />
              </span>
              <span className="mr-auto text-[15px] leading-5 text-(--ts-text)">Quiet hours</span>
              <span className="sr-only">, no browser alerts</span>
              <Switch
                label=""
                checked={quietHours.on}
                onChange={(on) => updateSettings({ quietHours: { ...quietHours, on } })}
                color={accent}
                theme="dark"
              />
            </label>
            <span className="flex items-center gap-2 pb-1">
              <input
                type="time"
                aria-label="Quiet from"
                value={quietHours.from}
                onChange={(event) =>
                  event.target.value &&
                  updateSettings({ quietHours: { ...quietHours, from: event.target.value } })
                }
                className={`${fieldClass} ts-nums min-w-0 flex-1 [color-scheme:dark]`}
              />
              <span aria-hidden className="shrink-0 text-[13px] text-(--ts-text-3)">
                to
              </span>
              <input
                type="time"
                aria-label="Quiet until"
                value={quietHours.to}
                onChange={(event) =>
                  event.target.value &&
                  updateSettings({ quietHours: { ...quietHours, to: event.target.value } })
                }
                className={`${fieldClass} ts-nums min-w-0 flex-1 [color-scheme:dark]`}
              />
            </span>
          </div>
          <p className="pt-2 text-[13px] leading-5 text-pretty text-(--ts-text-3)">
            In quiet hours the Inbox still fills; only browser alerts wait.
          </p>
        </div>
        <DialogFooter>
          <DialogMain>Done</DialogMain>
        </DialogFooter>
      </DialogContent>
    </GlassDialog>
  )
}
