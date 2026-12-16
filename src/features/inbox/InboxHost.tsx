import { Notification01Icon } from '@hugeicons/core-free-icons'
import { useState, useSyncExternalStore } from 'react'
import { useMe } from '@/api/queries'
import { Icon } from '@/components/Icon'
import { createDialogController } from '@/components/liquid-glass/glass-dialog'
import { markFocus } from '@/features/dock/ChannelMark'
import { useShownInbox } from './api'
import { InboxPanel } from './InboxPanel'
import { NotificationsDialog } from './NotificationsDialog'

/** Whether the Inbox is open: one for the app, opened by the bell in the dock. */
let open = false
const listeners = new Set<() => void>()
export function setInboxOpen(next: boolean) {
  if (open === next) return
  open = next
  for (const listener of listeners) listener()
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export const useInboxOpen = () => useSyncExternalStore(subscribe, () => open)

/**
 * The bell in the dock: opens and closes the Inbox. Its count is the unread items I keep in Speik.
 * `onOpen` runs first (the phone's sheet closes, the Inbox takes the screen).
 */
export function InboxBell({ onOpen }: { onOpen?: () => void }) {
  const isOpen = useInboxOpen()
  const { unread } = useShownInbox(!!useMe().data)
  const count = unread > 9 ? '9+' : String(unread)
  return (
    <button
      type="button"
      data-inbox-bell
      aria-label={unread ? `Inbox, ${unread} unread` : 'Inbox'}
      aria-expanded={isOpen}
      title="Inbox"
      onClick={() => {
        if (!isOpen) onOpen?.()
        setInboxOpen(!isOpen)
      }}
      className={`relative mt-3 grid size-10 place-items-center rounded-[8.8px] border transition-colors duration-150 ${markFocus} ${
        isOpen
          ? 'border-white/[0.14] bg-[#232327] text-(--ts-text)'
          : 'border-white/[0.07] text-(--ts-text-3) hover:bg-[#1C1C1F] hover:text-(--ts-text)'
      }`}
    >
      <Icon icon={Notification01Icon} />
      {unread > 0 && (
        <span
          aria-hidden
          data-inbox-count
          className="absolute -top-1.5 -right-2.5 grid h-[18px] place-items-center rounded-full border-2 border-(--ts-bg) bg-(--ts-accent) px-[6px] font-mono text-[10px] leading-none font-semibold text-(--ts-bg) tabular-nums"
        >
          {count}
        </span>
      )}
    </button>
  )
}

/** The Inbox panel when open, and its Notifications card. */
export function InboxHost() {
  const isOpen = useInboxOpen()
  const [settings] = useState(() => createDialogController())
  return (
    <>
      {isOpen && <InboxPanel onClose={() => setInboxOpen(false)} onSettings={() => void settings.open()} />}
      <NotificationsDialog controller={settings} />
    </>
  )
}
