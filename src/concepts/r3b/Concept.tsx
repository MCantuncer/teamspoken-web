import '@fontsource-variable/geist/wght.css'
import '@fontsource-variable/geist-mono/wght.css'
import './r3b.css'
import {
  AiMicIcon,
  HeadphonesIcon,
  Mic01Icon,
  MicOff01Icon,
  MoreHorizontalIcon,
  SquareLock01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react'
import {
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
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
import { streamFallback, streamSrc } from './stream'

/**
 * Concept B, "Spatial, professional".
 *
 * The group is a floor plan: rooms are quiet hairline places, sized by what is happening in them,
 * with people standing inside. Before you join, the plan is the screen and the live room holds
 * its stream. Once you are in, the room you are in opens into the stage and the plan folds into
 * a strip above it, same rooms, same order, so you never lose where everyone is.
 *
 * Left of everything, the channel dock: the channels you have joined. The rest of the screen is
 * the open channel. Each room has its own chat and its own voice; an admin can turn a room's chat
 * off (Movies), and `?state=locked` opens that room with nobody in voice.
 *
 * Reduced motion: the speaking ring is a static on state, the wash holds its colour, panels
 * appear without animation; the action button's droplet stays because the user triggers it.
 */

type Member = { name: string; speaking?: boolean; live?: boolean; muted?: boolean; you?: boolean }
type Room = { name: string; members: Member[]; locked?: boolean }
type View = 'call' | 'before' | 'locked'

const maya: Member = { name: 'Maya', speaking: true }
const leo: Member = { name: 'Leo', live: true }
const sam: Member = { name: 'Sam', muted: true }
const alex: Member = { name: 'Alex', you: true }

function roomsFor(joined: boolean): Room[] {
  return [
    { name: 'Game night', members: joined ? [maya, leo, sam, alex] : [maya, leo, sam] },
    { name: 'Lounge', members: [{ name: 'Priya' }, { name: 'Jonas', muted: true }] },
    { name: 'Study', members: [{ name: 'Kai', muted: true }] },
    { name: 'Movies', members: [], locked: true },
  ]
}

type Message = { name: string; time: string; body: string }

const gameChat: Message[] = [
  { name: 'Sam', time: '21:38', body: 'anyone up for one more round?' },
  { name: 'Maya', time: '21:38', body: 'yes, after this map' },
  { name: 'Leo', time: '21:40', body: 'sharing now, tell me if it lags' },
  { name: 'Alex', time: '21:40', body: 'looks crisp here' },
  { name: 'Maya', time: '21:41', body: 'Leo, left side 👀' },
  { name: 'Leo', time: '21:41', body: 'got it' },
]

const moviesChat: Message[] = [
  { name: 'Maya', time: '18:02', body: 'Friday pick is Arrival. We start at 21:00.' },
  { name: 'Maya', time: '18:03', body: 'Suggestions go in Lounge, this room stays for the schedule.' },
]

function LockGlyph() {
  return (
    <span role="img" aria-label="Chat turned off by an admin" className="flex text-[var(--text-3)]">
      <Icon icon={SquareLock01Icon} size={14} />
    </span>
  )
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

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
      // Its own colour: the glass sets the button's text colour from its tone.
      stroke="var(--danger)"
      strokeWidth={(STROKE * 24) / 18}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3.5 15.3l2.6-.9c.6-.2 1-.8 1-1.4v-1.6c2.9-1 6.9-1 9.8 0V13c0 .6.4 1.2 1 1.4l2.6.9c.7.2 1.4-.2 1.5-.9l.3-1.8c.1-.6-.1-1.2-.6-1.6C18.7 7.7 5.3 7.7 2.4 11c-.5.4-.7 1-.6 1.6l.3 1.8c.1.7.8 1.1 1.4.9z" />
    </svg>
  )
}

/* ------------------------------------------------------------------------------------------------
 * Live signals: the stream's average colour (the wash) and the speaker's voice level (the ring).
 * ---------------------------------------------------------------------------------------------- */

/** The hue of an average colour as a light, moderately saturated tint: "r g b" for rgb(). */
function tint(r: number, g: number, b: number): string {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  if (max - min < 1) return '200 200 204'
  const d = max - min
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  h = (h * 60 + 360) % 360
  const sat = 0.55
  const light = 0.7
  const c = (1 - Math.abs(2 * light - 1)) * sat
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = light - c / 2
  const [r1, g1, b1] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x]
  return [r1, g1, b1].map((v) => Math.round((v + m) * 255)).join(' ')
}

/** Averages the stream frame. The real app reads a video frame once a second; the mock reads once. */
function useStreamTone(src: string): string {
  const [tone, setTone] = useState(streamFallback)
  useEffect(() => {
    let cancelled = false
    const image = new Image()
    image.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = 32
      canvas.height = 18
      const context = canvas.getContext('2d', { willReadFrequently: true })
      if (!context || cancelled) return
      try {
        context.drawImage(image, 0, 0, 32, 18)
        const { data } = context.getImageData(0, 0, 32, 18)
        let r = 0
        let g = 0
        let b = 0
        for (let i = 0; i < data.length; i += 4) {
          r += data[i] ?? 0
          g += data[i + 1] ?? 0
          b += data[i + 2] ?? 0
        }
        // The average of most frames is a dark grey. Keep its hue, set a fixed light tint, so
        // 8 % of it reads as light on the near-black canvas rather than vanishing.
        const n = data.length / 4
        setTone(tint(r / n, g / n, b / n))
      } catch {
        // A frame we may not read: keep the neutral fallback.
      }
    }
    image.src = src
    return () => {
      cancelled = true
    }
  }, [src])
  return tone
}

/** Writes the speaker's level to `--level` on the root, smoothed over about 80 ms. No re-renders. */
function useVoiceLevel() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let level = 0.8
    let target = 0.8
    let tick = 0
    const id = window.setInterval(() => {
      if (tick++ % 3 === 0) target = 0.35 + Math.random() * 0.65
      level += (target - level) * 0.5
      el.style.setProperty('--level', level.toFixed(3))
    }, 80)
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

/* ------------------------------------------------------------------------------------------------
 * People
 * ---------------------------------------------------------------------------------------------- */

function Avatar({ member, size = 32, badges = true }: { member: Member; size?: number; badges?: boolean }) {
  return (
    <span className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      {member.speaking && <span aria-hidden className="ring" />}
      <span
        className="grid size-full place-items-center rounded-full border border-[var(--line)] bg-white/[0.06] text-[13px] font-medium text-[var(--text-2)]"
        aria-hidden
      >
        {member.name[0]}
      </span>
      {badges && member.live && (
        <span
          aria-hidden
          className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full bg-[var(--accent)] shadow-[0_0_0_2px_var(--tile)]"
        />
      )}
      {badges && member.muted && (
        <span
          aria-hidden
          className="absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full bg-[var(--tile)] text-[var(--text-3)]"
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

/** A person standing in a room: face, then name. */
function Person({ member, size = 32 }: { member: Member; size?: number }) {
  const state = stateOf(member)
  return (
    <li
      className="flex w-14 flex-col items-center gap-2"
      aria-label={`${member.name}${member.you ? ' (you)' : ''}${state ? `, ${state}` : ''}`}
    >
      <Avatar member={member} size={size} />
      <span
        className={`max-w-full truncate text-[13px] leading-5 ${member.speaking ? 'text-[var(--text)]' : 'text-[var(--text-2)]'}`}
      >
        {member.name}
      </span>
    </li>
  )
}

function LiveDot({ label = 'Live' }: { label?: string }) {
  return <span role="img" aria-label={label} className="size-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
}

/* ------------------------------------------------------------------------------------------------
 * Rooms: the floor plan, at full size (before joining) or folded into a strip (in a call)
 * ---------------------------------------------------------------------------------------------- */

function RoomHeader({ room, here, end }: { room: Room; here?: boolean; end?: ReactNode }) {
  const live = room.members.some((m) => m.live)
  return (
    <header className="flex h-5 items-center gap-2 text-[13px] leading-5">
      <span className="truncate font-medium text-[var(--text)]">{room.name}</span>
      {room.members.length > 0 && (
        <span className="text-[var(--text-3)] tabular-nums">{room.members.length}</span>
      )}
      {live && <LiveDot label="Live in this room" />}
      <span className="ml-auto shrink-0 text-[var(--text-2)]">
        {here ? "You're here" : (end ?? (room.locked && <LockGlyph />))}
      </span>
    </header>
  )
}

function tileStyle(here: boolean): CSSProperties {
  return { '--tile': here ? 'var(--raised)' : 'var(--surface)' } as CSSProperties
}

function Tile({
  here = false,
  className = '',
  children,
}: {
  here?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <section
      style={tileStyle(here)}
      className={`min-w-0 rounded-[14px] border bg-[var(--tile)] p-4 ${here ? 'border-white/[0.12]' : 'border-[var(--line)]'} ${className}`}
    >
      {children}
    </section>
  )
}

function Empty() {
  return <p className="text-[13px] leading-5 text-[var(--text-3)]">No one here</p>
}

/** In a call: the plan folds into one row of rooms above the stage. */
function RoomStrip({
  rooms,
  open,
  inVoice = false,
  nav = true,
  className = '',
}: {
  rooms: Room[]
  /** The room whose chat and stage are open: a raised tile. */
  open?: string
  /** Whether you are in the open room's voice. */
  inVoice?: boolean
  nav?: boolean
  className?: string
}) {
  const Wrap = nav ? 'nav' : 'div'
  return (
    <Wrap aria-label={nav ? 'Rooms' : undefined} className={className}>
      {rooms.map((room) => {
        const current = room.name === open
        const here = current && inVoice
        return (
          <Tile key={room.name} here={current} className={current ? 'shrink-0' : ''}>
            <RoomHeader room={room} here={here} />
            <div className="mt-3 flex h-[58px] items-end">
              {room.members.length ? (
                // -ml-3: the first face, not its 56 px name slot, lines up with the room's name.
                <ul className="-ml-3 flex gap-2">
                  {room.members.map((m) => (
                    <Person key={m.name} member={m} />
                  ))}
                </ul>
              ) : (
                <div className="flex h-8 items-center self-start">
                  <Empty />
                </div>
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

function Stream({ className = '', style }: { className?: string; style?: CSSProperties }) {
  return (
    <img
      src={streamSrc}
      alt="Leo's screen"
      draggable={false}
      className={`block aspect-video w-full rounded-[14px] bg-[var(--surface)] object-cover ${className}`}
      style={style}
    />
  )
}

function StreamCaption({ className = '' }: { className?: string }) {
  return (
    <div className={`flex h-5 items-center gap-2 text-[13px] leading-5 ${className}`}>
      <LiveDot />
      <span className="font-medium text-[var(--text)]">Leo's screen</span>
      <span className="mono ml-auto text-[var(--text-3)]">1080p60</span>
    </div>
  )
}

const label = 'font-medium! text-[13px]!'
const focus = 'focus-visible:ring-[var(--accent)]!'

function VoiceControls({ compact = false }: { compact?: boolean }) {
  const [noise, setNoise] = useState(true)
  return (
    <GlassButtonGroup
      aria-label="Voice"
      material="tinted"
      className={`bg-[#1f1f23] text-[var(--text)] ${label}`}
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
        // On is a filled well with full-strength text; off is the bare item in secondary text.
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

function ShareScreen() {
  return (
    <GlassActionButton
      material="tinted"
      className={`bg-[var(--accent)] text-[var(--bg)] ${label} ${focus}`}
      pendingLabel="Starting"
      successLabel="Sharing"
      onAction={() => wait(900)}
    >
      Share screen
    </GlassActionButton>
  )
}

function JoinVoice() {
  return (
    <GlassActionButton
      material="tinted"
      className={`bg-[var(--accent)] text-[var(--bg)] ${label} ${focus}`}
      pendingLabel="Joining"
      successLabel="Joined"
      onAction={() => wait(900)}
    >
      Join voice
    </GlassActionButton>
  )
}

function Leave() {
  return (
    <GlassButton aria-label="Leave call" title="Leave call" className={`w-10 px-0! ${focus}`}>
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
    <ol ref={listRef} className={`flex flex-col ${compact ? 'gap-2.5' : 'gap-4'}`}>
      {messages.map((m) => (
        <li key={`${m.name}-${m.body}`} className="flex gap-3">
          <span
            aria-hidden
            className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border border-[var(--line)] bg-white/[0.06] text-[13px] leading-none font-medium text-[var(--text-2)]"
          >
            {m.name[0]}
          </span>
          <div className="min-w-0">
            <p className="flex items-baseline gap-2 text-[13px] leading-5">
              <span className="font-medium text-[var(--text)]">{m.name}</span>
              <time className="mono text-[var(--text-3)]">{m.time}</time>
            </p>
            <p className="text-[15px] leading-[22px] text-[var(--text-2)]">{m.body}</p>
          </div>
        </li>
      ))}
    </ol>
  )
}

function Composer({ room }: { room: Room }) {
  if (room.locked) return <LockedNotice />
  return (
    <input
      aria-label={`Message ${room.name}`}
      placeholder={`Message ${room.name}`}
      className="h-10 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-[15px] text-[var(--text)] outline-none placeholder:text-[var(--text-3)] focus:border-[var(--accent)]"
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

/** The room's menu (admins turn chat off here). A plain icon button: the panel is flat. */
function RoomMenu() {
  return (
    <button
      type="button"
      aria-label="Room options"
      title="Room options"
      className="-mr-2 grid size-8 place-items-center rounded-lg text-[var(--text-2)] outline-none transition-colors duration-150 hover:bg-[var(--raised)] hover:text-[var(--text)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
    >
      <Icon icon={MoreHorizontalIcon} />
    </button>
  )
}

const messagesOf = (room: Room) => (room.locked ? moviesChat : gameChat)

function ChatPanel({ room }: { room: Room }) {
  // A chat opens at its newest message.
  const scroller = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = scroller.current
    if (el) el.scrollTop = el.scrollHeight
  }, [])
  return (
    <aside
      aria-label="Chat"
      className="flex min-h-0 flex-col rounded-[14px] border border-[var(--line)] bg-[var(--surface)]"
    >
      <header className="flex h-13 shrink-0 items-center justify-between border-b border-[var(--line)] px-4">
        <h2 className="text-[15px] font-medium">{room.name}</h2>
        <RoomMenu />
      </header>
      <div ref={scroller} className="flex min-h-0 flex-1 flex-col overflow-auto p-4">
        {/* mt-auto, not justify-end: the history sits on the composer and still scrolls up. */}
        <div className="mt-auto border-b border-[var(--line)] pb-4 mb-4">
          <p className="text-[15px] font-medium">Start of {room.name}</p>
          <p className="mt-1 text-[13px] leading-5 text-[var(--text-2)]">
            {room.locked
              ? 'Schedules and picks. Voice is open to all.'
              : 'Messages stay here after the call ends.'}
          </p>
        </div>
        <Messages messages={messagesOf(room)} />
      </div>
      <div className="p-4 pt-0">
        <Composer room={room} />
      </div>
    </aside>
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

function Wash({ tone, at = '50% 55%' }: { tone: string; at?: string }) {
  return (
    <div
      aria-hidden
      className="wash pointer-events-none absolute inset-0"
      style={{
        background: `radial-gradient(90% 90% at ${at}, rgb(${tone} / 0.08), rgb(${tone} / 0.04) 45%, transparent 85%)`,
      }}
    />
  )
}

/** The open channel: a 48 px bar, the rooms and stage, and the open room's chat (320). */
const channelGrid =
  'relative grid h-full min-w-0 flex-1 grid-cols-[minmax(0,1fr)_320px] grid-rows-[56px_minmax(0,1fr)] gap-x-3 pr-3 pb-3'

function DesktopCall({ tone }: { tone: string }) {
  const rooms = roomsFor(true)
  return (
    <div className={channelGrid}>
      <Wash tone={tone} at="40% 62%" />
      <TopBar />
      <div className="relative flex min-h-0 flex-col">
        <RoomStrip
          rooms={rooms}
          open="Game night"
          inVoice
          className="grid grid-cols-[1.55fr_1fr_1fr_1fr] gap-3"
        />
        {/* Bottom-aligned: the dock sits on the chat composer's line (panel border + 16 px). */}
        <main
          aria-label="Stage"
          className="flex min-h-0 flex-1 flex-col items-center justify-end pt-3 pb-[17px] [container-type:size]"
        >
          <div className="flex flex-col gap-3" style={{ width: 'min(100cqw, (100cqh - 88px) * 16 / 9)' }}>
            <StreamCaption />
            <Stream />
            <div className="flex justify-center">
              <Dock />
            </div>
          </div>
        </main>
      </div>
      <ChatPanel room={rooms[0] as Room} />
    </div>
  )
}

/**
 * Movies, opened: nobody in voice, so the stage keeps its shape, empty, with Join voice where the
 * dock will be. Its chat is admin-only. Nothing is shared, so there is no wash.
 */
function DesktopLocked() {
  const rooms = roomsFor(false)
  const movies = rooms[3] as Room
  return (
    <div className={channelGrid}>
      <TopBar />
      <div className="relative flex min-h-0 flex-col">
        <RoomStrip rooms={rooms} open="Movies" className="grid grid-cols-4 gap-3" />
        <main
          aria-label="Stage"
          className="flex min-h-0 flex-1 flex-col items-center justify-center pt-3 pb-[17px]"
        >
          <div className="flex w-full max-w-[480px] flex-col gap-4">
            <EmptyScreen room={movies} />
            <div className="flex justify-center">
              <JoinVoice />
            </div>
          </div>
        </main>
      </div>
      <ChatPanel room={movies} />
    </div>
  )
}

function EmptyScreen({ room }: { room: Room }) {
  return (
    <div className="grid aspect-video w-full place-items-center rounded-[14px] border border-[var(--line)] bg-[var(--surface)]/60">
      <div className="flex flex-col items-center gap-1 px-6 text-center">
        <p className="text-[15px] font-medium">No one is in {room.name}</p>
        <p className="text-[13px] leading-5 text-[var(--text-2)]">Join voice to watch together.</p>
      </div>
    </div>
  )
}

/** A person inline: face, name, and what they are doing as a glyph (speaking is the ring). */
function PersonChip({ member }: { member: Member }) {
  const state = stateOf(member)
  return (
    <li className="flex items-center gap-2" aria-label={`${member.name}${state ? `, ${state}` : ''}`}>
      <Avatar member={member} size={24} badges={false} />
      <span
        className={`text-[13px] leading-5 ${member.speaking ? 'text-[var(--text)]' : 'text-[var(--text-2)]'}`}
      >
        {member.name}
      </span>
      {member.live && (
        <span aria-hidden className="flex items-center gap-1.5 text-[13px] leading-5 text-[var(--text-2)]">
          <span className="size-1.5 rounded-full bg-[var(--accent)]" />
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
 * rooms as the same compact tiles the call folds them into. The room's people and Join voice share
 * one row under the stream, the button's end on the stream's right edge: where the dock will be.
 */
function DesktopBefore({ tone }: { tone: string }) {
  const [game, ...rest] = roomsFor(false) as [Room, ...Room[]]
  return (
    <div className={channelGrid}>
      <Wash tone={tone} at="38% 40%" />
      <TopBar />
      <nav aria-label="Rooms" className="relative flex min-h-0 flex-col gap-3">
        <Tile className="min-h-0 flex-1 [container-type:size]">
          {/* Header, stream and row share one width: the stream's, at 16:9, as tall as the tile allows. */}
          <div className="mx-auto flex flex-col" style={{ width: 'min(100cqw, (100cqh - 88px) * 16 / 9)' }}>
            <RoomHeader
              room={game}
              end={
                <span className="flex items-center gap-3">
                  <span>Leo's screen</span>
                  <span className="mono text-[var(--text-3)]">1080p60</span>
                </span>
              }
            />
            <Stream className="mt-4" />
            <div className="mt-3 flex h-10 shrink-0 items-center">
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
        <RoomStrip rooms={rest} nav={false} className="grid shrink-0 grid-cols-3 gap-3" />
      </nav>
      <ChatPanel room={game} />
    </div>
  )
}

function PhoneMessages({ messages }: { messages: Message[] }) {
  const box = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLOListElement>(null)
  useFitFromEnd(box, list)
  return (
    <div ref={box} className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden p-3">
      <Messages messages={messages} compact listRef={list} />
    </div>
  )
}

/**
 * Phone: the dock folds into the channel's own mark, top left; tapping it opens the channel list.
 * Its dot says another channel has unread messages. The room strip scrolls sideways below it.
 */
function Phone({ tone, view }: { tone: string; view: View }) {
  const rooms = roomsFor(view === 'call')
  const room = (view === 'locked' ? rooms[3] : rooms[0]) as Room
  const empty = room.members.length === 0
  return (
    <div className="relative flex h-full flex-col">
      {!empty && <Wash tone={tone} at="50% 30%" />}
      <header className="relative flex h-14 shrink-0 items-center gap-3 px-4">
        <ChannelMark
          channel={channels[0] as (typeof channels)[number]}
          current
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
        className="no-scrollbar relative flex shrink-0 snap-x scroll-px-4 gap-2 overflow-x-auto px-4 pt-1 [&>section]:snap-start [&>section:first-child]:w-[264px] [&>section]:w-[152px] [&>section]:shrink-0 [&>section]:p-3"
      />
      <main aria-label="Stage" className="relative flex flex-col gap-3 px-4 pt-3">
        {empty ? (
          <EmptyScreen room={room} />
        ) : (
          <>
            <Stream />
            <StreamCaption />
          </>
        )}
      </main>
      <aside
        aria-label="Chat"
        className="relative mx-4 mt-3 flex min-h-0 flex-1 flex-col rounded-[14px] border border-[var(--line)] bg-[var(--surface)]"
      >
        <PhoneMessages messages={messagesOf(room)} />
        <div className="p-3 pt-0">
          <Composer room={room} />
        </div>
      </aside>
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
  const tone = useStreamTone(streamSrc)
  const root = useVoiceLevel()

  return (
    <div ref={root} className="r3b fixed inset-0 overflow-hidden">
      {phone ? (
        <Phone tone={tone} view={view} />
      ) : (
        <div className="flex h-full">
          {/* The first mark sits on the channel name's line, the avatar on the panels' last row. */}
          <ChannelDock inCallId={view === 'call' ? 'friday' : undefined} top={8} bottom={20} />
          {view === 'before' ? (
            <DesktopBefore tone={tone} />
          ) : view === 'locked' ? (
            <DesktopLocked />
          ) : (
            <DesktopCall tone={tone} />
          )}
        </div>
      )}
    </div>
  )
}
