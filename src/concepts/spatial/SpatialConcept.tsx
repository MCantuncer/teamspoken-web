import '@fontsource-variable/bricolage-grotesque/standard.css'
import './spatial.css'
import {
  CallEnd01Icon,
  Cancel01Icon,
  ComputerScreenShareIcon,
  FullScreenIcon,
  HeadphonesIcon,
  Mic01Icon,
  MicOff01Icon,
  PlusSignIcon,
  SentIcon,
  Settings01Icon,
  UserAdd01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { CSSProperties } from 'react'
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem } from '@/components/liquid-glass'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import {
  activeRoom,
  type ConceptRoom,
  group,
  initial,
  me,
  messages,
  person,
  rooms,
  stream,
  type VoiceState,
} from '../shared/data'
import { streamSrc } from '../shared/streamArt'

/**
 * Concept 2, "Spatial rooms": the group is a night sky of rooms. Each room is an orb of light with
 * its people inside; a room someone speaks in ripples. You move by dropping yourself into an orb,
 * and the stream and the chat open as sheets laid over the canvas.
 */

type Orb = {
  room: ConceptRoom
  /** Centre, in % of the canvas. */
  x: number
  y: number
  size: number
  /** Centre on a phone, in % of the canvas. */
  phone: [number, number]
  hue: [string, string]
}

const orbs: Orb[] = [
  { room: rooms[0] as ConceptRoom, x: 38, y: 53, size: 410, phone: [50, 37], hue: ['#ff6a88', '#ffb36b'] },
  { room: rooms[1] as ConceptRoom, x: 80, y: 29, size: 236, phone: [27, 66], hue: ['#2fe3d0', '#3a7bff'] },
  { room: rooms[2] as ConceptRoom, x: 81, y: 71, size: 188, phone: [74, 67], hue: ['#b6f36b', '#22b59a'] },
  { room: rooms[3] as ConceptRoom, x: 53, y: 15, size: 120, phone: [84, 51], hue: ['#b9a6ff', '#6f5cff'] },
]

export default function SpatialConcept() {
  return (
    <div className="spatial-root dark">
      <div className="relative grid h-dvh grid-cols-[minmax(0,1fr)_532px] max-lg:grid-cols-1">
        <Canvas />
        <Sheets />
      </div>
    </div>
  )
}

function Canvas() {
  return (
    <section aria-label="Rooms" className="spatial-canvas relative min-h-0 overflow-hidden">
      <header className="absolute top-7 left-8 z-10">
        <h1 className="text-[30px] leading-none max-md:text-[24px] font-[750] tracking-[-0.03em] [font-variation-settings:'wdth'_92]">
          {group.name}
        </h1>
        <p className="mt-2 text-[13px] text-white/50">
          {group.members} friends · <span className="text-[#7ff5e3]">7 online</span> · 3 rooms awake
        </p>
      </header>

      <div aria-hidden className="spatial-grain" />
      <ul className="absolute inset-0">
        {orbs.map((orb) => (
          <RoomOrb key={orb.room.id} orb={orb} />
        ))}
        <li className="absolute max-md:hidden" style={{ left: '11%', top: '24%' }}>
          <button type="button" className="spatial-ghost" aria-label="New room">
            <HugeiconsIcon icon={PlusSignIcon} className="size-5" />
          </button>
        </li>
      </ul>

      <GlassButton
        className="absolute top-7 right-8 z-10 max-md:right-4"
        icon={<HugeiconsIcon icon={UserAdd01Icon} />}
        iconPosition="start"
      >
        Invite
      </GlassButton>

      <PhoneSheets />
      <YouPuck />
    </section>
  )
}

function RoomOrb({ orb }: { orb: Orb }) {
  const { room } = orb
  const here = room.voice.some((v) => v.personId === me.id)
  const speaking = room.voice.some((v) => v.speaking)
  const empty = room.voice.length === 0
  const style = {
    '--x': `${orb.x}%`,
    '--y': `${orb.y}%`,
    '--px': `${orb.phone[0]}%`,
    '--py': `${orb.phone[1]}%`,
    width: orb.size,
    height: orb.size,
    '--orb-a': orb.hue[0],
    '--orb-b': orb.hue[1],
  } as CSSProperties

  return (
    <li
      className="spatial-orb"
      data-speaking={speaking || undefined}
      data-here={here || undefined}
      data-empty={empty || undefined}
      style={style}
      aria-label={`${room.name}, ${room.voice.length} in voice`}
    >
      {speaking && (
        <span aria-hidden className="spatial-orb-ripples">
          <span className="spatial-ring" />
          <span className="spatial-ring" />
          <span className="spatial-ring" />
        </span>
      )}
      <span aria-hidden className="spatial-orb-glow" />
      <span aria-hidden className="spatial-orb-body" />

      <span className="spatial-orb-title">
        <span className="font-[680]">{room.name}</span>
        {!empty && <span className="text-white/55 tabular-nums">{room.voice.length}</span>}
        {here && <span className="spatial-here">you’re here</span>}
      </span>

      {empty ? (
        <span className="absolute inset-0 grid place-items-center text-center text-[12px] leading-tight text-white/50">
          {room.topic}
          <br />
          <span className="text-white/35">drop to join</span>
        </span>
      ) : (
        <People orb={orb} />
      )}
    </li>
  )
}

function People({ orb }: { orb: Orb }) {
  const { voice } = orb.room
  const big = orb.size > 300
  const radius = big ? orb.size * 0.3 : voice.length > 1 ? orb.size * 0.2 : 0
  const live = voice.find((v) => v.sharing)
  return (
    <>
      {live && big && (
        <span
          className="spatial-thumb"
          role="img"
          aria-label={`${person(live.personId).name} is sharing their screen`}
        >
          <img src={streamSrc} alt="" />
          <span className="spatial-live">LIVE</span>
        </span>
      )}
      {voice.map((v, index) => {
        // Seats round the circle, starting at the top; a lone person sits in the middle.
        const angle = -Math.PI / 2 + (index / voice.length) * Math.PI * 2 + (big ? 0 : Math.PI / 2)
        const x = Math.cos(angle) * radius
        const y = Math.sin(angle) * radius
        return <Seat key={v.personId} state={v} x={x} y={y} size={big ? 64 : 50} />
      })}
    </>
  )
}

function Seat({ state, x, y, size }: { state: VoiceState; x: number; y: number; size: number }) {
  const who = person(state.personId)
  const isMe = who.id === me.id
  const showVolume = who.id === 'elif'
  return (
    <span
      className="spatial-seat"
      data-speaking={state.speaking || undefined}
      style={{ translate: `${x}px ${y}px`, '--seat': who.color, '--size': `${size}px` } as CSSProperties}
    >
      {state.speaking && (
        <span aria-hidden className="spatial-seat-ripples">
          <span className="spatial-seat-ring" />
          <span className="spatial-seat-ring" />
        </span>
      )}
      {showVolume && <VolumeArc value={state.volume} size={size} />}
      <span className="spatial-seat-disc" style={{ fontSize: size * 0.38 }}>
        {initial(who.name)}
        {state.muted && (
          <span className="spatial-seat-badge bg-[#ff5470]">
            <HugeiconsIcon icon={MicOff01Icon} className="size-3" />
          </span>
        )}
        {state.sharing && (
          <span className="spatial-seat-badge bg-[#ff6a88]">
            <HugeiconsIcon icon={ComputerScreenShareIcon} className="size-3" />
          </span>
        )}
      </span>
      <span className="spatial-seat-name">
        {who.name}
        {isMe && <span className="text-white/45"> (you)</span>}
        {showVolume && <span className="ml-1 text-[#7ff5e3] tabular-nums">{state.volume}%</span>}
      </span>
    </span>
  )
}

/** Per-person volume as a dial round the face: drag round the ring to turn someone up or down. */
function VolumeArc({ value, size }: { value: number; size: number }) {
  const box = size + 22
  const r = box / 2 - 3
  const circumference = 2 * Math.PI * r
  return (
    <svg
      className="spatial-dial"
      width={box}
      height={box}
      viewBox={`0 0 ${box} ${box}`}
      role="img"
      aria-label={`Volume ${value}%`}
    >
      <circle cx={box / 2} cy={box / 2} r={r} fill="none" stroke="rgb(255 255 255 / 0.14)" strokeWidth="3" />
      <circle
        cx={box / 2}
        cy={box / 2}
        r={r}
        fill="none"
        stroke="#7ff5e3"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={`${(circumference * value) / 100} ${circumference}`}
        transform={`rotate(-90 ${box / 2} ${box / 2})`}
      />
      <circle
        cx={box / 2 + r * Math.cos(-Math.PI / 2 + (value / 100) * Math.PI * 2)}
        cy={box / 2 + r * Math.sin(-Math.PI / 2 + (value / 100) * Math.PI * 2)}
        r="6"
        fill="#fff"
      />
    </svg>
  )
}

function YouPuck() {
  return (
    <div className="absolute bottom-6 left-8 z-10 flex items-center gap-3 max-md:right-4 max-md:left-4 max-md:justify-center">
      <div className="spatial-you flex max-md:hidden h-14 items-center gap-3 rounded-full pr-5 pl-1.5">
        <span
          className="grid size-11 place-items-center rounded-full text-[17px] font-bold text-white"
          style={{ background: me.color }}
        >
          {initial(me.name)}
        </span>
        <span className="leading-tight">
          <span className="block text-[14px] font-[650]">{me.name}</span>
          <span className="block text-[12px] text-[#7ff5e3]">In {activeRoom.name}</span>
        </span>
      </div>
      <GlassButtonGroup aria-label="Your audio" material="clear" size="lg">
        <GlassButtonGroupItem aria-label="Mute" aria-pressed={false}>
          <HugeiconsIcon icon={Mic01Icon} />
        </GlassButtonGroupItem>
        <GlassButtonGroupItem aria-label="Deafen" aria-pressed={false}>
          <HugeiconsIcon icon={HeadphonesIcon} />
        </GlassButtonGroupItem>
        <GlassButtonGroupItem aria-label="Share screen">
          <HugeiconsIcon icon={ComputerScreenShareIcon} />
        </GlassButtonGroupItem>
        <GlassButtonGroupItem aria-label="Settings">
          <HugeiconsIcon icon={Settings01Icon} />
        </GlassButtonGroupItem>
      </GlassButtonGroup>
      <GlassButton
        size="lg"
        aria-label="Leave"
        material="tinted"
        className="w-12 !px-0 bg-[#ff5470] text-white"
        icon={<HugeiconsIcon icon={CallEnd01Icon} />}
      />
      <p className="ml-3 max-w-72 text-[12px] leading-snug text-white/40 max-xl:hidden">
        Drag your face into any orb to move rooms. Double-click an orb to just look in.
      </p>
    </div>
  )
}

/** Phone: the stream and chat wait as a small stack of sheets above your controls; tap to lift them. */
function PhoneSheets() {
  const sharer = person(stream.personId)
  const last = messages[messages.length - 1]
  return (
    <div className="absolute right-4 bottom-[92px] left-4 z-10 md:hidden">
      <div aria-hidden className="spatial-sheet absolute inset-x-4 -top-2.5 h-10 opacity-70" />
      <button
        type="button"
        className="spatial-sheet spatial-sheet-front relative flex w-full items-center gap-3 p-2.5 text-left"
      >
        <span className="relative w-[112px] shrink-0 overflow-hidden rounded-[14px]">
          <img src={streamSrc} alt="" className="block aspect-video w-full object-cover" />
          <span className="spatial-live absolute top-1.5 left-1.5">LIVE</span>
        </span>
        <span className="min-w-0 leading-tight">
          <span className="block text-[14px] font-[650]">{sharer.name}’s screen</span>
          <span className="block truncate text-[12px] text-white/50">{stream.title}</span>
          {last && (
            <span className="mt-1.5 block truncate text-[12.5px] text-white/75">
              <span className="font-[650] text-[#7ff5e3]">{person(last.personId).name}</span> {last.body}
            </span>
          )}
        </span>
      </button>
    </div>
  )
}

function Sheets() {
  const sharer = person(stream.personId)
  let previous: string | undefined
  return (
    <div className="spatial-sheets relative min-h-0 py-5 pr-5 max-lg:hidden">
      {/* Back sheet: the room's chat. */}
      <aside
        aria-label="Chat"
        className="spatial-sheet absolute top-[300px] right-5 bottom-5 left-3 grid grid-rows-[auto_minmax(0,1fr)_auto] pt-[68px]"
      >
        <p className="flex items-center justify-between px-6 pt-4 text-[12px] text-white/45">
          <span>
            Chat in <span className="font-[650] text-white/80">{activeRoom.name}</span>
          </span>
          <span>2 new</span>
        </p>
        <ol className="flex min-h-0 flex-col justify-end gap-0.5 overflow-hidden px-6 pb-2">
          {messages.slice(4).map((message) => {
            const who = person(message.personId)
            const continued = previous === message.personId
            previous = message.personId
            const mine = who.id === me.id
            return (
              <li
                key={message.id}
                className={`flex gap-3 ${continued ? '' : 'mt-3'} ${mine ? 'flex-row-reverse' : ''}`}
              >
                <span
                  aria-hidden
                  className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white ${continued ? 'invisible' : ''}`}
                  style={{ background: who.color }}
                >
                  {initial(who.name)}
                </span>
                <span className={`spatial-bubble ${mine ? 'spatial-bubble-mine' : ''}`}>
                  {!continued && !mine && (
                    <span className="block text-[11.5px] font-[650] text-white/55">{who.name}</span>
                  )}
                  {message.body}
                </span>
              </li>
            )
          })}
        </ol>
        <form className="flex items-center gap-2 px-4 pt-2 pb-4" onSubmit={(event) => event.preventDefault()}>
          <GlassInput
            aria-label={`Message ${activeRoom.name}`}
            placeholder={`Say something in ${activeRoom.name}`}
            className="min-w-0 flex-1"
            clearable={false}
          />
          <GlassButton
            type="submit"
            aria-label="Send"
            material="tinted"
            className="w-10 !px-0 bg-[#7ff5e3] text-[#06221e]"
            icon={<HugeiconsIcon icon={SentIcon} />}
          />
        </form>
      </aside>

      {/* Front sheet: the stream, laid over the chat. */}
      <section
        aria-label={`${sharer.name}’s screen`}
        className="spatial-sheet spatial-sheet-front relative z-10 p-3"
      >
        <header className="flex h-12 items-center gap-3 pr-1 pl-2">
          <span
            className="grid size-8 place-items-center rounded-full text-[13px] font-bold text-white"
            style={{ background: sharer.color }}
          >
            {initial(sharer.name)}
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block text-[14px] font-[650]">
              {sharer.name}’s screen <span className="spatial-live ml-1 align-middle">LIVE</span>
            </span>
            <span className="block text-[12px] text-white/50">
              {stream.title} · {stream.detail} · 3 watching
            </span>
          </span>
          <GlassButton
            aria-label="Full screen"
            className="w-10 !px-0"
            icon={<HugeiconsIcon icon={FullScreenIcon} />}
          />
          <GlassButton
            aria-label="Close stream"
            className="w-10 !px-0"
            icon={<HugeiconsIcon icon={Cancel01Icon} />}
          />
        </header>
        <div className="mt-2 overflow-hidden rounded-[18px]">
          <img
            src={streamSrc}
            alt={`${sharer.name}’s screen: ${stream.title}`}
            className="block aspect-video w-full object-cover"
          />
        </div>
      </section>
    </div>
  )
}
