import type { MyChannel, Room } from '@/api/types'
import { ChatBody, ChatPanel } from '@/features/chat/ChatPanel'
import { RoomMenu } from '@/features/chat/RoomMenu'
import { ChannelMark } from '@/features/dock/ChannelMark'
import { useUnreadChannels } from '@/features/dock/useChannelStatus'
import { useShell } from '@/features/shell/shellContext'
import { CallControls, JoinVoice } from '@/features/stage/CallControls'
import { PeopleStrip } from '@/features/stage/PeopleStrip'
import { RoomStage, Stage, StageNotices } from '@/features/stage/Stage'
import { StreamView } from '@/features/stage/StreamView'
import { useStage } from '@/features/stage/useStage'
import { useIsPhone } from '@/lib/media'

/** An open room: its stage and its chat (desktop), or the phone's single column. */
export function RoomScreen({ channel, room }: { channel: MyChannel; room: Room }) {
  const isPhone = useIsPhone()
  if (isPhone) return <PhoneRoom channel={channel} room={room} />
  return (
    <>
      <Stage channel={channel} room={room} />
      <ChatPanel channel={channel} room={room} />
    </>
  )
}

/**
 * Phone: the dock folds into the channel's own mark, top left; tapping it opens the channels and
 * rooms. Its dot says another channel has unread messages. The room runs across the top (the
 * stream 16:9 with the people under it, or the people's portraits alone), then chat; the controls
 * are pinned to the bottom, in thumb reach.
 */
function PhoneRoom({ channel, room }: { channel: MyChannel; room: Room }) {
  const shell = useShell()
  const stage = useStage(channel, room)
  const { unreadChannels } = useUnreadChannels()
  const otherUnread = [...unreadChannels].some((id) => id !== channel.id)
  return (
    <>
      <header className="flex h-14 shrink-0 items-center gap-3 px-4">
        <ChannelMark
          channel={channel}
          current
          unread={otherUnread}
          label={`Channels and rooms${otherUnread ? ', another channel has unread messages' : ''}`}
          onClick={shell.openNavigation}
        />
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-[13px] leading-4 text-(--ts-text-3)">{channel.name}</span>
          <h1 className="truncate text-[15px] leading-5 font-medium">{room.name}</h1>
        </div>
        <span className="ml-auto flex items-center gap-3">
          {stage.label && <span className="ts-mono text-(--ts-text-3)">{stage.label}</span>}
          <RoomMenu channel={channel} room={room} />
        </span>
      </header>
      {stage.mode === 'live' && stage.hero ? (
        <>
          <div
            className="ts-screen ts-screen-in w-full shrink-0 bg-black"
            style={{ aspectRatio: stage.aspect }}
          >
            <StreamView
              key={stage.hero.identity}
              track={stage.hero.track}
              label={stage.heroName}
              onQuality={stage.setQuality}
            />
          </div>
          <PeopleStrip people={stage.people} adjustable={stage.here} compact />
        </>
      ) : (
        <div className="shrink-0 pt-2 pb-4">
          <RoomStage stage={stage} compact />
        </div>
      )}
      <section
        aria-label={`Chat in ${room.name}`}
        data-panel="chat"
        className="ts-panel mx-4 flex min-h-0 flex-1 flex-col rounded-[14px] p-4"
      >
        <ChatBody channel={channel} room={room} />
      </section>
      <div className="flex min-h-[72px] shrink-0 flex-col items-center justify-center px-4 pt-2">
        <StageNotices stage={stage} />
        {stage.here && stage.mode !== 'connecting' ? (
          <CallControls compact />
        ) : (
          <JoinVoice channelId={channel.id} roomId={room.id} roomName={room.name} />
        )}
      </div>
    </>
  )
}
