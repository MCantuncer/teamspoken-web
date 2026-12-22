/** What can land in the Inbox. */
export const INBOX_KINDS = [
  'meeting.soon',
  'meeting.invited',
  'meeting.moved',
  'meeting.cancelled',
  'meeting.declined',
  'task.assigned',
  'task.asked',
  'task.mentioned',
  'task.answered',
  'task.commented',
  'task.moved',
  'task.ready',
] as const

/** The Following tab: news about items I follow. Everything else is for me ("For you"). */
export const FOLLOWING_KINDS: readonly InboxKind[] = ['task.commented', 'task.moved']
export type InboxKind = (typeof INBOX_KINDS)[number]

export const isInboxKind = (value: unknown): value is InboxKind =>
  typeof value === 'string' && (INBOX_KINDS as readonly string[]).includes(value)

/** Where one kind reaches me: in Speik's Inbox (and its count), and as a browser alert. */
export type Reach = { speik: boolean; browser: boolean }

/** The defaults: everything in Speik; as a browser alert, only what needs me now. */
export const DEFAULT_REACH: Record<InboxKind, Reach> = {
  'meeting.soon': { speik: true, browser: true },
  'meeting.invited': { speik: true, browser: false },
  'meeting.moved': { speik: true, browser: true },
  'meeting.cancelled': { speik: true, browser: true },
  'meeting.declined': { speik: true, browser: false },
  'task.assigned': { speik: true, browser: true },
  'task.asked': { speik: true, browser: true },
  'task.mentioned': { speik: true, browser: true },
  'task.answered': { speik: true, browser: false },
  'task.commented': { speik: true, browser: false },
  'task.moved': { speik: true, browser: false },
  'task.ready': { speik: true, browser: false },
}

/** Quiet hours: no browser alerts between `from` and `to` ("HH:MM", may cross midnight). */
export type QuietHours = { on: boolean; from: string; to: string }
export const DEFAULT_QUIET: QuietHours = { on: false, from: '22:00', to: '08:00' }

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/
const minutesOf = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3))

export function readReach(value: unknown): Partial<Record<InboxKind, Reach>> {
  const reach: Partial<Record<InboxKind, Reach>> = {}
  if (!value || typeof value !== 'object') return reach
  for (const [kind, stored] of Object.entries(value)) {
    const each = stored as Partial<Reach> | null
    if (isInboxKind(kind) && typeof each?.speik === 'boolean' && typeof each.browser === 'boolean')
      reach[kind] = { speik: each.speik, browser: each.browser }
  }
  return reach
}

export function readQuiet(value: unknown): QuietHours {
  const quiet = value as Partial<QuietHours> | null
  if (
    !quiet ||
    typeof quiet.on !== 'boolean' ||
    typeof quiet.from !== 'string' ||
    typeof quiet.to !== 'string' ||
    !HHMM.test(quiet.from) ||
    !HHMM.test(quiet.to)
  )
    return DEFAULT_QUIET
  return { on: quiet.on, from: quiet.from, to: quiet.to }
}

/** Whether `at` falls in the quiet hours. A window that ends where it starts is empty. */
export function isQuiet(quiet: QuietHours, at: Date): boolean {
  if (!quiet.on) return false
  const now = at.getHours() * 60 + at.getMinutes()
  const from = minutesOf(quiet.from)
  const to = minutesOf(quiet.to)
  if (from === to) return false
  return from < to ? now >= from && now < to : now >= from || now < to
}
