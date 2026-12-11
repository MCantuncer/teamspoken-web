import { PictureInPictureExitIcon, PictureInPictureOnIcon } from '@hugeicons/core-free-icons'
import { Icon } from '@/components/Icon'
import { canOpenChatWindow, closeChatWindow, openChatWindow, useChatWindow } from './chatWindow'

/** Whether this room's chat is in its own window now. */
export function useChatAway(roomId: string) {
  return useChatWindow()?.roomId === roomId
}

/**
 * In a chat's header, beside the members: moves the chat into a window of its own and brings it
 * back. Pressed while the chat is out, like the header's other controls. Not on a phone, where
 * there is no second window to open.
 */
export function ChatWindowToggle({ channelId, roomId }: { channelId: string; roomId: string }) {
  const away = useChatAway(roomId)
  if (!canOpenChatWindow()) return null
  const label = away ? 'Bring chat back' : 'Open chat in its own window'
  return (
    <button
      type="button"
      aria-pressed={away}
      aria-label={label}
      title={label}
      onClick={() => (away ? closeChatWindow() : void openChatWindow(channelId, roomId))}
      className={`ts-row grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg outline-none hover:bg-(--ts-raised) hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset ${
        away ? 'bg-(--ts-raised) text-(--ts-text)' : 'text-(--ts-text-2)'
      }`}
    >
      <Icon icon={away ? PictureInPictureExitIcon : PictureInPictureOnIcon} />
    </button>
  )
}

/**
 * Where the chat was, while it is in its own window: one calm line and the way back, on the open
 * panel with no box, as the app's other empty states are. Closing the window does the same.
 */
export function ChatAway() {
  return (
    <div data-chat-away className="grid min-h-0 flex-1 place-items-center">
      <div className="flex flex-col items-center text-center">
        <p className="text-[15px] leading-5 font-medium">Chat is in its own window</p>
        <button
          type="button"
          onClick={closeChatWindow}
          className="ts-row mt-6 inline-flex h-10 cursor-pointer items-center rounded-full border border-(--ts-line-lit) px-4 text-[13px] font-medium text-(--ts-text) outline-none hover:bg-(--ts-raised) focus-visible:ring-2 focus-visible:ring-(--ts-accent)"
        >
          Bring it back
        </button>
      </div>
    </div>
  )
}
