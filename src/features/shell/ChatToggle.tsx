import { SidebarRightIcon } from '@hugeicons/core-free-icons'
import { Icon } from '@/components/Icon'
import { useUnreadRooms } from '@/realtime/unread'
import { setChatColumn } from './chatColumn'

const button =
  'ts-row grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg text-(--ts-text-2) outline-none hover:bg-(--ts-raised) hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset'

/** In the chat's header beside a stage: folds the chat away so the stage has the width. */
export function HideChat() {
  return (
    <button
      type="button"
      aria-label="Hide chat"
      title="Hide chat"
      onClick={() => setChatColumn({ hidden: true })}
      className={button}
    >
      <Icon icon={SidebarRightIcon} />
    </button>
  )
}

/**
 * Top right of a stage whose chat is hidden: brings it back. Its dot says the room has messages
 * that came while the chat was away.
 */
export function ShowChat({ roomId }: { roomId: string }) {
  const unread = useUnreadRooms().has(roomId)
  const label = unread ? 'Show chat, new messages' : 'Show chat'
  return (
    <button
      type="button"
      aria-label={label}
      title="Show chat"
      onClick={() => setChatColumn({ hidden: false })}
      className={`${button} absolute top-[17px] right-0 z-10`}
    >
      <Icon icon={SidebarRightIcon} />
      {unread && (
        <span aria-hidden className="absolute top-2 right-2 size-1.5 rounded-full bg-(--ts-accent)" />
      )}
    </button>
  )
}
