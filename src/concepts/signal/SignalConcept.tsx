import '@fontsource-variable/fraunces/full.css'
import '@fontsource-variable/fraunces/full-italic.css'
import '@fontsource-variable/jetbrains-mono'
import '@fontsource-variable/geist'
import './signal.css'
import {
  ArrowUpRight01Icon,
  CallEnd01Icon,
  ComputerScreenShareIcon,
  HeadphonesIcon,
  Mic01Icon,
  SentIcon,
  Settings01Icon,
  Video01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { CSSProperties, ReactNode } from 'react'
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem } from '@/components/liquid-glass'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { activeRoom, group, me, messages, person, rooms, stream, type VoiceState } from '../shared/data'
import { streamSrc } from '../shared/streamArt'
import { iznikTile } from './iznik'

/**
 * Concept 3, "Signal": an audio-first broadsheet. Type does the work; voices are drawn as live bands
 * of signal; one vermilion accent marks whatever is on air. A quiet tile geometry, after İznik
 * star patterns, sits in the paper like a watermark.
 */
export default function SignalConcept() {
  const style = { '--tile': `url("${iznikTile}")` } as CSSProperties
  return (
    <div className="signal-root dark" style={style}>
      <div className="grid h-dvh grid-cols-[272px_minmax(0,1fr)_408px] max-xl:grid-cols-[minmax(0,1fr)_380px] max-md:grid-cols-1">
        <RoomIndex />
        <OnAir />
        <Transcript />
      </div>
    </div>
  )
}

function Kicker({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <p className={`font-mono text-[10.5px] tracking-[0.2em] text-[var(--muted)] uppercase ${className}`}>
      {children}
    </p>
  )
}

function RoomIndex() {
  return (
    <nav
      aria-label="Rooms"
      className="signal-rule-r relative isolate grid min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] max-xl:hidden"
    >
      <div aria-hidden className="signal-medallion" />
      <header className="signal-masthead px-6 pt-6 pb-7">
        <Kicker>TeamSpoken · Vol. 08</Kicker>
        <p className="signal-display mt-3 text-[38px] leading-[0.95] italic">{group.name}</p>
        <Kicker className="mt-3">{group.members} members · 7 on line</Kicker>
      </header>

      <ol className="min-h-0 overflow-y-auto">
        {rooms.map((room, index) => {
          const active = room.id === activeRoom.id
          const live = room.voice.some((v) => v.sharing)
          const names = room.voice.map((v) => person(v.personId).name)
          return (
            <li key={room.id} className="signal-rule-t">
              <a
                href={`#${room.id}`}
                aria-current={active ? 'page' : undefined}
                className={`signal-room block px-6 py-4 ${active ? 'signal-room-active' : ''}`}
              >
                <span className="flex items-baseline gap-3">
                  <span className="font-mono text-[11px] text-[var(--muted)] tabular-nums">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="signal-display flex-1 truncate text-[25px] leading-none">{room.name}</span>
                  {live && <span className="signal-onair-dot" role="img" aria-label="Live" />}
                  <span className="font-mono text-[11px] text-[var(--muted)] tabular-nums">
                    {room.voice.length || '—'}
                  </span>
                </span>
                <span className="mt-2 block truncate pl-8 text-[12.5px] text-[var(--muted)]">
                  {names.length > 0 ? names.join(', ') : room.topic}
                </span>
                {active && <MiniMeter />}
              </a>
            </li>
          )
        })}
        <li className="signal-rule-t px-6 py-4">
          <button
            type="button"
            className="font-mono text-[10.5px] tracking-[0.2em] text-[var(--muted)] uppercase hover:text-[var(--paper)]"
          >
            + New room
          </button>
        </li>
      </ol>

      <footer className="signal-rule-t flex h-[72px] items-center gap-3 px-6">
        <span className="signal-display text-[22px] italic">{me.name}</span>
        <Kicker className="flex-1">In voice</Kicker>
        <GlassButton
          aria-label="Settings"
          material="tinted"
          className="w-10 !px-0 bg-[#1d1b17] text-[var(--paper)]"
          icon={<HugeiconsIcon icon={Settings01Icon} />}
        />
      </footer>
    </nav>
  )
}

function MiniMeter() {
  return (
    <span aria-hidden className="signal-mini mt-3 ml-8 flex h-4 items-center gap-[2px]">
      {METER.map((i) => (
        <span
          key={i}
          className="signal-tick"
          style={{ '--h': bar('room', i, 1), '--d': `${(i % 7) * 90}ms` } as CSSProperties}
        />
      ))}
    </span>
  )
}

function OnAir() {
  return (
    <main className="signal-rule-r relative grid min-h-0 grid-rows-[auto_minmax(0,1fr)_auto]">
      <header className="signal-title-field relative px-10 pt-7 max-md:px-5">
        <Kicker className="flex items-center gap-3">
          <span className="signal-onair">On air</span>
          <span>
            <span className="max-md:hidden">Since 21:02 · </span>1 h 14 min · {activeRoom.voice.length} voices
          </span>
        </Kicker>
        <h1 className="signal-display signal-title mt-4">
          Oyun <em>gecesi</em>
        </h1>
        <p className="mt-7 max-w-[52ch] text-[14px] leading-relaxed text-[var(--muted)]">
          {activeRoom.topic}. Emre leads, Deniz is calling the last lap.
        </p>
        <PhonePlate />
      </header>

      <ol
        aria-label={`In voice in ${activeRoom.name}`}
        className="min-h-0 overflow-y-auto px-10 pt-6 max-md:px-5"
      >
        {activeRoom.voice.map((v, index) => (
          <Voice key={v.personId} state={v} index={index} />
        ))}
      </ol>

      <footer className="signal-rule-t flex h-[72px] items-center gap-2 px-10 max-md:px-5">
        <GlassButtonGroup aria-label="Your audio" className="bg-[#1d1b17] text-[var(--paper)]">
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
        <Kicker className="ml-4 max-lg:hidden">
          Hold <kbd className="signal-kbd">Space</kbd> to talk
        </Kicker>
        <GlassButton
          material="tinted"
          className="ml-auto bg-[var(--accent)] text-[#170501]"
          icon={<HugeiconsIcon icon={CallEnd01Icon} />}
          iconPosition="start"
        >
          Leave
        </GlassButton>
      </footer>
    </main>
  )
}

const BARS = 64
const BAND = Array.from({ length: BARS }, (_, i) => i)
const METER = Array.from({ length: 34 }, (_, i) => i)

function Voice({ state, index }: { state: VoiceState; index: number }) {
  const who = person(state.personId)
  const isMe = who.id === me.id
  const level = state.speaking ? 1 : state.muted ? 0 : who.id === 'emre' ? 0.22 : 0.1
  let status = 'Listening'
  if (state.speaking) status = 'Speaking'
  else if (state.sharing) status = 'Sharing screen'
  else if (state.muted) status = 'Muted'

  return (
    <li className="signal-voice signal-rule-t" data-speaking={state.speaking || undefined}>
      <span className="font-mono text-[11px] text-[var(--muted)] tabular-nums">
        {String(index + 1).padStart(2, '0')}
      </span>
      <span className="min-w-0">
        <span className="signal-display signal-voice-name block truncate">
          {who.name}
          {isMe && <span className="text-[var(--muted)] italic"> (you)</span>}
        </span>
        <Kicker className={`mt-1 ${state.speaking ? '!text-[var(--accent)]' : ''}`}>{status}</Kicker>
      </span>
      <span aria-hidden className="signal-bands">
        {BAND.map((i) => (
          <span
            key={i}
            className="signal-bar"
            style={
              {
                '--h': bar(who.id, i, level),
                '--d': `${(i * 53) % 700}ms`,
                '--t': `${520 + ((i * 37) % 380)}ms`,
              } as CSSProperties
            }
          />
        ))}
      </span>
      <span className="flex flex-col items-end gap-1.5">
        {isMe ? (
          <Kicker>You</Kicker>
        ) : (
          <>
            <span className="font-mono text-[11px] text-[var(--paper)] tabular-nums">
              VOL {String(state.volume).padStart(3, '0')}
            </span>
            <span className="signal-vol" role="img" aria-label={`Volume for ${who.name}: ${state.volume}%`}>
              <span className="signal-vol-fill" style={{ width: `${state.volume}%` }} />
            </span>
          </>
        )}
      </span>
    </li>
  )
}

/** A bar height (0–1) that looks like a voice: a seeded shape, loudest in the middle, scaled by level. */
function bar(seed: string, i: number, level: number) {
  let h = 0
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) % 9973
  const noise = Math.abs(Math.sin(h * 0.37 + i * 1.71) * Math.cos(i * 0.53 + h))
  const envelope = 0.35 + 0.65 * Math.sin((Math.PI * (i + 0.5)) / BARS)
  const value = level === 0 ? 0 : Math.max(0.04, level * (0.15 + 0.85 * noise) * envelope)
  return value.toFixed(3)
}

/** Phone: the stream as a small plate in the column, captioned like a figure. */
function PhonePlate() {
  const sharer = person(stream.personId)
  return (
    <figure className="m-0 mt-5 flex items-center gap-4 md:hidden">
      <span className="signal-plate relative w-32 shrink-0 overflow-hidden">
        <img
          src={streamSrc}
          alt={`${sharer.name}’s screen: ${stream.title}`}
          className="block aspect-video w-full object-cover"
        />
        <span className="signal-live !top-1.5 !left-1.5 !px-1.5 !py-0.5 !text-[8px]">Live</span>
      </span>
      <figcaption className="min-w-0 flex-1">
        <span className="font-mono text-[10.5px] tracking-[0.2em] text-[var(--accent)] uppercase">
          Fig. 1
        </span>
        <span className="signal-display block text-[19px] italic">{sharer.name}’s screen</span>
        <Kicker className="mt-0.5 truncate">{stream.title}</Kicker>
      </figcaption>
    </figure>
  )
}

function Transcript() {
  const sharer = person(stream.personId)
  return (
    <aside aria-label="Chat" className="grid min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] max-md:hidden">
      <figure className="m-0 px-6 pt-6 pb-5">
        <div className="signal-plate relative overflow-hidden">
          <img
            src={streamSrc}
            alt={`${sharer.name}’s screen: ${stream.title}`}
            className="block aspect-video w-full object-cover"
          />
          <span className="signal-live">Live</span>
        </div>
        <figcaption className="mt-4 flex items-center justify-between gap-4">
          <span className="min-w-0">
            <span className="block text-[13px] text-[var(--paper)]">
              <span className="font-mono text-[10.5px] tracking-[0.2em] text-[var(--accent)] uppercase">
                Fig. 1
              </span>
              <span className="signal-display ml-2 text-[19px] italic">{sharer.name}’s screen</span>
            </span>
            <Kicker className="mt-1">
              {stream.title} · {stream.detail}
            </Kicker>
          </span>
          <GlassButton
            size="sm"
            material="tinted"
            className="bg-[#1d1b17] text-[var(--paper)]"
            icon={<HugeiconsIcon icon={ArrowUpRight01Icon} />}
          >
            Watch
          </GlassButton>
        </figcaption>
      </figure>

      <section className="signal-rule-t grid min-h-0 grid-rows-[auto_minmax(0,1fr)]">
        <Kicker className="px-6 pt-4">Transcript · {activeRoom.name}</Kicker>
        <ol className="flex min-h-0 flex-col justify-end overflow-hidden px-6 pb-2">
          {messages.slice(2).map((message) => {
            const who = person(message.personId)
            return (
              <li key={message.id} className="signal-line">
                <span className="font-mono text-[10.5px] text-[var(--muted)] tabular-nums">
                  {message.time}
                </span>
                <span className="font-mono text-[10.5px] tracking-[0.14em] text-[var(--paper)] uppercase">
                  {who.name}
                </span>
                <span className="text-[14.5px] leading-[1.45] text-[var(--paper-2)]">{message.body}</span>
              </li>
            )
          })}
        </ol>
      </section>

      <form
        className="signal-rule-t flex h-[72px] items-center gap-2 px-6"
        onSubmit={(event) => event.preventDefault()}
      >
        <GlassInput
          aria-label={`Message ${activeRoom.name}`}
          placeholder={`Write to ${activeRoom.name}`}
          material="tinted"
          className="min-w-0 flex-1 bg-[#1d1b17]"
          clearable={false}
        />
        <GlassButton
          type="submit"
          aria-label="Send"
          material="tinted"
          className="w-10 !px-0 bg-[var(--paper)] text-[#14120f]"
          icon={<HugeiconsIcon icon={SentIcon} />}
        />
      </form>
    </aside>
  )
}
