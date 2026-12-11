import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { hasVoice, useChannel, useRooms } from '@/api/queries'
import { ChatContents, RoomHash } from './ChatPanel'
import { type ChatWindow, closeChatWindow, useChatWindow } from './chatWindow'

/**
 * Draws the chat into its own window while one is open. It lives in the shell, not in the room,
 * so the window keeps its room when the app moves to another one. Signing out closes it.
 */
export function ChatWindowHost() {
  const open = useChatWindow()
  useEffect(() => closeChatWindow, [])
  if (!open) return null
  return createPortal(<ChatWindowRoom key={open.roomId} {...open} />, open.view.document.body)
}

/** The window's page: where it is, then the room's history and composer, edge to edge. */
function ChatWindowRoom({ view, channelId, roomId }: ChatWindow) {
  const channel = useChannel(channelId)
  const { data: rooms, isPending } = useRooms(channelId)
  const room = rooms?.find((r) => r.id === roomId)
  // The room was deleted, or I am no longer in its channel: there is nothing left to show.
  const ready = !!(channel && room)
  const gone = !isPending && !ready
  const name = room?.name

  useEffect(() => {
    if (gone) closeChatWindow()
  }, [gone])

  useEffect(() => {
    if (name) view.document.title = `${name} · Speik`
  }, [view, name])

  // Opened to be written in: the keyboard goes to the composer, once, as the room appears.
  useEffect(() => {
    if (!ready) return
    view.focus()
    view.document.querySelector('textarea')?.focus()
  }, [view, ready])

  if (!channel || !room) return null
  return (
    <main className="ts flex flex-col p-4" data-chat-window>
      <header className="flex h-10 shrink-0 items-center justify-between gap-3">
        <h1 className="flex min-w-0 items-center gap-1 text-[15px] font-medium">
          {!hasVoice(room) && <RoomHash />}
          <span className="truncate">{room.name}</span>
        </h1>
        <span className="max-w-[45%] shrink-0 truncate text-[13px] text-(--ts-text-3)">{channel.name}</span>
      </header>
      <ChatContents channel={channel} room={room} />
    </main>
  )
}
