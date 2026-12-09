import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/instrument-serif/400-italic.css'
import './stage.css'
import {
  CallEnd01Icon,
  ComputerScreenShareIcon,
  FullScreenIcon,
  HeadphonesIcon,
  Mic01Icon,
  MicOff01Icon,
  PictureInPictureOnIcon,
  SentIcon,
  Settings01Icon,
  UserAdd01Icon,
  Video01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { CSSProperties } from 'react'
import { useState } from 'react'
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassTabs } from '@/components/liquid-glass'
import { RangeSlider } from '@/components/liquid-glass/controls/RangeSlider'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import {
  activeRoom,
  type ConceptRoom,
  group,
  initial,
  me,
  messages,
  type Person,
  person,
  rooms,
  stream,
  type VoiceState,
} from '../shared/data'
import { streamPalette, streamSrc } from '../shared/streamArt'
import { useAmbient } from '../shared/useAmbient'

/**
 * Concept 1, "Stage": the screen share is the film, the room is the cinema. Light from the stream
 * spills into the dark around it like a TV's bias lighting, and every glass control bends that light.
 */
export default function StageConcept() {
  const ambient = useAmbient(streamSrc, {
    tl: '#4b1d9e',
    tr: '#6b2bd1',
    bl: streamPalette.glow,
    br: '#c026d3',
    c: streamPalette.horizon,
  })
  const [roomId, setRoomId] = useState(activeRoom.id)

  const style = {
    '--amb-tl': ambient.tl,
    '--amb-tr': ambient.tr,
    '--amb-bl': ambient.bl,
    '--amb-br': ambient.br,
    '--amb-c': ambient.c,
  } as CSSProperties

  return (
    <div className="stage-root dark" style={style}>
      <div aria-hidden className="stage-ambient" />
      <div aria-hidden className="stage-grain" />

      <div className="relative grid h-dvh grid-cols-[minmax(0,1fr)_360px] grid-rows-[auto_minmax(0,1fr)] gap-x-6 p-6 max-lg:grid-cols-[minmax(0,1fr)] max-md:p-4">
        <header className="col-span-full flex h-14 items-center gap-6 pb-2 max-md:gap-4">
          <div className="flex min-w-0 items-baseline gap-3">
            <span className="stage-mark" aria-hidden />
            <span className="truncate font-serif text-[26px] leading-none tracking-tight italic max-md:hidden">
              {group.name}
            </span>
          </div>
          <GlassTabs
            aria-label="Rooms"
            size="lg"
            value={roomId}
            onValueChange={setRoomId}
            className="mx-auto max-md:hidden"
            options={rooms.map((room) => ({
              value: room.id,
              label: <RoomLabel room={room} />,
              'aria-label': `${room.name}, ${room.voice.length} in voice`,
            }))}
          />
          <ol
            aria-label="Rooms"
            className="flex min-w-0 flex-1 gap-4 overflow-x-auto text-[13px] whitespace-nowrap text-white/55 md:hidden"
          >
            {rooms.map((room) => (
              <li key={room.id} className={room.id === roomId ? 'font-semibold text-white' : ''}>
                {room.name}
                {room.voice.length > 0 && (
                  <span className="ml-1 font-mono text-[11px] text-white/40">{room.voice.length}</span>
                )}
              </li>
            ))}
          </ol>
          <div className="ml-auto flex items-center gap-2">
            <GlassButton
              aria-label="Invite friends"
              className="w-10 !px-0"
              icon={<HugeiconsIcon icon={UserAdd01Icon} />}
            />
            <GlassButton
              aria-label="Settings"
              className="w-10 !px-0"
              icon={<HugeiconsIcon icon={Settings01Icon} />}
            />
          </div>
        </header>

        <main className="grid min-h-0 grid-rows-[minmax(0,1fr)_auto] gap-5 pt-4 max-md:grid-rows-[auto_auto_minmax(0,1fr)]">
          <StreamScreen />
          <Dock />
          <ChatPeek />
        </main>

        <ChatSheet />
      </div>
    </div>
  )
}

function RoomLabel({ room }: { room: ConceptRoom }) {
  const live = room.voice.some((v) => v.sharing)
  return (
    <span className="flex items-center gap-2.5">
      <span>{room.name}</span>
      {room.voice.length > 0 && (
        <span className="flex -space-x-1.5" aria-hidden>
          {room.voice.slice(0, 3).map((v) => (
            <MiniFace key={v.personId} who={person(v.personId)} />
          ))}
        </span>
      )}
      {live && <span className="stage-live-dot" aria-hidden />}
    </span>
  )
}

function MiniFace({ who }: { who: Person }) {
  return (
    <span
      className="grid size-[18px] place-items-center rounded-full text-[9px] font-semibold text-white ring-2 ring-[#120a1c]"
      style={{ background: who.color }}
    >
      {initial(who.name)}
    </span>
  )
}

function StreamScreen() {
  const sharer = person(stream.personId)
  return (
    <section
      aria-label={`${sharer.name}’s screen`}
      className="grid min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-4"
    >
      <div className="flex items-end justify-between gap-6">
        <div className="min-w-0">
          <p className="flex items-center gap-2.5 font-mono text-[11px] tracking-[0.22em] text-white/60 uppercase">
            <span className="stage-live">Live</span>
            <span>
              {sharer.name} is sharing · since {stream.since}
            </span>
          </p>
          <h1 className="mt-2 truncate font-serif text-[52px] max-md:text-[38px] leading-[0.95] tracking-[-0.015em] text-white">
            {activeRoom.name}
            <span className="text-white/50 italic max-md:hidden"> — {stream.title}</span>
          </h1>
        </div>
        <div className="flex shrink-0 items-center gap-2 pb-1 max-md:hidden">
          <GlassButton
            aria-label="Pop out"
            className="w-10 !px-0"
            icon={<HugeiconsIcon icon={PictureInPictureOnIcon} />}
          />
          <GlassButton
            aria-label="Full screen"
            className="w-10 !px-0"
            icon={<HugeiconsIcon icon={FullScreenIcon} />}
          />
        </div>
      </div>
      <div className="stage-screen-box grid min-h-0 place-items-center">
        <figure className="stage-screen relative m-0 overflow-hidden rounded-[22px]">
          <img
            src={streamSrc}
            alt={`${sharer.name}’s screen: ${stream.title}`}
            className="block size-full object-cover"
          />
          <div aria-hidden className="stage-screen-vignette" />
        </figure>
      </div>
    </section>
  )
}

function Dock() {
  return (
    <div className="relative z-10 flex items-end justify-center gap-10 max-md:flex-col max-md:items-center max-md:gap-4">
      <ul aria-label={`In voice in ${activeRoom.name}`} className="flex items-end gap-5 max-md:pt-3">
        {activeRoom.voice.map((v) => (
          <DockFace key={v.personId} state={v} />
        ))}
      </ul>

      <div className="flex items-center gap-2 pb-7 max-md:pb-0">
        <GlassButtonGroup aria-label="Your audio" material="clear" size="lg">
          <GlassButtonGroupItem aria-label="Mute" aria-pressed={false}>
            <HugeiconsIcon icon={Mic01Icon} />
          </GlassButtonGroupItem>
          <GlassButtonGroupItem aria-label="Deafen" aria-pressed={false}>
            <HugeiconsIcon icon={HeadphonesIcon} />
          </GlassButtonGroupItem>
          <GlassButtonGroupItem aria-label="Camera">
            <HugeiconsIcon icon={Video01Icon} />
          </GlassButtonGroupItem>
          <GlassButtonGroupItem aria-label="Share screen">
            <HugeiconsIcon icon={ComputerScreenShareIcon} />
          </GlassButtonGroupItem>
        </GlassButtonGroup>
        <GlassButton
          size="lg"
          material="tinted"
          className="bg-[#ff3b5c] text-white max-md:w-12 max-md:!px-0"
          icon={<HugeiconsIcon icon={CallEnd01Icon} />}
          iconPosition="start"
        >
          <span className="max-md:sr-only">Leave</span>
        </GlassButton>
      </div>
    </div>
  )
}

/** Phone: the chat folds into a short sheet with the latest lines; tap to open it whole. */
function ChatPeek() {
  return (
    <button type="button" className="stage-sheet self-end rounded-[22px] px-4 py-3 text-left md:hidden">
      <span className="mb-1 flex items-center justify-between font-mono text-[10.5px] tracking-[0.2em] text-white/45 uppercase">
        Chat
        <span className="rounded-full bg-[#ff3b5c] px-2 py-0.5 tracking-normal text-white">3 new</span>
      </span>
      {messages.slice(-3).map((message) => {
        const who = person(message.personId)
        return (
          <span key={message.id} className="mt-1.5 block truncate text-[14px] text-white/85">
            <span className="font-semibold" style={{ color: tone(who.color) }}>
              {who.name}
            </span>{' '}
            {message.body}
          </span>
        )
      })}
    </button>
  )
}

function DockFace({ state }: { state: VoiceState }) {
  const who = person(state.personId)
  const isMe = who.id === me.id
  const showVolume = who.id === 'elif'
  return (
    <li className="relative flex flex-col items-center gap-2">
      {showVolume && <VolumeCard who={who} value={state.volume} />}
      <span
        className="stage-face"
        data-speaking={state.speaking || undefined}
        style={{ '--face': who.color } as CSSProperties}
      >
        <span aria-hidden className="stage-face-halo" />
        <span className="stage-face-disc">{initial(who.name)}</span>
        {state.sharing && (
          <span className="stage-face-badge" data-kind="live" title="Sharing screen">
            <HugeiconsIcon icon={ComputerScreenShareIcon} className="size-3" />
          </span>
        )}
        {state.muted && (
          <span className="stage-face-badge bg-[#ff3b5c]">
            <HugeiconsIcon icon={MicOff01Icon} className="size-3" />
          </span>
        )}
      </span>
      <span className={`text-[12px] font-medium ${state.speaking ? 'text-white' : 'text-white/60'}`}>
        {who.name}
        {isMe && <span className="text-white/40"> · you</span>}
      </span>
    </li>
  )
}

/** Per-person volume, as it looks while you point at someone in the dock. */
function VolumeCard({ who, value }: { who: Person; value: number }) {
  const [volume, setVolume] = useState(value)
  return (
    <div className="stage-volume absolute max-md:hidden bottom-[calc(100%+14px)] left-1/2 w-64 -translate-x-1/2 rounded-2xl p-4">
      <RangeSlider
        label={`${who.name}’s volume`}
        value={volume}
        onChange={setVolume}
        min={0}
        max={200}
        size="sm"
        color="#ff8a5c"
        theme="dark"
      />
      <p className="mt-1 text-[11px] text-white/45">Only you hear this change.</p>
    </div>
  )
}

function ChatSheet() {
  let previous: string | undefined
  return (
    <aside
      aria-label="Chat"
      className="stage-sheet grid min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] rounded-[26px] max-lg:hidden"
    >
      <header className="flex h-16 items-center justify-between px-5">
        <div>
          <p className="font-mono text-[10.5px] tracking-[0.22em] text-white/45 uppercase">Chat</p>
          <p className="text-[15px] font-semibold tracking-tight">{activeRoom.name}</p>
        </div>
        <span className="font-mono text-[11px] text-white/45">
          {activeRoom.voice.length} here · {group.members} in group
        </span>
      </header>

      <ol className="flex min-h-0 flex-col justify-end gap-1 overflow-y-auto px-5 pb-3">
        {messages.map((message) => {
          const who = person(message.personId)
          const continued = previous === message.personId
          previous = message.personId
          return (
            <li key={message.id} className={continued ? '' : 'mt-3'}>
              {!continued && (
                <p className="mb-0.5 flex items-baseline gap-2">
                  <span className="text-[13px] font-semibold" style={{ color: tone(who.color) }}>
                    {who.name}
                  </span>
                  <span className="font-mono text-[10.5px] text-white/35">{message.time}</span>
                </p>
              )}
              <p className="text-[14px] leading-[1.45] text-white/85">{message.body}</p>
            </li>
          )
        })}
      </ol>

      <form className="flex items-center gap-2 p-3" onSubmit={(event) => event.preventDefault()}>
        <GlassInput
          aria-label={`Message ${activeRoom.name}`}
          placeholder={`Message ${activeRoom.name}`}
          className="min-w-0 flex-1"
          clearable={false}
        />
        <GlassButton
          type="submit"
          aria-label="Send"
          material="tinted"
          className="w-10 !px-0 bg-[#ff8a5c] text-[#1a0610]"
          icon={<HugeiconsIcon icon={SentIcon} />}
        />
      </form>
    </aside>
  )
}

/** A person's colour lifted for text on the dark sheet. */
function tone(color: string) {
  return `color-mix(in oklab, ${color} 70%, white)`
}
