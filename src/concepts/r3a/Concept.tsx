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
import {
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { useSearchParams } from 'react-router'
import {
  GlassActionButton,
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
} from '@/components/liquid-glass'
import { portrait } from './avatars'
import { ChannelDock, ChannelMark, channels } from './ChannelDock'
import { type Moment, useReducedMotion, useScript, useVoiceLevel } from './live'
import { StreamScene } from './StreamScene'
import { useWash } from './useWash'

/*
 * Direction A, "Quiet sidebar", Round 5: the same three columns, now occupied. The channel dock
 * (64), then the channel: rooms (240), the open room's stage, and its chat (320).
 *
 * What is alive (all ease-out, 150–300 ms, see live.ts for the script):
 * - Maya's speaking ring breathes with a simulated voice level (~80 ms smoothing).
 * - The live dot sends out one soft ring every two seconds.
 * - After 2 s Priya leaves Lounge and slides into Game night, in the sidebar and the strip.
 * - "Leo is typing…", then his screenshot arrives and two reactions pop onto it.
 * - The action button's droplet leans forward now and then.
 * - Leo's screen moves as a live picture does; its light washes the canvas (18% at most), cool
 *   on its left, warm on its right, and the glass controls refract it.
 *
 * Type: 13 / 15 px, weights 400 / 500. One UI accent (#4FE3C1): speaking ring, live dot, the
 * action button, focus. Glass only on the call controls; one GlassActionButton per screen.
 * Portraits: DiceBear "Lorelei" (CC0), each on its own soft hue (AVATARS.md).
 *
 * `?state=before`: the same room before joining. `?state=locked`: Movies, a room whose chat an
 * admin has turned off, with nobody in voice.
 *
 * Reduced motion: the ring is a static on, the live dot does not pulse, people and messages
 * appear in place, the stream stands still and the wash holds without its crossfade. The
 * droplet stays because the user triggers it.
 */

type Member = {
  id: string
  name: string
  speaking?: boolean
  live?: boolean
  muted?: boolean
  you?: boolean
  /** Just arrived: slides in. */
  entering?: boolean
  /** Just left: its row closes. */
  leaving?: boolean
}
type Room = { id: string; name: string; members: Member[]; locked?: boolean }
type View = 'call' | 'before' | 'locked'

const maya: Member = { id: 'maya', name: 'Maya', speaking: true }
const leo: Member = { id: 'leo', name: 'Leo', live: true }
const sam: Member = { id: 'sam', name: 'Sam', muted: true }
const alex: Member = { id: 'alex', name: 'Alex', you: true }
const priya: Member = { id: 'priya', name: 'Priya' }

const groupName = 'Friday crew'
const friday = channels[0] as (typeof channels)[number]

function gameNight(joined: boolean, moment: Moment): Member[] {
  const people = joined ? [maya, leo, sam, alex] : [maya, leo, sam]
  return moment.joined ? [...people, { ...priya, entering: true }] : people
}

function roomsFor(joined: boolean, moment: Moment): Room[] {
  return [
    { id: 'game', name: 'Game night', members: gameNight(joined, moment) },
    {
      id: 'lounge',
      name: 'Lounge',
      members: [
        { ...priya, leaving: moment.joined },
        { id: 'jonas', name: 'Jonas', muted: true },
      ],
    },
    { id: 'study', name: 'Study', members: [{ id: 'kai', name: 'Kai', muted: true }] },
    { id: 'movies', name: 'Movies', members: [], locked: true },
  ]
}

const present = (members: Member[]) => members.filter((m) => !m.leaving)

type Reaction = { emoji: string; label: string; count: number; mine?: boolean }
type Message = {
  id: string
  who: string
  name: string
  time: string
  body: string
  /** A screenshot: the part of Leo's frame it shows, as an SVG viewBox. */
  shot?: string
  reactions?: Reaction[]
  arriving?: boolean
}

const gameChat: Message[] = [
  { id: '1', who: 'sam', name: 'Sam', time: '21:38', body: 'anyone up for one more round?' },
  { id: '2', who: 'maya', name: 'Maya', time: '21:38', body: 'yes, after this map' },
  { id: '3', who: 'leo', name: 'Leo', time: '21:40', body: 'sharing now, tell me if it lags' },
  {
    id: '4',
    who: 'alex',
    name: 'Alex',
    time: '21:40',
    body: 'looks crisp here',
    reactions: [{ emoji: '👍', label: 'thumbs up', count: 2 }],
  },
  { id: '5', who: 'maya', name: 'Maya', time: '21:41', body: 'Leo, left side 👀' },
  { id: '6', who: 'leo', name: 'Leo', time: '21:41', body: 'got it' },
]

function chatFor(moment: Moment): Message[] {
  if (!moment.arrived) return gameChat
  return [
    ...gameChat,
    {
      id: '7',
      who: 'leo',
      name: 'Leo',
      time: '21:42',
      body: 'the view from up here',
      shot: '560 200 800 500',
      arriving: true,
      reactions: moment.reacted
        ? [
            { emoji: '🔥', label: 'fire', count: 2, mine: true },
            { emoji: '😮', label: 'wow', count: 1 },
          ]
        : undefined,
    },
  ]
}

const moviesChat: Message[] = [
  {
    id: '1',
    who: 'maya',
    name: 'Maya',
    time: '18:02',
    body: 'Friday pick is Arrival. We start at 21:00.',
  },
  {
    id: '2',
    who: 'maya',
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

/** The droplet's arrow, leaning forward now and then while the button waits. */
function NudgeArrow() {
  return (
    <svg
      aria-hidden
      className="r3a-nudge"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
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
  const reduced = useReducedMotion()
  const moment = useScript()
  const root = useRef<HTMLDivElement>(null)
  const frame = useRef<SVGSVGElement>(null)
  useVoiceLevel(root, !reduced)
  // Movies has nothing on screen: the wash falls back to its neutral near-black.
  const wash = useWash(frame, view !== 'locked')
  const style = { '--r3a-wash-l': wash.left, '--r3a-wash-r': wash.right } as CSSProperties
  const props = { view, style, moment, root, frame }
  return isPhone ? <Phone {...props} /> : <Desktop {...props} />
}

type FrameProps = {
  view: View
  style: CSSProperties
  moment: Moment
  root: RefObject<HTMLDivElement | null>
  frame: RefObject<SVGSVGElement | null>
}

/** The open room: Game night, unless the locked frame opens Movies. */
function openRoomOf(view: View, moment: Moment): Room {
  const rooms = roomsFor(view === 'call', moment)
  return (view === 'locked' ? rooms[3] : rooms[0]) as Room
}

/* ------------------------------------------------------------------ desktop */

function Desktop({ view, style, moment, root, frame }: FrameProps) {
  const joined = view === 'call'
  const room = openRoomOf(view, moment)
  return (
    <div
      ref={root}
      className="r3a grid grid-cols-[64px_240px_minmax(0,1fr)_320px] gap-3 py-3 pr-3"
      style={style}
    >
      {/* The first mark sits on the channel name's row, the avatar on the panels' last row. */}
      <ChannelDock inCallId={joined ? 'friday' : undefined} top={16} bottom={20} />
      <Sidebar joined={joined} openId={room.id} moment={moment} />
      {room.id === 'movies' ? (
        <EmptyStage room={room} />
      ) : (
        <Stage joined={joined} people={present(room.members)} frame={frame} />
      )}
      <Chat room={room} moment={moment} />
    </div>
  )
}

function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section className={`r3a-panel flex min-h-0 flex-col rounded-[14px] p-4 ${className}`}>
      {children}
    </section>
  )
}

function Sidebar({ joined, openId, moment }: { joined: boolean; openId: string; moment: Moment }) {
  return (
    <Panel>
      <header className="flex h-10 shrink-0 items-center">
        <h1 className="text-[15px] font-medium">{groupName}</h1>
      </header>
      <nav aria-label="Rooms" className="mt-2 min-h-0 flex-1 overflow-auto">
        <ul className="flex flex-col gap-2">
          {roomsFor(joined, moment).map((room) => (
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
  const count = present(room.members).length
  return (
    <a
      href={`#${room.id}`}
      aria-current={current ? 'page' : undefined}
      className={`r3a-row -mx-2 flex h-10 items-center justify-between rounded-lg px-2 text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-(--r3a-accent) ${
        current
          ? 'bg-(--r3a-raised) font-medium text-(--r3a-text) shadow-[inset_0_1px_0_rgb(255_255_255/0.04)]'
          : 'text-(--r3a-text-2) hover:bg-(--r3a-raised)/60'
      }`}
    >
      <span>{room.name}</span>
      {room.locked ? (
        <span className="flex text-(--r3a-text-3)" role="img" aria-label="Chat turned off by an admin">
          <Icon icon={SquareLock01Icon} size={14} />
        </span>
      ) : (
        count > 0 && <span className="text-[13px] font-normal text-(--r3a-text-3) tabular-nums">{count}</span>
      )}
    </a>
  )
}

function MemberRow({ member }: { member: Member }) {
  const motion = member.entering ? 'r3a-enter-row' : member.leaving ? 'r3a-leave-row' : ''
  return (
    <li className={motion} aria-hidden={member.leaving || undefined}>
      {/* The wrapper is what the row's open and close animate; the row inside keeps its 40 px. */}
      <div>
        <div className="flex h-10 items-center gap-3 pl-3">
          <Face member={member} size={24} />
          <span className={`text-[13px] ${member.speaking ? 'text-(--r3a-text)' : 'text-(--r3a-text-2)'}`}>
            {member.name}
          </span>
          <MemberState member={member} />
        </div>
      </div>
    </li>
  )
}

/** The trailing state of a person: live, muted or you. Speaking is the ring itself. */
function MemberState({ member, push = true }: { member: Member; push?: boolean }) {
  const place = push ? 'ml-auto' : ''
  if (member.live)
    return (
      <span className={`${place} flex items-center gap-2 text-[13px] text-(--r3a-text-2)`}>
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
  return <span aria-hidden className="r3a-live" />
}

/** A person's portrait on their own soft hue; the accent ring breathes around a speaker. */
function Face({ member, size }: { member: { id: string; speaking?: boolean }; size: number }) {
  const { src, background } = portrait(member.id)
  return (
    <span className="relative block shrink-0 rounded-full" style={{ width: size, height: size }}>
      <img
        src={src}
        alt=""
        draggable={false}
        className="r3a-face size-full rounded-full"
        style={{ background }}
      />
      {member.speaking && <span className="r3a-ring" aria-hidden />}
      {member.speaking && <span className="sr-only">, speaking</span>}
    </span>
  )
}

function Stage({
  joined,
  people,
  frame,
}: {
  joined: boolean
  people: Member[]
  frame: RefObject<SVGSVGElement | null>
}) {
  return (
    // Top and bottom rows line up with the side panels: the header with theirs (border + 16 px),
    // the controls with the composer.
    <main className="flex min-h-0 flex-col py-[17px] [container-type:size]">
      {/* As wide as the column allows, and never so tall that it pushes the controls off. */}
      <div className="m-auto flex w-full flex-col" style={{ maxWidth: 'calc((100cqh - 190px) * 16 / 9)' }}>
        <header className="flex h-10 items-center justify-between">
          <h2 className="flex items-center gap-3 text-[15px] font-medium">
            <Face member={leo} size={24} />
            Leo’s screen
            <span className="flex items-center gap-2 text-[13px] font-normal text-(--r3a-text-2)">
              <LiveDot />
              Live
            </span>
          </h2>
          <span className="flex items-center gap-3 text-[13px] text-(--r3a-text-3)">
            {!joined && <span>Preview</span>}
            <span className="r3a-mono">1080p60</span>
          </span>
        </header>
        <div className="r3a-screen mt-3 aspect-video w-full overflow-hidden rounded-[14px] bg-black">
          <StreamScene
            ref={frame}
            title="Leo’s shared screen"
            className={`block size-full ${joined ? '' : 'opacity-55'}`}
          />
        </div>
        <ul aria-label="In voice" className="mt-3 flex h-10 items-center justify-center">
          {people.map((member) => (
            <li key={member.id} className={member.entering ? 'r3a-enter-col' : ''}>
              <div>
                <div className="flex items-center gap-2 px-3 py-1">
                  <Face member={member} size={24} />
                  <span className="text-[13px] whitespace-nowrap text-(--r3a-text-2)">{member.name}</span>
                  <MemberState member={member} push={false} />
                </div>
              </div>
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
    <div className="r3a-panel grid aspect-video w-full place-items-center rounded-[14px]">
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

function Chat({ room, moment }: { room: Room; moment: Moment }) {
  return (
    <Panel>
      <header className="flex h-10 shrink-0 items-center justify-between">
        <h2 className="text-[15px] font-medium">{room.name}</h2>
        <RoomMenu />
      </header>
      <ChatBody room={room} moment={moment} />
    </Panel>
  )
}

function ChatBody({ room, moment }: { room: Room; moment: Moment }) {
  const typing = !room.locked && moment.typing
  return (
    <>
      <Messages room={room} moment={moment} />
      {/* Always 20 px, empty or not, so the history never jumps when someone starts typing. */}
      <p
        aria-live="polite"
        className="mt-2 flex h-5 shrink-0 items-center gap-2 text-[13px] text-(--r3a-text-3)"
      >
        {typing && (
          <span className="r3a-arrive flex items-center gap-2">
            <span className="r3a-dots flex items-center gap-[3px]" aria-hidden>
              <span />
              <span />
              <span />
            </span>
            Leo is typing…
          </span>
        )}
      </p>
      {room.locked ? <LockedNotice /> : <Composer room={room} />}
    </>
  )
}

function Messages({ room, moment }: { room: Room; moment: Moment }) {
  const messages = room.locked ? moviesChat : chatFor(moment)
  // A chat opens at its newest message, and follows the newest as it arrives.
  const list = useRef<HTMLOListElement>(null)
  const reacted = moment.reacted
  useLayoutEffect(() => {
    const element = list.current
    if (element && (messages.length || reacted)) element.scrollTop = element.scrollHeight
  }, [messages.length, reacted])
  return (
    <ol ref={list} className="r3a-history mt-2 flex min-h-0 flex-1 flex-col gap-4 overflow-auto pt-6">
      {/* mt-auto, not justify-end: the history sits on the composer and still scrolls up. */}
      <li className="mt-auto border-b border-(--r3a-line) pb-4">
        <p className="text-[15px] font-medium">Start of {room.name}</p>
        <p className="mt-1 text-[13px] leading-5 text-(--r3a-text-2)">
          {room.locked
            ? 'Schedules and picks. Voice is open to all.'
            : 'Messages stay here after the call ends.'}
        </p>
      </li>
      {messages.map((message, index) => (
        <MessageItem key={message.id} message={message} grouped={messages[index - 1]?.who === message.who} />
      ))}
    </ol>
  )
}

function MessageItem({ message, grouped }: { message: Message; grouped: boolean }) {
  return (
    <li className={`flex gap-3 ${grouped ? '-mt-2' : ''} ${message.arriving ? 'r3a-arrive' : ''}`}>
      {grouped ? <span className="w-7 shrink-0" /> : <Face member={{ id: message.who }} size={28} />}
      <div className="min-w-0 flex-1">
        {!grouped && (
          <div className="flex h-5 items-baseline gap-2">
            <span className="text-[15px] leading-5 font-medium">{message.name}</span>
            <time className="r3a-mono text-(--r3a-text-3)">{message.time}</time>
          </div>
        )}
        <p className="mt-0.5 text-[15px] leading-[22px] text-(--r3a-text-2)">{message.body}</p>
        {message.shot && (
          <figure className="r3a-screen mt-2 aspect-[16/10] w-full max-w-[200px] sm:max-w-[232px] overflow-hidden rounded-[10px]">
            <StreamScene
              crop={message.shot}
              still
              title="Screenshot from Leo’s game"
              className="block size-full"
            />
          </figure>
        )}
        {message.reactions && (
          <div className="mt-2 flex gap-2">
            {message.reactions.map((reaction) => (
              <button
                key={reaction.emoji}
                type="button"
                aria-pressed={reaction.mine ?? false}
                aria-label={`${reaction.label}, ${reaction.count}${reaction.mine ? ', including you' : ''}`}
                className={`${message.arriving ? 'r3a-pop' : ''} flex h-6 items-center gap-1.5 rounded-full border px-2 text-[13px] tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-(--r3a-accent) ${
                  reaction.mine
                    ? 'border-white/[0.16] bg-white/[0.08] text-(--r3a-text)'
                    : 'border-(--r3a-line) bg-(--r3a-raised) text-(--r3a-text-2)'
                }`}
              >
                <span aria-hidden>{reaction.emoji}</span>
                {reaction.count}
              </button>
            ))}
          </div>
        )}
      </div>
    </li>
  )
}

function Composer({ room }: { room: Room }) {
  return (
    <form className="mt-2 shrink-0" onSubmit={(event) => event.preventDefault()}>
      <input
        aria-label={`Message ${room.name}`}
        placeholder={`Message ${room.name}`}
        className="r3a-input h-10 w-full rounded-lg border border-(--r3a-line) bg-(--r3a-raised) px-3 text-[15px] text-(--r3a-text) shadow-[inset_0_1px_2px_rgb(0_0_0/0.3)] placeholder:text-(--r3a-text-3)"
      />
    </form>
  )
}

/** Where the composer would be: one calm line, the same height, so nothing jumps. */
function LockedNotice() {
  return (
    <p className="mt-2 flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-(--r3a-line) text-[13px] text-(--r3a-text-3)">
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
        icon={<NudgeArrow />}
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
        tint={0.08}
        className="!font-medium !text-(--r3a-text) [--glass-tint:#ffffff]"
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
        icon={<NudgeArrow />}
        onAction={() => wait(900)}
      >
        Share screen
      </GlassActionButton>
      <GlassButton
        aria-label="Leave call"
        title="Leave call"
        tint={0.08}
        className="w-10 !px-0 [--glass-tint:#ffffff]"
      >
        <HangUpIcon />
      </GlassButton>
    </div>
  )
}

/* ------------------------------------------------------------------ phone */

/** A person's state as a badge on their face: the live dot, or the muted glyph. */
function PhoneBadge({ member }: { member: Member }) {
  if (member.live)
    return (
      <span
        role="img"
        aria-label="Live"
        className="absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full bg-(--r3a-bg)"
      >
        <LiveDot />
      </span>
    )
  if (member.muted)
    return (
      <span
        role="img"
        aria-label="Muted"
        className="absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full bg-(--r3a-raised) text-(--r3a-text-2) ring-2 ring-(--r3a-bg)"
      >
        <Icon icon={MicOff01Icon} size={10} />
      </span>
    )
  return null
}

/**
 * Phone: the dock folds into the channel's own mark, top left. Tapping it opens the channels
 * and the rooms in one sheet. Its dot says another channel has unread messages.
 */
function Phone({ view, style, moment, root, frame }: FrameProps) {
  const joined = view === 'call'
  const room = openRoomOf(view, moment)
  const people = present(room.members)
  const empty = people.length === 0
  return (
    <div
      ref={root}
      className="r3a flex flex-col"
      style={
        {
          ...style,
          '--r3a-wash-lx': '20%',
          '--r3a-wash-rx': '80%',
          '--r3a-wash-y': '22%',
          '--r3a-wash-size': '80% 40%',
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
          <div className="r3a-screen aspect-video w-full shrink-0 bg-black">
            <StreamScene
              ref={frame}
              title="Leo’s shared screen"
              className={`block size-full ${joined ? '' : 'opacity-55'}`}
            />
          </div>
          {/* Phone: five people in 358 px, so each is a face over a name, with their state as a
              small badge on the face. */}
          <ul aria-label="In voice" className="flex h-[72px] shrink-0 items-center justify-around px-2">
            {people.map((member) => (
              <li key={member.id} className={member.entering ? 'r3a-enter-col' : ''}>
                <div>
                  <div className="flex w-16 flex-col items-center gap-1.5">
                    <span className="relative">
                      <Face member={member} size={32} />
                      <PhoneBadge member={member} />
                    </span>
                    <span className="text-[13px] leading-4 text-(--r3a-text-2)">{member.name}</span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="r3a-panel mx-2 flex min-h-0 flex-1 flex-col rounded-[14px] px-3 pt-3 pb-3">
        <ChatBody room={room} moment={moment} />
      </div>
      <div className="flex h-[72px] shrink-0 items-center justify-center px-3">
        <Controls joined={joined} compact />
      </div>
    </div>
  )
}
