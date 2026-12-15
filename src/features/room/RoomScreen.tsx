import { ArrowDown01Icon } from '@hugeicons/core-free-icons'
import { type ReactNode, useEffect } from 'react'
import { hasVoice } from '@/api/queries'
import type { MyChannel, Room } from '@/api/types'
import { Icon } from '@/components/Icon'
import { MeetingGateWords, useMeetingGate } from '@/features/calendar/meetingRoom'
import { ChatBody, ChatPanel, RoomHash } from '@/features/chat/ChatPanel'
import { RoomMenu } from '@/features/chat/RoomMenu'
import { ChannelMark } from '@/features/dock/ChannelMark'
import { useUnreadChannels } from '@/features/dock/useChannelStatus'
import { MemberList, MembersPanel, MembersToggle } from '@/features/members/MemberList'
import { useMembersOpen } from '@/features/members/membersOpen'
import { ChatResizer } from '@/features/shell/ChatResizer'
import { useChatColumn } from '@/features/shell/chatColumn'
import { useShell } from '@/features/shell/shellContext'
import { CallControls, JoinVoice } from '@/features/stage/CallControls'
import { PeopleStrip } from '@/features/stage/PeopleStrip'
import {
  RoomStage,
  Stage,
  StageNotices,
  StageScreen,
  StreamBar,
  useStageShortcuts,
} from '@/features/stage/Stage'
import { StreamTools } from '@/features/stage/StreamTools'
import { useFullscreen, useStreamBar } from '@/features/stage/useFullscreen'
import { useJoinOnArrival } from '@/features/stage/useJoinOnArrival'
import { useStage } from '@/features/stage/useStage'
import { useTurn } from '@/features/stage/useTurn'
import { useIsPhone } from '@/lib/media'
import { setChatVisible } from '@/realtime/unread'

/**
 * An open room: its stage and its chat (desktop), or the phone's single column. A chat-only room
 * has no stage: its chat takes the stage's place as well as its own. The member list, when it is
 * shown, takes the chat's column beside a stage, and has a column of its own beside a chat-only
 * room's wide chat.
 */
export function RoomScreen({ channel, room }: { channel: MyChannel; room: Room }) {
  const isPhone = useIsPhone()
  const [membersOpen] = useMembersOpen()
  if (!hasVoice(room)) {
    if (isPhone) return <PhoneChatRoom channel={channel} room={room} />
    if (!membersOpen) return <ChatPanel channel={channel} room={room} className="col-span-2" />
    return (
      <div className="col-span-2 grid min-h-0 grid-cols-[minmax(0,1fr)_240px] gap-3">
        <ChatPanel channel={channel} room={room} />
        <MembersPanel channelId={channel.id} closable={false} />
      </div>
    )
  }
  if (isPhone) return <PhoneRoom channel={channel} room={room} />
  return <VoiceRoom channel={channel} room={room} />
}

/**
 * Desktop, a room with a call: a meeting's room keeps out whoever was not invited, who gets its
 * stage alone (who is in it, and why they cannot join), across the chat's column too.
 */
function VoiceRoom({ channel, room }: { channel: MyChannel; room: Room }) {
  const gate = useMeetingGate(room)
  if (gate.kind === 'locked') return <Stage channel={channel} room={room} wide />
  return <OpenVoiceRoom channel={channel} room={room} />
}

/**
 * Desktop, a room with a call: the stage, and beside it the chat (or the member list in its
 * place) in a column that can be resized from its left edge or hidden.
 */
function OpenVoiceRoom({ channel, room }: { channel: MyChannel; room: Room }) {
  const [membersOpen] = useMembersOpen()
  const { hidden } = useChatColumn()
  useChatInSight(!hidden && !membersOpen)
  if (hidden) return <Stage channel={channel} room={room} wide />
  return (
    <>
      <Stage channel={channel} room={room} />
      <div className="relative flex min-h-0 flex-col">
        <ChatResizer />
        {membersOpen ? (
          <MembersPanel channelId={channel.id} className="flex-1" />
        ) : (
          <ChatPanel channel={channel} room={room} className="flex-1" />
        )}
      </div>
    </>
  )
}

/** Messages that arrive while the chat is out of sight leave the room unread. */
function useChatInSight(visible: boolean) {
  useEffect(() => {
    setChatVisible(visible)
    return () => setChatVisible(true)
  }, [visible])
}

/** The phone's panel under the room: its chat, or the member list while that is shown. */
function PhoneChat({ channel, room, className }: { channel: MyChannel; room: Room; className: string }) {
  const [membersOpen] = useMembersOpen()
  useChatInSight(!membersOpen)
  return (
    <section
      aria-label={membersOpen ? 'Members' : `Chat in ${room.name}`}
      data-panel={membersOpen ? 'members' : 'chat'}
      className={`ts-panel mx-4 flex min-h-0 flex-1 flex-col rounded-[14px] p-4 ${className}`}
    >
      {membersOpen ? <MemberList channelId={channel.id} /> : <ChatBody channel={channel} room={room} />}
    </section>
  )
}

/** The phone's header: the channel's mark (it opens the channels and rooms), then where you are. */
function PhoneHeader({ channel, room, children }: { channel: MyChannel; room: Room; children: ReactNode }) {
  const shell = useShell()
  const { unreadChannels } = useUnreadChannels()
  const otherUnread = [...unreadChannels].some((id) => id !== channel.id)
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 px-4">
      <ChannelMark
        channel={channel}
        current
        unread={otherUnread}
        label={`Channels and rooms${otherUnread ? ', another channel has unread messages' : ''}`}
        onClick={shell.openNavigation}
      />
      {/* Where you are opens the channels and rooms too: the mark alone was hard to find. */}
      <h1 className="min-w-0 flex-1">
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={shell.openNavigation}
          className="-mx-2 inline-flex max-w-[calc(100%+16px)] min-w-0 flex-col items-start rounded-lg px-2 py-1 text-left outline-none transition-[background-color,scale] duration-150 hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:scale-[0.98] motion-reduce:active:scale-100"
        >
          <span className="max-w-full truncate text-[13px] leading-4 text-(--ts-text-3)">{channel.name}</span>
          <span className="flex max-w-full min-w-0 items-center gap-1 text-[15px] leading-5 font-medium">
            {!hasVoice(room) && <RoomHash />}
            <span className="truncate">{room.name}</span>
            <span className="grid shrink-0 text-(--ts-text-3)">
              <Icon icon={ArrowDown01Icon} size={14} />
            </span>
          </span>
        </button>
      </h1>
      <span className="ml-auto flex shrink-0 items-center gap-1">{children}</span>
    </header>
  )
}

/** Phone, chat-only room: the header, then the chat down to the bottom. */
function PhoneChatRoom({ channel, room }: { channel: MyChannel; room: Room }) {
  return (
    <>
      <PhoneHeader channel={channel} room={room}>
        <MembersToggle />
        <RoomMenu channel={channel} room={room} />
      </PhoneHeader>
      <PhoneChat channel={channel} room={room} className="mb-4" />
    </>
  )
}

/**
 * Phone: the dock folds into the channel's own mark, top left; tapping it opens the channels and
 * rooms. Its dot says another channel has unread messages. The room runs across the top (the
 * stream 16:9 with the people under it, or the people's portraits alone), then chat; the controls
 * are pinned to the bottom, in thumb reach. While the keyboard is up the chat takes all of it but
 * the header (`data-phone-band`, see visibleViewport.ts).
 */
function PhoneRoom({ channel, room }: { channel: MyChannel; room: Room }) {
  // Joining turns the stage behind the button's ring: until it has, the stage stays as it was.
  const turn = useTurn()
  const stage = useStage(channel, room, turn.turning)
  const fullscreen = useFullscreen<HTMLDivElement>()
  const bar = useStreamBar(fullscreen.element, fullscreen.active)
  const live = stage.mode === 'live' && !turn.turning
  const joinId = useJoinOnArrival(room.id)
  const gate = useMeetingGate(room)
  const locked = gate.kind === 'locked'
  useStageShortcuts(stage, fullscreen.supported && live ? fullscreen.toggle : undefined, true)
  return (
    <>
      {/* A phone's header has room for the room's name or for the stream's numbers, not both:
          the tools take the place of the `1080p60` label a wide screen shows. */}
      <PhoneHeader channel={channel} room={room}>
        {live && (
          <StreamTools
            stage={stage}
            compact
            onFullscreen={fullscreen.supported ? fullscreen.toggle : undefined}
          />
        )}
        {!locked && <MembersToggle />}
        <RoomMenu channel={channel} room={room} />
      </PhoneHeader>
      {live && stage.hero ? (
        <div data-phone-band className="contents">
          {/* biome-ignore lint/a11y/noStaticElementInteractions: a pointer shortcut; the button in the header does the same. */}
          <div
            ref={fullscreen.ref}
            onDoubleClick={fullscreen.supported ? fullscreen.toggle : undefined}
            className="ts-screen ts-screen-in relative w-full shrink-0 bg-black"
            style={{ aspectRatio: stage.aspect }}
          >
            <StageScreen stage={stage} />
            {fullscreen.active && (
              <StreamBar
                stage={stage}
                shown={bar}
                within={fullscreen.element}
                onFullscreen={fullscreen.toggle}
                compact
              />
            )}
          </div>
          <PeopleStrip people={stage.people} adjustable={stage.here} compact />
        </div>
      ) : (
        <div data-phone-band className="shrink-0 pt-2 pb-4">
          <RoomStage
            stage={stage}
            compact
            quiet={!stage.here && (gate.kind === 'locked' || gate.kind === 'soon')}
          />
        </div>
      )}
      {/* Someone not invited to a meeting gets no chat: the space stays empty. */}
      {locked ? <div className="flex-1" /> : <PhoneChat channel={channel} room={room} className="" />}
      <div
        data-phone-band
        className="flex min-h-[72px] shrink-0 flex-col items-center justify-center px-4 pt-2"
      >
        <StageNotices stage={stage} />
        {stage.here && stage.mode !== 'connecting' && !turn.turning ? (
          <CallControls compact arrival={stage.arrival} />
        ) : gate.kind === 'locked' || gate.kind === 'soon' ? (
          <MeetingGateWords gate={gate} channelId={channel.id} />
        ) : (
          <JoinVoice id={joinId} channelId={channel.id} roomId={room.id} roomName={room.name} turn={turn} />
        )}
      </div>
    </>
  )
}
