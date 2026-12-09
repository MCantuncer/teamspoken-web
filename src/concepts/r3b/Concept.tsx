import '@fontsource-variable/geist/wght.css'
import '@fontsource-variable/geist-mono/wght.css'
import './r3b.css'
import {
  AiMicIcon,
  Film01Icon,
  HeadphonesIcon,
  Mic01Icon,
  MicOff01Icon,
  MoreHorizontalIcon,
  SquareLock01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react'
import { type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import {
  GlassActionButton,
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
} from '@/components/liquid-glass'
import { ChannelDock, ChannelMark, channels } from '../shared/ChannelDock'
import { type Ambient, useAmbient } from '../shared/useAmbient'
import { avatarSrc } from './avatars'
import { streamFallback, streamLiveSrc, streamSrc } from './stream'

/**
 * Concept B, "Spatial, professional", Round 5: brought to life.
 *
 * The group is a floor plan: rooms are quiet places with people standing inside them. Once you
 * are in, the room you are in opens into the stage and the plan folds into a strip above it,
 * same rooms, same order. The live room carries a tiny live thumbnail of its stream.
 *
 * Life, each piece carrying presence rather than decoration:
 * - the speaking ring breathes with a simulated voice level;
 * - live dots send out a soft pulse;
 * - about 2 s in, Nora joins Lounge and slides into its tile;
 * - "Leo is typing…", then his message arrives (a screenshot), then a reaction lands on it;
 * - the action button's droplet nudges now and then;
 * - the stream's colours light the canvas (a wash up to ~18 %), which the glass controls refract.
 *
 * Reduced motion: no slide, pulse, breathing, typing dots or nudge. The ring is a plain on state,
 * the stream is a still frame, and the timeline starts at its end (Nora in, message there).
 */

type Member = {
  name: string
  speaking?: boolean
  live?: boolean
  muted?: boolean
  you?: boolean
  fresh?: boolean
}
type Room = { name: string; members: Member[]; locked?: boolean }
type View = 'call' | 'before' | 'locked'

const maya: Member = { name: 'Maya', speaking: true }
const leo: Member = { name: 'Leo', live: true }
const sam: Member = { name: 'Sam', muted: true }
const alex: Member = { name: 'Alex', you: true }

function roomsFor(joined: boolean, noraIn: boolean): Room[] {
  const lounge: Member[] = [{ name: 'Priya' }, { name: 'Jonas', muted: true }]
  if (noraIn) lounge.push({ name: 'Nora', fresh: true })
  return [
    { name: 'Game night', members: joined ? [maya, leo, sam, alex] : [maya, leo, sam] },
    { name: 'Lounge', members: lounge },
    { name: 'Study', members: [{ name: 'Kai', muted: true }] },
    { name: 'Movies', members: [], locked: true },
  ]
}

type Reaction = { emoji: string; count: number; label: string; fresh?: boolean }
type Message = {
  name: string
  time: string
  body: string
  image?: boolean
  reactions?: Reaction[]
  fresh?: boolean
}

const gameChat: Message[] = [
  { name: 'Sam', time: '21:38', body: 'anyone up for one more round?' },
  { name: 'Maya', time: '21:38', body: 'yes, after this map' },
  {
    name: 'Leo',
    time: '21:40',
    body: 'sharing now, tell me if it lags',
    reactions: [{ emoji: '👍', count: 3, label: '3 people reacted with thumbs up' }],
  },
  { name: 'Alex', time: '21:40', body: 'looks crisp here' },
  { name: 'Maya', time: '21:41', body: 'Leo, left side 👀' },
  { name: 'Leo', time: '21:41', body: 'got it' },
]

const moviesChat: Message[] = [
  { name: 'Maya', time: '18:02', body: 'Friday pick is Arrival. We start at 21:00.' },
  { name: 'Maya', time: '18:03', body: 'Suggestions go in Lounge, this room stays for the schedule.' },
]

/* ------------------------------------------------------------------------------------------------
 * Time: what happens in the first ten seconds, and the motion preference
 * ---------------------------------------------------------------------------------------------- */

const reducedQuery = '(prefers-reduced-motion: reduce)'
const prefersReduced = () => window.matchMedia(reducedQuery).matches

function useReducedMotion() {
  const [reduced, setReduced] = useState(prefersReduced)
  useEffect(() => {
    const list = window.matchMedia(reducedQuery)
    const change = () => setReduced(list.matches)
    list.addEventListener('change', change)
    return () => list.removeEventListener('change', change)
  }, [])
  return reduced
}

type Moment = { noraIn: boolean; typing?: string; arrived: boolean; reacted: boolean }
const END: Moment = { noraIn: true, typing: 'Sam', arrived: true, reacted: true }

/** The evening moves on: Nora joins, Leo types and posts, Maya reacts, Sam starts typing. */
function useTimeline(): Moment {
  const [moment, setMoment] = useState<Moment>(() =>
    prefersReduced() ? END : { noraIn: false, arrived: false, reacted: false },
  )
  useEffect(() => {
    if (prefersReduced()) return
    const steps: [number, Partial<Moment>][] = [
      [2000, { noraIn: true }],
      [3400, { typing: 'Leo' }],
      [6000, { typing: undefined, arrived: true }],
      [7200, { reacted: true }],
      [8400, { typing: 'Sam' }],
    ]
    const ids = steps.map(([at, change]) =>
      window.setTimeout(() => setMoment((m) => ({ ...m, ...change })), at),
    )
    return () => {
      for (const id of ids) window.clearTimeout(id)
    }
  }, [])
  return moment
}

/**
 * A voice level for whoever speaks, written to `--level` on the root (no re-renders): phrases of
 * one to three seconds with syllable-like peaks, short pauses between them.
 */
function useVoiceLevel() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || prefersReduced()) return
    let level = 0.7
    let target = 0.7
    let phraseLeft = 2200
    let pauseLeft = 0
    const id = window.setInterval(() => {
      if (pauseLeft > 0) {
        pauseLeft -= 90
        target = 0.08
        if (pauseLeft <= 0) phraseLeft = 1000 + Math.random() * 2000
      } else {
        phraseLeft -= 90
        target = 0.35 + Math.random() * 0.65
        if (phraseLeft <= 0) pauseLeft = 300 + Math.random() * 600
      }
      level += (target - level) * 0.55
      el.style.setProperty('--level', level.toFixed(3))
    }, 90)
    return () => window.clearInterval(id)
  }, [])
  return ref
}

function usePhone() {
  const query = '(max-width: 640px)'
  const [phone, setPhone] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const list = window.matchMedia(query)
    const change = () => setPhone(list.matches)
    list.addEventListener('change', change)
    return () => list.removeEventListener('change', change)
  }, [])
  return phone
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/* ------------------------------------------------------------------------------------------------
 * Icons
 * ---------------------------------------------------------------------------------------------- */

/** Every icon draws a 1.2 px line whatever its size, so a 12 px badge matches a 16 px control. */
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
      stroke="var(--danger)"
      strokeWidth={(STROKE * 24) / 18}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3.5 15.3l2.6-.9c.6-.2 1-.8 1-1.4v-1.6c2.9-1 6.9-1 9.8 0V13c0 .6.4 1.2 1 1.4l2.6.9c.7.2 1.4-.2 1.5-.9l.3-1.8c.1-.6-.1-1.2-.6-1.6C18.7 7.7 5.3 7.7 2.4 11c-.5.4-.7 1-.6 1.6l.3 1.8c.1.7.8 1.1 1.4.9z" />
    </svg>
  )
}

/** The droplet's arrow, which leans forward now and then: the button is waiting for you. */
function NudgeArrow() {
  return (
    <svg
      aria-hidden
      className="nudge"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 12h14" />
      <path d="m11 5 7 7-7 7" />
    </svg>
  )
}

function LockGlyph() {
  return (
    <span role="img" aria-label="Chat turned off by an admin" className="flex text-[var(--text-3)]">
      <Icon icon={SquareLock01Icon} size={14} />
    </span>
  )
}

/* ------------------------------------------------------------------------------------------------
 * People
 * ---------------------------------------------------------------------------------------------- */

function Face({ name, size }: { name: string; size: number }) {
  const src = avatarSrc(name)
  return (
    <span
      aria-hidden
      className="face relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-white/[0.06] text-[13px] font-medium text-[var(--text-2)]"
      style={{ width: size, height: size }}
    >
      {src ? <img src={src} alt="" draggable={false} className="size-full" /> : name[0]}
    </span>
  )
}

function Avatar({ member, size = 32, badges = true }: { member: Member; size?: number; badges?: boolean }) {
  return (
    <span className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      {member.speaking && <span aria-hidden className="ring" />}
      <Face name={member.name} size={size} />
      {badges && member.live && (
        <span
          aria-hidden
          className="live-dot absolute -right-0.5 -bottom-0.5 size-2.5 shadow-[0_0_0_2px_var(--ring-bg)]"
        />
      )}
      {badges && member.muted && (
        <span
          aria-hidden
          className="absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full bg-[var(--ring-bg)] text-[var(--text-3)]"
        >
          <Icon icon={MicOff01Icon} size={12} />
        </span>
      )}
    </span>
  )
}

function stateOf(member: Member) {
  if (member.speaking) return 'speaking'
  if (member.live) return 'sharing screen'
  if (member.muted) return 'muted'
  return undefined
}

function memberLabel(member: Member) {
  const state = stateOf(member)
  return `${member.name}${member.you ? ' (you)' : ''}${state ? `, ${state}` : ''}`
}

/** A person standing in a room: face, then name. A new arrival slides in. */
function Person({ member, size = 32, named = true }: { member: Member; size?: number; named?: boolean }) {
  return (
    <li
      className={`flex flex-col items-center gap-2 ${named ? 'w-12' : ''} ${member.fresh ? 'enter' : ''}`}
      aria-label={memberLabel(member)}
      title={named ? undefined : member.name}
    >
      <Avatar member={member} size={size} />
      {named && (
        <span
          className={`max-w-full truncate text-[13px] leading-5 ${member.speaking ? 'text-[var(--text)]' : 'text-[var(--text-2)]'}`}
        >
          {member.name}
        </span>
      )}
    </li>
  )
}

function LiveDot({ label = 'Live' }: { label?: string }) {
  return <span role="img" aria-label={label} className="live-dot relative size-1.5" />
}

/* ------------------------------------------------------------------------------------------------
 * Rooms
 * ---------------------------------------------------------------------------------------------- */

function RoomHeader({ room, here, end }: { room: Room; here?: boolean; end?: ReactNode }) {
  const live = room.members.some((m) => m.live)
  const count = room.members.length
  return (
    <header className="flex h-5 items-center gap-2 text-[13px] leading-5">
      <span className="truncate font-medium text-[var(--text)]">{room.name}</span>
      {count > 0 && (
        // Keyed by the count: a new number fades in when someone joins.
        <span key={count} className="count text-[var(--text-3)] tabular-nums">
          {count}
        </span>
      )}
      {live && <LiveDot label="Live in this room" />}
      <span className="ml-auto shrink-0 text-[var(--text-2)]">
        {here ? "You're here" : (end ?? (room.locked && <LockGlyph />))}
      </span>
    </header>
  )
}

function Tile({
  level = 1,
  className = '',
  children,
}: {
  /** 1: a room on the plan. 2: the open room, lifted one step. */
  level?: 1 | 2
  className?: string
  children: ReactNode
}) {
  return (
    <section className={`tile min-w-0 rounded-[14px] p-4 ${level === 2 ? 'tile-2' : ''} ${className}`}>
      {children}
    </section>
  )
}

function Empty() {
  return <p className="text-[13px] leading-5 text-[var(--text-3)]">No one here</p>
}

/** The live room's stream, tiny, inside its tile: you can see what they are watching. */
function Thumb({ live, className = '' }: { live: boolean; className?: string }) {
  return (
    <span className={`thumb relative block shrink-0 overflow-hidden rounded-md ${className}`}>
      <img
        src={live ? streamLiveSrc : streamSrc}
        alt="Leo's screen, live"
        draggable={false}
        className="block size-full object-cover"
      />
    </span>
  )
}

/** In a call: the plan folds into one row of rooms above the stage. */
function RoomStrip({
  rooms,
  open,
  inVoice = false,
  nav = true,
  compact = false,
  live,
  className = '',
}: {
  rooms: Room[]
  /** The room whose chat and stage are open: a raised tile. */
  open?: string
  /** Whether you are in the open room's voice. */
  inVoice?: boolean
  nav?: boolean
  /** Phone: faces without names, so a tile is as wide as its people. */
  compact?: boolean
  live: boolean
  className?: string
}) {
  const Wrap = nav ? 'nav' : 'div'
  return (
    <Wrap aria-label={nav ? 'Rooms' : undefined} className={className}>
      {rooms.map((room) => {
        const current = room.name === open
        const here = current && inVoice
        const streaming = room.members.some((m) => m.live)
        return (
          <Tile key={room.name} level={current ? 2 : 1} className={compact ? 'p-3!' : ''}>
            <RoomHeader room={room} here={here && !compact} />
            <div className={`mt-3 flex items-end gap-3 ${compact ? 'h-[42px]' : 'h-[58px]'}`}>
              {room.members.length ? (
                // -ml-2: the first face, not its 48 px name slot, lines up with the room's name.
                <ul className={compact ? 'flex gap-2.5 pb-[5px]' : '-ml-2 flex gap-1.5'}>
                  {room.members.map((m) => (
                    <Person key={m.name} member={m} named={!compact} size={compact ? 28 : 32} />
                  ))}
                </ul>
              ) : (
                <div className="flex h-8 items-center self-start">
                  <Empty />
                </div>
              )}
              {streaming && (
                <Thumb live={live} className={`ml-auto ${compact ? 'h-[42px] w-[75px]' : 'h-[54px] w-24'}`} />
              )}
            </div>
          </Tile>
        )
      })}
    </Wrap>
  )
}

/* ------------------------------------------------------------------------------------------------
 * Stream and controls
 * ---------------------------------------------------------------------------------------------- */

function Stream({ live, className = '', dim = false }: { live: boolean; className?: string; dim?: boolean }) {
  return (
    <div className={`stream relative overflow-hidden rounded-[14px] ${className}`}>
      <img
        src={live ? streamLiveSrc : streamSrc}
        alt="Leo's screen"
        draggable={false}
        className={`block aspect-video w-full object-cover ${dim ? 'opacity-75' : ''}`}
      />
    </div>
  )
}

function StreamCaption({ className = '' }: { className?: string }) {
  return (
    <div className={`flex h-5 items-center gap-2 text-[13px] leading-5 ${className}`}>
      <LiveDot />
      <span className="font-medium text-[var(--text)]">Leo's screen</span>
      <span className="text-[var(--text-3)]">Tidebound</span>
      <span className="mono ml-auto text-[var(--text-3)]">1080p60</span>
    </div>
  )
}

const label = 'font-medium! text-[13px]!'
const focus = 'focus-visible:ring-[var(--accent)]!'

function VoiceControls({ compact = false }: { compact?: boolean }) {
  const [noise, setNoise] = useState(true)
  return (
    // Clear glass: it bends the stream's light behind it. A faint dark tint keeps the icons legible.
    <GlassButtonGroup
      aria-label="Voice"
      material="clear"
      tint={0.18}
      className={`text-[var(--text)] ${label}`}
    >
      <GlassButtonGroupItem aria-label="Mute microphone" className={`w-9 px-0! ${focus}`}>
        <Icon icon={Mic01Icon} />
      </GlassButtonGroupItem>
      <GlassButtonGroupItem aria-label="Deafen" className={`w-9 px-0! ${focus}`}>
        <Icon icon={HeadphonesIcon} />
      </GlassButtonGroupItem>
      <GlassButtonGroupSeparator />
      <GlassButtonGroupItem
        aria-label="Noise filter"
        aria-pressed={noise}
        onClick={() => setNoise((on) => !on)}
        className={`${compact ? 'w-9 px-0!' : 'pr-3.5! pl-3!'} transition-colors duration-150 aria-pressed:bg-white/[0.14] aria-pressed:text-[var(--text)] not-aria-pressed:text-[var(--text-2)] ${focus}`}
      >
        <Icon icon={AiMicIcon} />
        {!compact && (
          <span className="flex gap-1.5">
            Noise filter <span>{noise ? 'On' : 'Off'}</span>
          </span>
        )}
      </GlassButtonGroupItem>
    </GlassButtonGroup>
  )
}

function Action({ children, pending, success }: { children: string; pending: string; success: string }) {
  return (
    <GlassActionButton
      material="tinted"
      className={`bg-[var(--accent)] text-[var(--bg)] ${label} ${focus}`}
      pendingLabel={pending}
      successLabel={success}
      icon={<NudgeArrow />}
      onAction={() => wait(900)}
    >
      {children}
    </GlassActionButton>
  )
}

const ShareScreen = () => (
  <Action pending="Starting" success="Sharing">
    Share screen
  </Action>
)
const JoinVoice = () => (
  <Action pending="Joining" success="Joined">
    Join voice
  </Action>
)

function Leave() {
  return (
    <GlassButton
      aria-label="Leave call"
      title="Leave call"
      material="clear"
      tint={0.18}
      className={`w-10 px-0! ${focus}`}
    >
      <HangUpIcon />
    </GlassButton>
  )
}

/** One row: voice, the screen's one action, then leave, each its own body 8 px or more apart. */
function Dock({ compact = false }: { compact?: boolean }) {
  return (
    <div role="toolbar" aria-label="Call" className={`flex items-center ${compact ? 'gap-2' : 'gap-3'}`}>
      <VoiceControls compact={compact} />
      <ShareScreen />
      <Leave />
    </div>
  )
}

/* ------------------------------------------------------------------------------------------------
 * Chat
 * ---------------------------------------------------------------------------------------------- */

function Reactions({ reactions }: { reactions: Reaction[] }) {
  return (
    <ul className="mt-1.5 flex gap-1.5">
      {reactions.map((r) => (
        <li
          key={r.emoji}
          aria-label={r.label}
          className={`reaction flex h-6 items-center gap-1 rounded-full px-2 text-[13px] leading-none ${r.fresh ? 'pop' : ''}`}
        >
          <span aria-hidden className="text-[12px]">
            {r.emoji}
          </span>
          <span aria-hidden className="text-[var(--text-2)] tabular-nums">
            {r.count}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Leo's screenshot: a crop of the stream, the lighthouse and the boat. */
function Shot({ compact = false }: { compact?: boolean }) {
  return (
    <div
      role="img"
      aria-label="Screenshot: the boat near the lighthouse"
      className={`shot mt-2 aspect-[16/10] rounded-[10px] ${compact ? 'w-[132px]' : 'w-[200px]'}`}
      style={{ backgroundImage: `url("${streamSrc}")` }}
    />
  )
}

function ChatLine({ m, compact }: { m: Message; compact: boolean }) {
  return (
    <li className={`flex gap-3 ${m.fresh ? 'arrive' : ''}`}>
      <span className="mt-0.5">
        <Face name={m.name} size={compact ? 24 : 28} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-2 text-[13px] leading-5">
          <span className="font-medium text-[var(--text)]">{m.name}</span>
          <time className="mono text-[var(--text-3)]">{m.time}</time>
        </p>
        <p className="text-[15px] leading-[22px] text-[var(--text-2)]">{m.body}</p>
        {m.image && <Shot compact={compact} />}
        {m.reactions && <Reactions reactions={m.reactions} />}
      </div>
    </li>
  )
}

function Messages({
  messages,
  compact = false,
  listRef,
}: {
  messages: Message[]
  compact?: boolean
  listRef?: RefObject<HTMLOListElement | null>
}) {
  return (
    <ol ref={listRef} className={`flex flex-col ${compact ? 'gap-3' : 'gap-4'}`}>
      {messages.map((m) => (
        <ChatLine key={`${m.name}-${m.body}`} m={m} compact={compact} />
      ))}
    </ol>
  )
}

/** The chat as it stands at this moment of the evening. */
function chatAt(room: Room, moment: Moment): Message[] {
  if (room.locked) return moviesChat
  if (!moment.arrived) return gameChat
  return [
    ...gameChat,
    {
      name: 'Leo',
      time: '21:42',
      body: 'made it to the lighthouse',
      image: true,
      fresh: true,
      reactions: moment.reacted
        ? [{ emoji: '🔥', count: 2, label: '2 people reacted with fire', fresh: true }]
        : undefined,
    },
  ]
}

/** Who is typing, on one quiet line that holds its height whether or not anyone is. */
function Typing({ who }: { who?: string }) {
  return (
    <p aria-live="polite" className="flex h-5 items-center gap-2 text-[13px] leading-5 text-[var(--text-3)]">
      {who && (
        <span key={who} className="typing flex items-center gap-2">
          <span aria-hidden className="dots flex gap-[3px]">
            <span />
            <span />
            <span />
          </span>
          {who} is typing…
        </span>
      )}
    </p>
  )
}

function Composer({ room }: { room: Room }) {
  if (room.locked) return <LockedNotice />
  return (
    <input
      aria-label={`Message ${room.name}`}
      placeholder={`Message ${room.name}`}
      className="composer h-10 w-full rounded-lg px-3 text-[15px] text-[var(--text)] outline-none placeholder:text-[var(--text-3)] focus:border-[var(--accent)]"
    />
  )
}

/** Where the composer would be: one calm line, the same height, so nothing jumps. */
function LockedNotice() {
  return (
    <p className="flex h-10 items-center justify-center gap-2 rounded-lg border border-[var(--line)] text-[13px] text-[var(--text-3)]">
      <Icon icon={SquareLock01Icon} size={14} />
      Only admins can write in this room
    </p>
  )
}

function RoomMenu() {
  return (
    <button
      type="button"
      aria-label="Room options"
      title="Room options"
      className="-mr-2 grid size-8 place-items-center rounded-lg text-[var(--text-2)] outline-none transition-colors duration-150 hover:bg-white/[0.06] hover:text-[var(--text)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
    >
      <Icon icon={MoreHorizontalIcon} />
    </button>
  )
}

/** Keeps a chat at its newest message as messages arrive. */
function useStickToEnd(dep: unknown) {
  const ref = useRef<HTMLDivElement>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the chat changes
  useLayoutEffect(() => {
    const el = ref.current
    if (el) el.scrollTop = el.scrollHeight
  }, [dep])
  return ref
}

function ChatPanel({ room, moment }: { room: Room; moment: Moment }) {
  const messages = chatAt(room, moment)
  const scroller = useStickToEnd(messages.length + (moment.reacted ? 1 : 0))
  return (
    <aside aria-label="Chat" className="panel flex min-h-0 flex-col rounded-[14px]">
      <header className="flex h-13 shrink-0 items-center justify-between border-b border-[var(--line)] px-4">
        <h2 className="text-[15px] font-medium">{room.name}</h2>
        <RoomMenu />
      </header>
      <div ref={scroller} className="no-scrollbar flex min-h-0 flex-1 flex-col overflow-auto p-4 pb-2">
        <div className="mt-auto mb-4 border-b border-[var(--line)] pb-4">
          <p className="text-[15px] font-medium">Start of {room.name}</p>
          <p className="mt-1 text-[13px] leading-5 text-[var(--text-2)]">
            {room.locked
              ? 'Schedules and picks. Voice is open to all.'
              : 'Messages stay here after the call ends.'}
          </p>
        </div>
        <Messages messages={messages} />
      </div>
      <div className="px-4 pb-4">
        <div className="mb-1.5">{!room.locked && <Typing who={moment.typing} />}</div>
        <Composer room={room} />
      </div>
    </aside>
  )
}

/* ------------------------------------------------------------------------------------------------
 * Light: the stream's colours on the canvas
 * ---------------------------------------------------------------------------------------------- */

const ambientFallback: Ambient = {
  tl: `rgb(${streamFallback})`,
  tr: `rgb(${streamFallback})`,
  bl: `rgb(${streamFallback})`,
  br: `rgb(${streamFallback})`,
  c: `rgb(${streamFallback})`,
}

/** `hsl(h s% l%)` or `rgb(r g b)` at an alpha. */
const alpha = (color: string, a: number) => color.replace(/\)$/, ` / ${a})`)

/**
 * The wash: the stream's own colours, sampled from its corners and centre, laid behind the
 * stage like a screen's light on a wall. At most 18 %, strongest under the stream, where the glass
 * controls sit and bend it. `box` places it: the stream's rectangle within the layer, in %.
 */
function Wash({
  ambient,
  box = { x: 10, y: 20, w: 60, h: 60 },
}: {
  ambient: Ambient
  box?: { x: number; y: number; w: number; h: number }
}) {
  const { x, y, w, h } = box
  const at = (fx: number, fy: number) => `${(x + w * fx).toFixed(1)}% ${(y + h * fy).toFixed(1)}%`
  return (
    <div
      aria-hidden
      className="wash pointer-events-none absolute inset-0"
      style={{
        background: [
          `radial-gradient(${w * 0.5}% ${h * 0.34}% at ${at(0.5, 1.1)}, ${alpha(ambient.c, 0.18)}, transparent 88%)`,
          `radial-gradient(${w * 0.45}% ${h * 0.4}% at ${at(0.12, 1.06)}, ${alpha(ambient.bl, 0.16)}, transparent 75%)`,
          `radial-gradient(${w * 0.45}% ${h * 0.4}% at ${at(0.88, 1.06)}, ${alpha(ambient.br, 0.16)}, transparent 75%)`,
          `radial-gradient(${w * 0.45}% ${h * 0.3}% at ${at(0.15, -0.04)}, ${alpha(ambient.tl, 0.12)}, transparent 75%)`,
          `radial-gradient(${w * 0.45}% ${h * 0.3}% at ${at(0.85, -0.04)}, ${alpha(ambient.tr, 0.12)}, transparent 75%)`,
        ].join(', '),
      }}
    />
  )
}

/* ------------------------------------------------------------------------------------------------
 * Screens
 * ---------------------------------------------------------------------------------------------- */

function TopBar() {
  return (
    <header className="relative col-span-2 flex items-center gap-2 px-4">
      <span className="text-[15px] font-medium">Friday crew</span>
      <span className="text-[13px] text-[var(--text-3)]">7 online</span>
    </header>
  )
}

/** The open channel: a 56 px bar, the rooms and stage, and the open room's chat (320). */
const channelGrid =
  'relative grid h-full min-w-0 flex-1 grid-cols-[minmax(0,1fr)_320px] grid-rows-[56px_minmax(0,1fr)] gap-x-3 pr-3 pb-3'

type ScreenProps = { ambient: Ambient; moment: Moment; live: boolean }

function DesktopCall({ ambient, moment, live }: ScreenProps) {
  const rooms = roomsFor(true, moment.noraIn)
  return (
    <div className={channelGrid}>
      <Wash ambient={ambient} box={{ x: 2, y: 27, w: 71, h: 60 }} />
      <TopBar />
      <div className="relative flex min-h-0 flex-col">
        <RoomStrip
          rooms={rooms}
          open="Game night"
          inVoice
          live={live}
          className="grid grid-cols-[2fr_1.2fr_1fr_0.9fr] gap-3"
        />
        <main
          aria-label="Stage"
          className="flex min-h-0 flex-1 flex-col items-center justify-end pt-4 pb-[17px] [container-type:size]"
        >
          <div className="flex flex-col gap-3" style={{ width: 'min(100cqw, (100cqh - 92px) * 16 / 9)' }}>
            <StreamCaption />
            <Stream live={live} />
            <div className="flex justify-center pt-1">
              <Dock />
            </div>
          </div>
        </main>
      </div>
      <ChatPanel room={rooms[0] as Room} moment={moment} />
    </div>
  )
}

/** Movies, opened: nobody in voice, its chat admin-only. Nothing is shared here, so no wash. */
function DesktopLocked({ moment, live }: ScreenProps) {
  const rooms = roomsFor(false, moment.noraIn)
  const movies = rooms[3] as Room
  return (
    <div className={channelGrid}>
      <TopBar />
      <div className="relative flex min-h-0 flex-col">
        <RoomStrip
          rooms={rooms}
          open="Movies"
          live={live}
          className="grid grid-cols-[2fr_1.2fr_1fr_0.9fr] gap-3"
        />
        <main
          aria-label="Stage"
          className="flex min-h-0 flex-1 flex-col items-center justify-center pt-3 pb-[17px]"
        >
          <div className="flex w-full max-w-[600px] flex-col gap-4">
            <EmptyScreen room={movies} />
            <div className="flex justify-center">
              <JoinVoice />
            </div>
          </div>
        </main>
      </div>
      <ChatPanel room={movies} moment={moment} />
    </div>
  )
}

function EmptyScreen({ room }: { room: Room }) {
  return (
    <div className="empty-screen grid aspect-video w-full place-items-center rounded-[14px]">
      <div className="flex flex-col items-center gap-3 px-6 text-center">
        <span
          aria-hidden
          className="empty-mark grid size-12 place-items-center rounded-full text-[var(--text-2)]"
        >
          <Icon icon={Film01Icon} size={20} />
        </span>
        <div className="flex flex-col items-center gap-1">
          <p className="text-[15px] font-medium">No one is in {room.name}</p>
          <p className="text-[13px] leading-5 text-[var(--text-2)]">
            Next up: Arrival, Friday at 21:00. Join voice to watch together.
          </p>
        </div>
      </div>
    </div>
  )
}

/** A person inline: face, name, and what they are doing (speaking is the ring). */
function PersonChip({ member }: { member: Member }) {
  return (
    <li className="flex items-center gap-2" aria-label={memberLabel(member)}>
      <Avatar member={member} size={28} badges={false} />
      <span
        className={`text-[13px] leading-5 ${member.speaking ? 'text-[var(--text)]' : 'text-[var(--text-2)]'}`}
      >
        {member.name}
      </span>
      {member.live && (
        <span aria-hidden className="flex items-center gap-1.5 text-[13px] leading-5 text-[var(--text-2)]">
          <span className="live-dot relative size-1.5" />
          Live
        </span>
      )}
      {member.muted && (
        <span aria-hidden className="flex text-[var(--text-3)]">
          <Icon icon={MicOff01Icon} size={14} />
        </span>
      )}
    </li>
  )
}

/**
 * Before joining, the plan is the screen: the live room large with its stream inside, the other
 * rooms as the same compact tiles the call folds them into. Join voice sits where the dock will be.
 */
function DesktopBefore({ ambient, moment, live }: ScreenProps) {
  const [game, ...rest] = roomsFor(false, moment.noraIn) as [Room, ...Room[]]
  return (
    <div className={channelGrid}>
      <Wash ambient={ambient} box={{ x: 4, y: 8, w: 68, h: 62 }} />
      <TopBar />
      <nav aria-label="Rooms" className="relative flex min-h-0 flex-col gap-3">
        <Tile level={2} className="min-h-0 flex-1 [container-type:size]">
          <div className="mx-auto flex flex-col" style={{ width: 'min(100cqw, (100cqh - 92px) * 16 / 9)' }}>
            <RoomHeader
              room={game}
              end={
                <span className="flex items-center gap-3">
                  <span>Leo's screen</span>
                  <span className="mono text-[var(--text-3)]">1080p60</span>
                </span>
              }
            />
            <Stream live={live} className="mt-4" />
            <div className="mt-3 flex h-11 shrink-0 items-center">
              <ul aria-label="In voice" className="flex items-center gap-6">
                {game.members.map((m) => (
                  <PersonChip key={m.name} member={m} />
                ))}
              </ul>
              <div className="ml-auto">
                <JoinVoice />
              </div>
            </div>
          </div>
        </Tile>
        <RoomStrip
          rooms={rest}
          nav={false}
          live={live}
          className="grid shrink-0 grid-cols-[1.2fr_1fr_0.9fr] gap-3"
        />
      </nav>
      <ChatPanel room={game} moment={moment} />
    </div>
  )
}

/**
 * Keeps a short chat at its newest messages without cutting one in half: after every change,
 * the oldest items are left out whole until the rest fit the box.
 */
function useFitLatest(dep: unknown) {
  const box = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLOListElement>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: refits when the chat changes
  useLayoutEffect(() => {
    const clip = box.current
    const items = list.current
    if (!clip || !items) return
    const children = Array.from(items.children) as HTMLElement[]
    for (const child of children) child.hidden = false
    const style = getComputedStyle(clip)
    const inner =
      clip.clientHeight - Number.parseFloat(style.paddingTop) - Number.parseFloat(style.paddingBottom)
    for (const child of children) {
      if (items.offsetHeight <= inner) break
      child.hidden = true
    }
  }, [dep])
  return { box, list }
}

function PhoneChat({ room, moment }: { room: Room; moment: Moment }) {
  const messages = chatAt(room, moment)
  const { box, list } = useFitLatest(messages.length + (moment.reacted ? 1 : 0))
  return (
    <aside aria-label="Chat" className="panel relative mx-4 mt-3 flex min-h-0 flex-1 flex-col rounded-[14px]">
      <div ref={box} className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden p-3 pb-1">
        <Messages messages={messages} compact listRef={list} />
      </div>
      <div className="px-3 pb-3">
        <div className="mb-1">{!room.locked && <Typing who={moment.typing} />}</div>
        <Composer room={room} />
      </div>
    </aside>
  )
}

/**
 * Phone: the dock folds into the channel's own mark, top left; tapping it opens the channel list.
 * The room strip scrolls sideways below it, each tile as wide as its people.
 */
function Phone({ ambient, view, moment, live }: ScreenProps & { view: View }) {
  const rooms = roomsFor(view === 'call', moment.noraIn)
  const room = (view === 'locked' ? rooms[3] : rooms[0]) as Room
  const empty = room.members.length === 0
  return (
    <div className="relative flex h-full flex-col">
      {!empty && <Wash ambient={ambient} box={{ x: 4, y: 24, w: 92, h: 26 }} />}
      <header className="relative flex h-14 shrink-0 items-center gap-3 px-4">
        <ChannelMark
          channel={channels[0] as (typeof channels)[number]}
          current
          tinted
          unread={channels.some((c) => c.unread)}
          label="Channels, another channel has unread messages"
        />
        <h1 className="text-[15px] font-medium">Friday crew</h1>
        <span className="text-[13px] text-[var(--text-3)]">7 online</span>
        <span className="ml-auto">
          <RoomMenu />
        </span>
      </header>
      <RoomStrip
        rooms={rooms}
        open={room.name}
        inVoice={view === 'call'}
        compact
        live={live}
        className="no-scrollbar relative flex shrink-0 snap-x scroll-px-4 gap-2 overflow-x-auto px-4 pt-1 pb-1 [&>section]:min-w-[120px] [&>section]:shrink-0 [&>section]:snap-start"
      />
      <main aria-label="Stage" className="relative flex flex-col gap-3 px-4 pt-3">
        {empty ? (
          <EmptyScreen room={room} />
        ) : (
          <>
            <Stream live={live} />
            <StreamCaption />
          </>
        )}
      </main>
      <PhoneChat room={room} moment={moment} />
      <div className="relative flex shrink-0 justify-center px-4 pt-3 pb-5">
        {view === 'call' ? <Dock compact /> : <JoinVoice />}
      </div>
    </div>
  )
}

export default function Concept() {
  const [params] = useSearchParams()
  const state = params.get('state')
  const view: View = state === 'before' || state === 'locked' ? state : 'call'
  const phone = usePhone()
  const reduced = useReducedMotion()
  const live = !reduced
  const ambient = useAmbient(streamSrc, ambientFallback)
  const moment = useTimeline()
  const root = useVoiceLevel()
  const props: ScreenProps = { ambient, moment, live }

  return (
    <div ref={root} className="r3b fixed inset-0 overflow-hidden">
      <div aria-hidden className="grain pointer-events-none absolute inset-0" />
      {phone ? (
        <Phone {...props} view={view} />
      ) : (
        <div className="relative flex h-full">
          {/* The first mark sits on the channel name's line, the avatar on the panels' last row. */}
          <ChannelDock
            inCallId={view === 'call' ? 'friday' : undefined}
            top={8}
            bottom={20}
            tinted
            avatar={avatarSrc('Alex')}
          />
          {view === 'before' ? (
            <DesktopBefore {...props} />
          ) : view === 'locked' ? (
            <DesktopLocked {...props} />
          ) : (
            <DesktopCall {...props} />
          )}
        </div>
      )}
    </div>
  )
}
