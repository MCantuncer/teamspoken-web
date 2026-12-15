import { Menu01Icon, PlusSignIcon } from '@hugeicons/core-free-icons'
import { type ReactNode, useEffect } from 'react'
import { Navigate, Outlet, useParams } from 'react-router'
import { canManage, useChannel, useChannels, useRooms } from '@/api/queries'
import type { MyChannel } from '@/api/types'
import { Icon } from '@/components/Icon'
import { RoomSidebar } from '@/features/channel/RoomSidebar'
import { ChannelMark, markClass, markFocus } from '@/features/dock/ChannelMark'
import { useShell } from '@/features/shell/shellContext'
import { useIsPhone } from '@/lib/media'
import { setActiveRoom } from '@/realtime/unread'
import { lastChannelId, lastRoomId, rememberRoom } from './lastRoom'
import { RoomScreen } from './RoomScreen'

/** `/`: back to the last channel, or the first one in the dock. */
export function HomeRedirect() {
  const { data: channels, isPending } = useChannels()
  if (isPending) return null
  if (!channels?.length) return <NoChannels />
  const last = lastChannelId()
  const target = channels.find((c) => c.id === last) ?? channels[0]
  return <Navigate to={`/c/${target?.id}`} replace />
}

/** `/c/:channelId`: the rooms column beside whatever the room route shows. */
export function ChannelLayout() {
  const { channelId = '' } = useParams()
  const { data: channels, isPending } = useChannels()
  const isPhone = useIsPhone()
  if (isPending) return null
  if (!channels?.some((c) => c.id === channelId)) return <Navigate to="/" replace />
  return (
    <>
      {!isPhone && <RoomSidebar channelId={channelId} />}
      <Outlet />
    </>
  )
}

/** `/c/:channelId` alone: the last room I had open there, or its first room. */
export function ChannelIndex() {
  const { channelId = '' } = useParams()
  const { data: rooms, isPending } = useRooms(channelId)
  const channel = useChannel(channelId)
  if (isPending) return null
  if (!rooms?.length)
    return (
      <EmptyCenter
        channel={channel}
        title={`${channel?.name ?? 'This channel'} has no rooms yet`}
        body={canManage(channel?.role) ? 'Add one from the rooms list.' : 'An admin can add one.'}
      />
    )
  const last = lastRoomId(channelId)
  const target = rooms.find((r) => r.id === last) ?? rooms[0]
  return <Navigate to={`/c/${channelId}/r/${target?.id}`} replace />
}

/** `/c/:channelId/r/:roomId`. */
export function RoomRoute() {
  const { channelId = '', roomId = '' } = useParams()
  const { data: rooms, isPending } = useRooms(channelId)
  const channel = useChannel(channelId)
  const room = rooms?.find((r) => r.id === roomId)

  useEffect(() => {
    if (!room) return
    rememberRoom(channelId, room.id)
    setActiveRoom(room.id)
    return () => setActiveRoom(null)
  }, [channelId, room])

  if (isPending || !channel) return null
  if (!room) return <Navigate to={`/c/${channelId}`} replace />
  return <RoomScreen key={room.id} channel={channel} room={room} />
}

/** Signed in, in no channel at all (everyone left, or I was removed from my last one). */
function NoChannels() {
  const shell = useShell()
  return (
    <EmptyCenter
      from={2}
      title="You’re not in a channel"
      body="Create one for your group, or join with an invite link."
    >
      <button
        type="button"
        onClick={shell.openAddChannel}
        className="mt-6 inline-flex h-10 items-center gap-2 rounded-full bg-(--ts-text) px-4 text-[13px] font-medium text-(--ts-bg) outline-none hover:brightness-90 focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-offset-2 focus-visible:ring-offset-(--ts-bg)"
      >
        <Icon icon={PlusSignIcon} size={14} />
        Add a channel
      </button>
    </EmptyCenter>
  )
}

function EmptyCenter({
  title,
  body,
  children,
  channel,
  from = 3,
}: {
  title: string
  body: string
  children?: ReactNode
  channel?: MyChannel
  from?: 2 | 3
}) {
  const isPhone = useIsPhone()
  return (
    <>
      {isPhone && <PhoneBar channel={channel} />}
      <main
        className={`grid min-h-0 flex-1 place-items-center p-4 ${from === 2 ? 'col-[2/-1]' : 'col-[3/-1]'}`}
      >
        {/* On the open canvas, with no box: the same voice as an empty room's stage. */}
        <div className="flex w-full max-w-[420px] flex-col items-center text-center">
          <p className="text-[15px] leading-5 font-medium">{title}</p>
          <p className="mt-1 text-[13px] leading-5 text-(--ts-text-2)">{body}</p>
          {children}
        </div>
      </main>
    </>
  )
}

/**
 * Phone, with no room open: the same top bar as a room's, so the channels, Add a channel and the
 * profile (all in the navigation sheet) stay one tap away.
 */
export function PhoneBar({ channel }: { channel?: MyChannel }) {
  const shell = useShell()
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 px-4">
      {channel ? (
        <>
          <ChannelMark channel={channel} current label="Channels and rooms" onClick={shell.openNavigation} />
          <h1 className="truncate text-[15px] font-medium">{channel.name}</h1>
        </>
      ) : (
        <button
          type="button"
          aria-label="Channels and settings"
          onClick={shell.openNavigation}
          className={`${markClass(false)} ${markFocus}`}
        >
          <Icon icon={Menu01Icon} />
        </button>
      )}
    </header>
  )
}
