import { useQueryClient } from '@tanstack/react-query'
import { type CSSProperties, useCallback, useEffect, useMemo, useState } from 'react'
import { Outlet, useMatch, useNavigate } from 'react-router'
import { keys, useChannels, useMe } from '@/api/queries'
import type { Account, MyChannel } from '@/api/types'
import { createDialogController } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import { useAlerts } from '@/features/alerts/useAlerts'
import { KnockCards } from '@/features/calendar/KnockCards'
import { MeetingEndAsk } from '@/features/calendar/MeetingEndAsk'
import { useMeetingReminders } from '@/features/calendar/meetingRoom'
import { RoomSidebar } from '@/features/channel/RoomSidebar'
import { ChatWindowHost } from '@/features/chat/ChatWindowHost'
import { AddChannelDialog } from '@/features/dock/AddChannelDialog'
import { ChannelDock } from '@/features/dock/ChannelDock'
import { InboxHost } from '@/features/inbox/InboxHost'
import { useModeration } from '@/features/members/useModeration'
import { SettingsDialog } from '@/features/settings/SettingsDialog'
import { ShortcutsDialog } from '@/features/settings/ShortcutsSetting'
import { useShortcutKeys } from '@/features/shortcuts/useShortcuts'
import { QuickSwitcher } from '@/features/switcher/QuickSwitcher'
import { useNavigationKeys } from '@/features/switcher/useNavigationKeys'
import { DayMark } from '@/features/theme/DayMark'
import { setFunHere } from '@/features/theme/funHere'
import { ThemeMotif } from '@/features/theme/ThemeMotif'
import { glowOf } from '@/features/theme/themes'
import { useDaySuggestion } from '@/features/theme/useDaySuggestion'
import { useDayOccasion, useTheme } from '@/features/theme/useTheme'
import { voice } from '@/features/voice/session'
import { usePushToTalk } from '@/features/voice/usePushToTalk'
import { useVoiceNotices } from '@/features/voice/useVoiceNotices'
import { WorkProfileDialog } from '@/features/work/WorkProfileSetting'
import { useIsPhone } from '@/lib/media'
import { useVisibleViewport } from '@/lib/visibleViewport'
import { useWash } from '@/lib/wash'
import { useRealtime } from '@/realtime/useRealtime'
import { CHAT_RESERVE, CHAT_WIDTH, useChatColumn } from './chatColumn'
import { type Shell, ShellContext } from './shellContext'

/**
 * The signed-in app. Desktop: the channel dock (64), then the open channel's rooms (240), the
 * room's stage and its chat (320), on a canvas that takes the light of a live stream. Phone: one
 * column; the dock and rooms fold into a sheet behind the channel's mark.
 */
export function AppShell() {
  const isPhone = useIsPhone()
  const me = useMe().data
  const client = useQueryClient()
  const navigate = useNavigate()
  const channelId = useMatch('/c/:channelId/*')?.params.channelId
  const wash = useWash()
  const [settings] = useState(() => createDialogController())
  const [addChannel] = useState(() => createDialogController())
  const [switcher] = useState(() => createDialogController())
  const [shortcuts] = useState(() => createDialogController())
  const [workProfile] = useState(() => createDialogController())
  const [navOpen, setNavOpen] = useState(false)
  const [root, setRoot] = useState<HTMLDivElement | null>(null)
  useVisibleViewport(root)

  usePushToTalk()
  useShortcutKeys()
  useVoiceNotices()
  // The open channel's switch for themes and big emoji, for the theme above the router.
  const channels = useChannels().data
  const funHere = channels?.find((channel) => channel.id === channelId)?.funEnabled !== false
  useEffect(() => setFunHere(funHere), [funHere])
  useEffect(() => () => setFunHere(true), [])
  const theme = useTheme()
  const glow = glowOf(theme)
  // On a special day, in its own theme, the day's words take the place of the theme's emblem.
  const day = useDayOccasion(theme)
  const motif = day && theme.motif === 'crescent' ? null : theme.motif
  useDaySuggestion(!!me)
  useMeetingReminders()

  const onChannelGone = useCallback(
    (goneId: string, reason: 'kicked' | 'banned' | 'left' | 'deleted') => {
      const name = client.getQueryData<MyChannel[]>(keys.channels)?.find((c) => c.id === goneId)?.name
      if (voice.getSnapshot().channelId === goneId) void voice.leave()
      if (reason === 'kicked') toast.info(`You were removed from ${name ?? 'a channel'}`, { duration: 8000 })
      if (reason === 'banned') toast.info(`You were banned from ${name ?? 'a channel'}`, { duration: 8000 })
      if (reason === 'deleted' && name) toast.info(`${name} was deleted`)
      if (goneId === channelId) navigate('/', { replace: true })
    },
    [client, channelId, navigate],
  )
  const moderation = useModeration()
  const onOpenRoom = useCallback(
    (toChannel: string, toRoom: string) => navigate(`/c/${toChannel}/r/${toRoom}`),
    [navigate],
  )
  const onOpen = useCallback((path: string) => navigate(path), [navigate])
  useRealtime(!!me, { onChannelGone, onOpenRoom, onOpen, ...moderation })
  useAlerts()

  const shell = useMemo<Shell>(
    () => ({
      openSettings: () => void settings.open(),
      openShortcuts: () => {
        settings.close()
        void shortcuts.open()
      },
      openWorkProfile: () => {
        settings.close()
        void workProfile.open()
      },
      openAddChannel: () => void addChannel.open(),
      openNavigation: () => setNavOpen(true),
      openSwitcher: () => {
        setNavOpen(false)
        void switcher.open()
      },
    }),
    [settings, addChannel, switcher, shortcuts, workProfile],
  )

  useAccountReminder(me?.account, shell.openSettings)

  const chat = useChatColumn()
  const style = {
    '--ts-wash-l': wash.left,
    '--ts-wash-r': wash.right,
    '--ts-glow-l': glow.left,
    '--ts-glow-r': glow.right,
    // The chat's column: its chosen width, kept narrow enough to leave the stage 480 px when the
    // window shrinks (as clampChatWidth does), or nothing while it is hidden.
    '--ts-chat-w': chat.hidden
      ? '0px'
      : `min(${chat.width}px, max(${CHAT_WIDTH.min}px, calc(100vw - ${CHAT_RESERVE}px)))`,
  } as CSSProperties

  useNavigationKeys(shell.openSwitcher)

  return (
    <ShellContext.Provider value={shell}>
      {isPhone ? (
        <div
          ref={setRoot}
          className="ts flex flex-col"
          style={
            {
              ...style,
              '--ts-wash-lx': '20%',
              '--ts-wash-rx': '80%',
              '--ts-wash-y': '22%',
              '--ts-wash-size': '80% 40%',
              paddingBottom: 'env(safe-area-inset-bottom)',
            } as CSSProperties
          }
        >
          <ThemeMotif motif={motif} />
          <Outlet />
          <KnockCards />
          {navOpen && <NavigationSheet channelId={channelId} onClose={() => setNavOpen(false)} />}
        </div>
      ) : (
        <div
          ref={setRoot}
          className="ts grid grid-cols-[64px_240px_minmax(0,1fr)_var(--ts-chat-w)] gap-3 py-3 pr-3"
          style={style}
        >
          <ThemeMotif motif={motif} />
          {day && (
            <div className="pointer-events-none absolute inset-0 z-[-1] col-start-3 col-end-4 row-start-1">
              <DayMark occasion={day} />
            </div>
          )}
          <ChannelDock currentId={channelId} />
          <Outlet />
          <KnockCards />
        </div>
      )}
      <SettingsDialog controller={settings} />
      <ShortcutsDialog controller={shortcuts} onClose={shell.openSettings} />
      <WorkProfileDialog controller={workProfile} onClose={shell.openSettings} />
      <QuickSwitcher controller={switcher} />
      <AddChannelDialog controller={addChannel} />
      <ChatWindowHost />
      <MeetingEndAsk />
      <InboxHost />
    </ShellContext.Provider>
  )
}

/** Phone: the dock and the channel's rooms, in one sheet from the left. Escape or a tap outside closes it. */
function NavigationSheet({ channelId, onClose }: { channelId: string | undefined; onClose: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-40 flex" role="dialog" aria-modal="true" aria-label="Channels and rooms">
      <button
        type="button"
        aria-label="Close"
        className="absolute inset-0 bg-black/50 outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset"
        onClick={onClose}
      />
      {/* biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: it only hears the clicks of the links inside, which Enter makes too. */}
      <div
        className="ts-sheet relative flex h-full w-[min(320px,86vw)] gap-3 bg-(--ts-bg) py-3 pr-3 shadow-[0_0_60px_rgb(0_0_0/0.6)]"
        onClick={(event) => {
          // Choosing a channel or room closes the sheet. On the way up, after the link's own
          // click: closing first took the link away before the router saw it, and the browser
          // loaded the whole app again (dropping a call, and what the click asked for).
          if ((event.target as HTMLElement).closest('a')) onClose()
        }}
      >
        {/* The desktop dock's own insets, so its first mark lines up with the rooms title. */}
        <ChannelDock currentId={channelId} onInbox={onClose} />
        {channelId && (
          <div className="flex min-w-0 flex-1">
            <RoomSidebar channelId={channelId} />
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * Once per visit: an account made before emails is asked to add an email and a password, so its
 * owner can log in on another device; a new email not yet confirmed gets a reminder.
 */
function useAccountReminder(account: Account | undefined, openSettings: () => void) {
  const need = !account
    ? null
    : !account.email || !account.hasPassword
      ? 'login'
      : !account.emailVerified
        ? 'confirm'
        : null
  useEffect(() => {
    if (!need || sessionStorage.getItem('ts-account-reminder')) return
    sessionStorage.setItem('ts-account-reminder', need)
    if (need === 'login') {
      toast.info('Add an email and password', {
        description: 'To log in on any device.',
        duration: 15000,
        action: { label: 'Settings', onAction: openSettings },
      })
    } else {
      toast.info('Confirm your email', {
        description: 'Open the link we emailed you.',
        duration: 10000,
        action: { label: 'Settings', onAction: openSettings },
      })
    }
  }, [need, openSettings])
}
