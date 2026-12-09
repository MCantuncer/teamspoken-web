import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import './r3a.css'
import {
  HeadphonesIcon,
  Mic01Icon,
  MicOff01Icon,
  MoreHorizontalIcon,
  SquareLock01Icon,
  VoiceIdIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react'
import { type CSSProperties, type ReactNode, useRef, useState, useSyncExternalStore } from 'react'
import { useSearchParams } from 'react-router'
import {
  GlassActionButton,
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
} from '@/components/liquid-glass'
import { ChannelDock, ChannelMark, channels } from '../shared/ChannelDock'
import { useFitFromEnd } from '../shared/useFitFromEnd'
import { streamSrc } from './stream'
import { useWash } from './useWash'

/*
 * Direction A, "Quiet sidebar". The channel dock (64), then the channel: rooms (240), the
 * open room's stage, and its chat (320). Each room has its own chat and its own voice.
 * Type: 13 / 15 px only, weights 400 / 500. One accent (#4FE3C1): speaking ring, live dot,
 * the action button, focus. Glass only on the call controls; one GlassActionButton per screen.
 * `?state=before` renders the same room before joining; `?state=locked` opens Movies, a room
 * whose chat an admin has turned off, with nobody in voice.
 *
 * Reduced motion: the speaking ring becomes a static on/off ring, the wash holds its colour
 * without the 1.2 s crossfade, panels appear without animation; the action button's droplet
 * stays because the user triggers it.
 */

type Member = { id: string; name: string; speaking?: boolean; live?: boolean; muted?: boolean; you?: boolean }
type Room = { id: string; name: string; members: Member[]; locked?: boolean }
type View = 'call' | 'before' | 'locked'

const maya: Member = { id: 'maya', name: 'Maya', speaking: true }
const leo: Member = { id: 'leo', name: 'Leo', live: true }
const sam: Member = { id: 'sam', name: 'Sam', muted: true }
const alex: Member = { id: 'alex', name: 'Alex', you: true }

const groupName = 'Friday crew'
const friday = channels[0] as (typeof channels)[number]

function roomsFor(joined: boolean): Room[] {
  return [
    { id: 'game', name: 'Game night', members: joined ? [maya, leo, sam, alex] : [maya, leo, sam] },
    {
      id: 'lounge',
      name: 'Lounge',
      members: [
        { id: 'priya', name: 'Priya' },
        { id: 'jonas', name: 'Jonas', muted: true },
      ],
    },
    { id: 'study', name: 'Study', members: [{ id: 'kai', name: 'Kai', muted: true }] },
    { id: 'movies', name: 'Movies', members: [], locked: true },
  ]
}

type Message = { id: string; name: string; time: string; body: string }

const gameChat: Message[] = [
  { id: '1', name: 'Sam', time: '21:38', body: 'anyone up for one more round?' },
  { id: '2', name: 'Maya', time: '21:38', body: 'yes, after this map' },
  { id: '3', name: 'Leo', time: '21:40', body: 'sharing now, tell me if it lags' },
  { id: '4', name: 'Alex', time: '21:40', body: 'looks crisp here' },
  { id: '5', name: 'Maya', time: '21:41', body: 'Leo, left side 👀' },
  { id: '6', name: 'Leo', time: '21:41', body: 'got it' },
]

const moviesChat: Message[] = [
  { id: '1', name: 'Maya', time: '18:02', body: 'Friday pick is Arrival. We start at 21:00.' },
  {
    id: '2',
    name: 'Maya',
    time: '18:03',
    body: 'Suggestions go in Lounge, this room stays for the schedule.',
  },
]

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Every icon draws a 1.2 px line whatever its size, so a 14 px glyph matches a 16 px one. */
const STROKE = 1.2
function Icon({ icon, size = 16 }: { icon: IconSvgElement; size?: number }) {
  return <HugeiconsIcon icon={icon} size={size} strokeWidth={STROKE} absoluteStrokeWidth />
}

/** Hang up: the handset laid down, the one glyph every call app shares. Same line as the rest. */
function HangUpIcon() {
  return (
    <svg
      aria-hidden
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      // Its own colour: the glass sets the button's text colour from its tone.
      stroke="var(--r3a-danger)"
      strokeWidth={(STROKE * 24) / 18}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3.5 15.3l2.6-.9c.6-.2 1-.8 1-1.4v-1.6c2.9-1 6.9-1 9.8 0V13c0 .6.4 1.2 1 1.4l2.6.9c.7.2 1.4-.2 1.5-.9l.3-1.8c.1-.6-.1-1.2-.6-1.6C18.7 7.7 5.3 7.7 2.4 11c-.5.4-.7 1-.6 1.6l.3 1.8c.1.7.8 1.1 1.4.9z" />
    </svg>
  )
}

const phoneQuery = '(max-width: 640px)'
function useIsPhone() {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(phoneQuery)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    () => window.matchMedia(phoneQuery).matches,
  )
}

function viewOf(state: string | null): View {
  return state === 'before' || state === 'locked' ? state : 'call'
}

export default function Concept() {
  const [params] = useSearchParams()
  const view = viewOf(params.get('state'))
  const isPhone = useIsPhone()
  // Movies has nothing on screen: the wash falls back to its neutral near-black.
  const wash = useWash(view === 'locked' ? null : streamSrc)
  const style = { '--r3a-wash': wash } as CSSProperties
  return isPhone ? <Phone view={view} style={style} /> : <Desktop view={view} style={style} />
}

/** The open room: Game night, unless the locked frame opens Movies. */
function openRoomOf(view: View): Room {
  const rooms = roomsFor(view === 'call')
  return (view === 'locked' ? rooms[3] : rooms[0]) as Room
}

/* ------------------------------------------------------------------ desktop */

function Desktop({ view, style }: { view: View; style: CSSProperties }) {
  const joined = view === 'call'
  const room = openRoomOf(view)
  return (
    <div
      className="r3a grid grid-cols-[64px_240px_minmax(0,1fr)_320px] gap-3 py-3 pr-3"
      style={{ ...style, '--r3a-wash-x': '52%', '--r3a-wash-y': '46%' } as CSSProperties}
    >
      {/* The first mark sits on the channel name's row, the avatar on the panels' last row. */}
      <ChannelDock inCallId={joined ? 'friday' : undefined} top={16} bottom={20} />
      <Sidebar joined={joined} openId={room.id} />
      {room.id === 'movies' ? <EmptyStage room={room} /> : <Stage joined={joined} />}
      <Chat room={room} />
    </div>
  )
}

function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section
      className={`flex min-h-0 flex-col rounded-[14px] border border-(--r3a-line) bg-(--r3a-surface) p-4 ${className}`}
    >
      {children}
    </section>
  )
}

function Sidebar({ joined, openId }: { joined: boolean; openId: string }) {
  return (
    <Panel>
      <header className="flex h-10 shrink-0 items-center">
        <h1 className="text-[15px] font-medium">{groupName}</h1>
      </header>
      <nav aria-label="Rooms" className="mt-2 min-h-0 flex-1 overflow-auto">
        <ul className="flex flex-col gap-2">
          {roomsFor(joined).map((room) => (
            <li key={room.id}>
              <RoomRow room={room} current={room.id === openId} />
              {room.members.length > 0 && (
                <ul>
                  {room.members.map((member) => (
                    <MemberRow key={member.id} member={member} />
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </nav>
    </Panel>
  )
}

function RoomRow({ room, current }: { room: Room; current: boolean }) {
  return (
    <a
      href={`#${room.id}`}
      aria-current={current ? 'page' : undefined}
      className={`r3a-row -mx-2 flex h-10 items-center justify-between rounded-lg px-2 text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-(--r3a-accent) ${
        current
          ? 'bg-(--r3a-raised) font-medium text-(--r3a-text)'
          : 'text-(--r3a-text-2) hover:bg-(--r3a-raised)/60'
      }`}
    >
      <span>{room.name}</span>
      {room.locked ? (
        <span className="flex text-(--r3a-text-3)" role="img" aria-label="Chat turned off by an admin">
          <Icon icon={SquareLock01Icon} size={14} />
        </span>
      ) : (
        room.members.length > 0 && (
          <span className="text-[13px] font-normal text-(--r3a-text-3) tabular-nums">
            {room.members.length}
          </span>
        )
      )}
    </a>
  )
}

function MemberRow({ member }: { member: Member }) {
  return (
    <li className="flex h-10 items-center gap-3 pl-3">
      <Avatar member={member} />
      <span className={`text-[13px] ${member.speaking ? 'text-(--r3a-text)' : 'text-(--r3a-text-2)'}`}>
        {member.name}
      </span>
      <MemberState member={member} />
    </li>
  )
}

/** The trailing state of a person: live, muted or you. Speaking is the ring itself. */
function MemberState({ member, push = true }: { member: Member; push?: boolean }) {
  const place = push ? 'ml-auto' : ''
  if (member.live)
    return (
      <span className={`${place} flex items-center gap-1.5 text-[13px] text-(--r3a-text-2)`}>
        <LiveDot />
        Live
      </span>
    )
  if (member.muted)
    return (
      <span className={`${place} flex text-(--r3a-text-3)`} role="img" aria-label="Muted">
        <Icon icon={MicOff01Icon} size={14} />
      </span>
    )
  if (member.you) return <span className={`${place} text-[13px] text-(--r3a-text-3)`}>You</span>
  return null
}

function LiveDot() {
  return <span aria-hidden className="size-1.5 rounded-full bg-(--r3a-accent)" />
}

function Avatar({ member }: { member: Member }) {
  return (
    <span className="relative grid size-6 shrink-0 place-items-center rounded-full bg-white/[0.08] text-[13px] leading-none font-medium text-(--r3a-text-2)">
      {member.name[0]}
      {member.speaking && <span className="r3a-ring" data-live-level aria-hidden />}
      {member.speaking && <span className="sr-only">, speaking</span>}
    </span>
  )
}

function Stage({ joined }: { joined: boolean }) {
  const people = joined ? [maya, leo, sam, alex] : [maya, leo, sam]
  return (
    // Top and bottom rows line up with the side panels: the header with theirs (border + 16 px),
    // the controls with the composer.
    <main className="flex min-h-0 flex-col py-[17px] [container-type:size]">
      {/* As wide as the column allows, and never so tall that it pushes the controls off. */}
      <div className="m-auto flex w-full flex-col" style={{ maxWidth: 'calc((100cqh - 190px) * 16 / 9)' }}>
        <header className="flex h-10 items-center justify-between">
          <h2 className="flex items-center gap-2 text-[15px] font-medium">
            <LiveDot />
            Leo’s screen
          </h2>
          <span className="flex items-center gap-3 text-[13px] text-(--r3a-text-3)">
            {!joined && <span>Preview</span>}
            <span className="r3a-mono">1080p60</span>
          </span>
        </header>
        <div className="mt-3 aspect-video w-full overflow-hidden rounded-[14px] bg-black">
          <img
            src={streamSrc}
            alt="Leo’s shared screen"
            className={`size-full object-contain ${joined ? '' : 'opacity-50'}`}
            draggable={false}
          />
        </div>
        <ul aria-label="In voice" className="mt-3 flex h-10 items-center justify-center gap-6">
          {people.map((member) => (
            <li key={member.id} className="flex items-center gap-2">
              <Avatar member={member} />
              <span className="text-[13px] text-(--r3a-text-2)">{member.name}</span>
              <MemberState member={member} push={false} />
            </li>
          ))}
        </ul>
      </div>
      <div className="flex h-10 shrink-0 items-center justify-center">
        <Controls joined={joined} />
      </div>
    </main>
  )
}

/** A room with nobody in voice: a small, empty screen where the stream would be; Join voice waits below. */
function EmptyStage({ room }: { room: Room }) {
  return (
    <main className="flex min-h-0 flex-col py-[17px]">
      <div className="m-auto w-full max-w-[480px]">
        <EmptyScreen room={room} />
      </div>
      <div className="flex h-10 shrink-0 items-center justify-center">
        <Controls joined={false} />
      </div>
    </main>
  )
}

function EmptyScreen({ room }: { room: Room }) {
  return (
    <div className="grid aspect-video w-full place-items-center rounded-[14px] border border-(--r3a-line) bg-(--r3a-surface)/60">
      <div className="flex flex-col items-center gap-1 px-6 text-center">
        <p className="text-[15px] font-medium">No one is in {room.name}</p>
        <p className="text-[13px] leading-5 text-(--r3a-text-2)">Join voice to watch together.</p>
      </div>
    </div>
  )
}

function RoomMenu() {
  return (
    <button
      type="button"
      aria-label="Room options"
      title="Room options"
      className="r3a-row -mr-2 grid size-8 place-items-center rounded-lg text-(--r3a-text-2) outline-none hover:bg-(--r3a-raised) hover:text-(--r3a-text) focus-visible:ring-2 focus-visible:ring-(--r3a-accent)"
    >
      <Icon icon={MoreHorizontalIcon} />
    </button>
  )
}

function Chat({ room }: { room: Room }) {
  return (
    <Panel>
      <header className="flex h-10 shrink-0 items-center justify-between">
        <h2 className="text-[15px] font-medium">{room.name}</h2>
        <RoomMenu />
      </header>
      <Messages room={room} />
      {room.locked ? <LockedNotice /> : <Composer room={room} />}
    </Panel>
  )
}

function Messages({ room }: { room: Room }) {
  const messages = room.locked ? moviesChat : gameChat
  // A chat opens at its newest message.
  const list = useRef<HTMLOListElement>(null)
  useFitFromEnd(list)
  return (
    <ol ref={list} className="mt-2 flex min-h-0 flex-1 flex-col gap-4 overflow-auto">
      {/* mt-auto, not justify-end: the history sits on the composer and still scrolls up. */}
      <li className="mt-auto border-b border-(--r3a-line) pb-4">
        <p className="text-[15px] font-medium">Start of {room.name}</p>
        <p className="mt-1 text-[13px] leading-5 text-(--r3a-text-2)">
          {room.locked
            ? 'Schedules and picks. Voice is open to all.'
            : 'Messages stay here after the call ends.'}
        </p>
      </li>
      {messages.map((message) => (
        <li key={message.id}>
          <div className="flex items-baseline gap-2">
            <span className="text-[15px] font-medium">{message.name}</span>
            <time className="r3a-mono text-(--r3a-text-3)">{message.time}</time>
          </div>
          <p className="mt-0.5 text-[15px] leading-[22px] text-(--r3a-text-2)">{message.body}</p>
        </li>
      ))}
    </ol>
  )
}

function Composer({ room }: { room: Room }) {
  return (
    <form className="mt-4 shrink-0" onSubmit={(event) => event.preventDefault()}>
      <input
        aria-label={`Message ${room.name}`}
        placeholder={`Message ${room.name}`}
        className="r3a-input h-10 w-full rounded-lg border border-(--r3a-line) bg-(--r3a-raised) px-3 text-[15px] text-(--r3a-text) placeholder:text-(--r3a-text-3)"
      />
    </form>
  )
}

/** Where the composer would be: one calm line, the same height, so nothing jumps. */
function LockedNotice() {
  return (
    <p className="mt-4 flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-(--r3a-line) text-[13px] text-(--r3a-text-3)">
      <Icon icon={SquareLock01Icon} size={14} />
      Only admins can write in this room
    </p>
  )
}

/* ------------------------------------------------------------------ controls */

function Controls({ joined, compact = false }: { joined: boolean; compact?: boolean }) {
  const [muted, setMuted] = useState(false)
  const [deafened, setDeafened] = useState(false)
  const [suppression, setSuppression] = useState(true)
  // Icon-only items are 40 px squares: one touch target, and the phone row fits 358 px.
  const square = 'w-10 !px-0'

  if (!joined)
    return (
      <GlassActionButton
        material="tinted"
        className="bg-[#4FE3C1] !text-[13px] !font-medium text-[#0B0B0C]"
        pendingLabel="Joining"
        successLabel="Joined"
        onAction={() => wait(900)}
      >
        Join voice
      </GlassActionButton>
    )

  return (
    <div className={`flex items-center ${compact ? 'gap-2' : 'gap-3'}`}>
      <GlassButtonGroup
        aria-label="Voice"
        material="clear"
        tint={0.35}
        className="!font-medium text-(--r3a-text)"
      >
        <GlassButtonGroupItem
          aria-label={muted ? 'Unmute' : 'Mute'}
          aria-pressed={muted}
          onClick={() => setMuted((m) => !m)}
          className={square}
        >
          <Icon icon={muted ? MicOff01Icon : Mic01Icon} />
        </GlassButtonGroupItem>
        <GlassButtonGroupItem
          aria-label={deafened ? 'Undeafen' : 'Deafen'}
          aria-pressed={deafened}
          onClick={() => setDeafened((d) => !d)}
          className={square}
        >
          <Icon icon={HeadphonesIcon} />
        </GlassButtonGroupItem>
        {!compact && <GlassButtonGroupSeparator />}
        <GlassButtonGroupItem
          aria-label="Noise suppression"
          aria-pressed={suppression}
          onClick={() => setSuppression((s) => !s)}
          className={`!text-[13px] !font-medium ${compact ? square : ''}`}
        >
          {compact ? (
            // Phone: no room for words; "on" is a filled well around the icon.
            <span
              className={`grid size-8 place-items-center rounded-full transition-colors duration-150 ${
                suppression ? 'bg-white/[0.14] text-(--r3a-text)' : 'text-(--r3a-text-3)'
              }`}
            >
              <Icon icon={VoiceIdIcon} />
            </span>
          ) : (
            <>
              <Icon icon={VoiceIdIcon} />
              <span>Noise suppression</span>
              <span className={suppression ? 'text-(--r3a-text)' : 'text-(--r3a-text-3)'}>
                {suppression ? 'On' : 'Off'}
              </span>
            </>
          )}
        </GlassButtonGroupItem>
      </GlassButtonGroup>
      <GlassActionButton
        material="tinted"
        className="bg-[#4FE3C1] !text-[13px] !font-medium text-[#0B0B0C]"
        pendingLabel="Starting"
        successLabel="Sharing"
        onAction={() => wait(900)}
      >
        Share screen
      </GlassActionButton>
      <GlassButton aria-label="Leave call" title="Leave call" tint={0.35} className="w-10 !px-0">
        <HangUpIcon />
      </GlassButton>
    </div>
  )
}

/* ------------------------------------------------------------------ phone */

/**
 * Phone: the dock folds into the channel's own mark, top left. Tapping it opens the channels
 * and the rooms in one sheet. Its dot says another channel has unread messages.
 */
function Phone({ view, style }: { view: View; style: CSSProperties }) {
  const joined = view === 'call'
  const room = openRoomOf(view)
  const people = joined ? [maya, leo, sam, alex] : [maya, leo, sam]
  const empty = room.members.length === 0
  return (
    <div
      className="r3a flex flex-col"
      style={
        {
          ...style,
          '--r3a-wash-x': '50%',
          '--r3a-wash-y': '40%',
          paddingBottom: 'env(safe-area-inset-bottom)',
        } as CSSProperties
      }
    >
      <header className="flex h-14 shrink-0 items-center gap-3 px-4">
        <ChannelMark
          channel={friday}
          current
          unread={channels.some((c) => c.unread)}
          label="Channels and rooms, another channel has unread messages"
        />
        <div className="flex min-w-0 flex-col">
          <span className="text-[13px] leading-4 text-(--r3a-text-3)">{groupName}</span>
          <h1 className="text-[15px] leading-5 font-medium">{room.name}</h1>
        </div>
        {!empty && <span className="r3a-mono ml-auto text-(--r3a-text-3)">1080p60</span>}
        <span className={empty ? 'ml-auto' : ''}>
          <RoomMenu />
        </span>
      </header>
      {empty ? (
        <div className="shrink-0 px-4 pb-4">
          <EmptyScreen room={room} />
        </div>
      ) : (
        <>
          <div className="aspect-video w-full shrink-0 bg-black">
            <img
              src={streamSrc}
              alt="Leo’s shared screen"
              className={`size-full object-contain ${joined ? '' : 'opacity-50'}`}
              draggable={false}
            />
          </div>
          <ul aria-label="In voice" className="flex h-14 shrink-0 items-center justify-between px-4">
            {people.map((member) => (
              <li key={member.id} className="flex items-center gap-2">
                <Avatar member={member} />
                <span className="text-[13px] text-(--r3a-text-2)">{member.name}</span>
                <MemberState member={member} push={false} />
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="mt-px flex min-h-0 flex-1 flex-col border-t border-(--r3a-line) px-4 pt-4">
        <Messages room={room} />
        {room.locked ? <LockedNotice /> : <Composer room={room} />}
      </div>
      <div className="flex h-[72px] shrink-0 items-center justify-center px-3">
        <Controls joined={joined} compact />
      </div>
    </div>
  )
}
