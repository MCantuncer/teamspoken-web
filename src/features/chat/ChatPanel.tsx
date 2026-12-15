import { HashtagIcon } from '@hugeicons/core-free-icons'
import { useQueryClient } from '@tanstack/react-query'
import { type DragEvent, useState } from 'react'
import { hasVoice, keys, type MessagePages, useFeatures, useMe, useMemberMap } from '@/api/queries'
import type { MyChannel, Room } from '@/api/types'
import { Icon } from '@/components/Icon'
import { Panel } from '@/components/Panel'
import { MembersToggle } from '@/features/members/MemberList'
import { canModerate } from '@/features/members/roles'
import { HideChat } from '@/features/shell/ChatToggle'
import { ChatAway, ChatWindowToggle, useChatAway } from './ChatWindowToggle'
import { Composer, type Draft, firstImage, LockedNotice } from './Composer'
import { attachImage } from './files/pending'
import { MessageList } from './MessageList'
import { RoomMenu } from './RoomMenu'
import { TypingLine } from './TypingLine'

/** A chat-only room's mark, before its name: Discord's #, quiet, the size of the text. */
export function RoomHash({ size = 16 }: { size?: number }) {
  return (
    <span aria-hidden className="flex shrink-0 text-(--ts-text-3)">
      <Icon icon={HashtagIcon} size={size} />
    </span>
  )
}

/**
 * The right column: the room's name, its history and the composer. Always open. A chat-only
 * room's chat is the whole room, so it also takes the stage's column (`className`).
 */
export function ChatPanel({
  channel,
  room,
  className,
}: {
  channel: MyChannel
  room: Room
  className?: string
}) {
  return (
    <Panel label={`Chat in ${room.name}`} name="chat" className={className}>
      <header className="flex h-10 shrink-0 items-center justify-between gap-2">
        <h2 className="flex min-w-0 items-center gap-1 text-[15px] font-medium">
          {!hasVoice(room) && <RoomHash />}
          <span className="truncate">{room.name}</span>
        </h2>
        <span className="-mr-3 flex shrink-0 items-center">
          <MembersToggle />
          <ChatWindowToggle channelId={channel.id} roomId={room.id} />
          {hasVoice(room) && <HideChat />}
          <RoomMenu channel={channel} room={room} className="" />
        </span>
      </header>
      <ChatBody channel={channel} room={room} />
    </Panel>
  )
}

/**
 * History and composer, shared with the phone layout. While the room's chat is in its own
 * window, a line that says so takes their place.
 */
export function ChatBody({ channel, room }: { channel: MyChannel; room: Room }) {
  return useChatAway(room.id) ? <ChatAway /> : <ChatContents channel={channel} room={room} />
}

/** The chat itself: here, or in its own window. */
export function ChatContents({
  channel,
  room,
  closed = false,
}: {
  channel: MyChannel
  room: Room
  /** A meeting that has ended: its chat is kept to read, not to add to. */
  closed?: boolean
}) {
  const members = useMemberMap(channel.id)
  const me = useMe().data
  const meId = me?.id
  const onHold = me?.account?.onHold === true
  const timedOutUntil = (meId && members.get(meId)?.timedOutUntil) || null
  const canWrite = !closed && !onHold && !timedOutUntil && (room.chatEnabled || canModerate(channel.role))
  const features = useFeatures().data
  const [dropping, setDropping] = useState(false)
  /** The message being answered or edited, for the room it is in: another room starts clean. */
  const [held, setDraft] = useState<{ roomId: string; draft: Draft }>({ roomId: room.id, draft: {} })
  const draft = held.roomId === room.id ? held.draft : {}
  const client = useQueryClient()
  /** The up arrow in an empty field: my newest message with words, among those loaded. */
  const editLast = () => {
    const newest = client.getQueryData<MessagePages>(keys.messages(room.id))?.pages[0]?.messages ?? []
    const mine = newest.find((message) => message.authorId === meId && message.body)
    if (mine) setDraft({ roomId: room.id, draft: { edit: mine } })
  }
  /** Files dragged anywhere over the chat can be dropped into it, when images are on. */
  const takesFiles = (event: DragEvent) =>
    canWrite && features?.files === true && event.dataTransfer.types.includes('Files')
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a drop target; the field's image button does the same by keyboard.
    <div
      className="contents"
      onDragOver={(event) => {
        if (!takesFiles(event)) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'copy'
        setDropping(true)
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropping(false)
      }}
      onDrop={(event) => {
        setDropping(false)
        if (!takesFiles(event) || !features) return
        event.preventDefault()
        const image = firstImage(event.dataTransfer.files)
        if (image) void attachImage(room.id, image, features.maxBytes.image)
      }}
    >
      <MessageList
        room={room}
        members={members}
        myRole={channel.role}
        meId={meId}
        canWrite={canWrite}
        marked={draft.edit?.id ?? draft.reply?.id}
        onReply={(message) => setDraft({ roomId: room.id, draft: { reply: message } })}
        onEdit={(message) => setDraft({ roomId: room.id, draft: { edit: message } })}
      />
      <TypingLine roomId={room.id} members={members} />
      {closed ? (
        <p className="shrink-0 pt-3 text-center text-[13px] leading-5 text-(--ts-text-3)">
          The meeting has ended. Its chat is kept here.
        </p>
      ) : onHold ? (
        <LockedNotice onHold />
      ) : timedOutUntil ? (
        <LockedNotice until={timedOutUntil} />
      ) : canWrite ? (
        <Composer
          roomId={room.id}
          roomName={room.name}
          adminOnly={!room.chatEnabled}
          slowMode={canModerate(channel.role) ? 0 : channel.slowModeSeconds}
          dropping={dropping}
          members={members}
          meId={meId}
          draft={draft}
          onDraftDone={() => setDraft({ roomId: room.id, draft: {} })}
          onEditLast={editLast}
        />
      ) : (
        <LockedNotice />
      )}
    </div>
  )
}
