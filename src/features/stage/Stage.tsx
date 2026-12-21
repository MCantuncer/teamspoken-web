import { lazy, type ReactNode, Suspense, useEffect } from 'react'
import { useMe } from '@/api/queries'
import type { MyChannel, Room } from '@/api/types'
import { Face } from '@/components/Face'
import { LiveDot } from '@/components/Panel'
import { QuietBoundary } from '@/components/QuietBoundary'
import { MeetingAbsent, MeetingGateWords, useMeetingGate } from '@/features/calendar/meetingRoom'
import { ShowChat } from '@/features/shell/ChatToggle'
import { useShortcut } from '@/features/shortcuts/useShortcuts'
import { voice } from '@/features/voice/session'
import { CallControls, JoinVoice } from './CallControls'
import { PeopleStrip } from './PeopleStrip'
import { bringBack, usePopOut } from './popOut'
import { RoomPeople } from './RoomPeople'
import { CallToggles, StreamTools } from './StreamTools'
import { StreamView } from './StreamView'
import { useFullscreen, useStreamBar } from './useFullscreen'
import { useJoinOnArrival } from './useJoinOnArrival'
import { type Stage as StageModel, stageCopy, useStage } from './useStage'
import { useTurn } from './useTurn'
import { toggleVolume } from './volume'
import { ZoomView } from './ZoomView'

/**
 * The centre column: the room. Live: the first shared screen fills the stage at its own aspect
 * ratio, nothing over its pixels, its title, its tools (StreamTools) and real `1080p60` above (over
 * my own screen: what is being sent), the people strip below. In full screen that header is a bar
 * over the picture, there while the pointer moves (StreamBar).
 * Otherwise the room is its people: large portraits on the open canvas, which takes its light from
 * who is here (lib/wash.ts), with no box around them and Join voice right under them. In the call,
 * the controls sit centred at the bottom.
 */
export function Stage({ channel, room, wide = false }: { channel: MyChannel; room: Room; wide?: boolean }) {
  // Joining turns the stage behind the button's ring: until it has, the stage stays as it was.
  const turn = useTurn()
  const stage = useStage(channel, room, turn.turning)
  const fullscreen = useFullscreen<HTMLDivElement>()
  const bar = useStreamBar(fullscreen.element, fullscreen.active)
  useStageShortcuts(stage, fullscreen.supported && !turn.turning ? fullscreen.toggle : undefined)
  const inCall = stage.here && stage.mode !== 'connecting' && !turn.turning
  const joinId = useJoinOnArrival(room.id)
  const gate = useMeetingGate(room)
  const meId = useMe().data?.id
  return (
    // Top and bottom rows line up with the side panels: the header with theirs (border + 16 px),
    // the controls with the composer.
    // `wide`: the chat is hidden, and the stage takes its column too, with the way back top right.
    <main
      aria-label={`${room.name} stage`}
      className={`relative flex min-h-0 flex-col py-[17px] [container-type:size] ${wide ? 'col-span-2' : ''}`}
    >
      {/* Someone not invited to a meeting has no chat to bring back. */}
      {wide && gate.kind !== 'locked' && <ShowChat roomId={room.id} />}
      {stage.mode === 'live' && stage.hero && !turn.turning ? (
        // As wide as the column allows, and never so tall that it pushes the controls off.
        <div
          className="m-auto flex w-full flex-col"
          style={{ maxWidth: `calc((100cqh - 190px) * ${stage.aspect})` }}
        >
          <StreamHeader stage={stage} onFullscreen={fullscreen.supported ? fullscreen.toggle : undefined} />
          {/* Full screen is this box alone: the picture on black, and its bar while the pointer
              moves. Double-click goes in and out, as in any player. */}
          {/* biome-ignore lint/a11y/noStaticElementInteractions: a pointer shortcut; the button above does the same from the keyboard. */}
          <div
            ref={fullscreen.ref}
            onDoubleClick={fullscreen.supported ? fullscreen.toggle : undefined}
            className={`ts-screen ts-screen-in relative mt-3 w-full overflow-hidden rounded-[14px] bg-black [&:fullscreen]:rounded-none ${
              fullscreen.active && !bar ? 'cursor-none [&_[data-zoom]]:cursor-none' : ''
            }`}
            style={{ aspectRatio: stage.aspect }}
          >
            <StageScreen stage={stage} />
            {fullscreen.active && (
              <StreamBar
                stage={stage}
                shown={bar}
                within={fullscreen.element}
                onFullscreen={fullscreen.toggle}
              />
            )}
          </div>
          <div className="mt-3">
            <PeopleStrip people={stage.people} adjustable />
          </div>
        </div>
      ) : (
        <RoomStage
          stage={stage}
          quiet={!inCall && (gate.kind === 'locked' || gate.kind === 'soon')}
          action={
            inCall ? null : gate.kind === 'locked' || gate.kind === 'soon' ? (
              <MeetingGateWords gate={gate} channelId={channel.id} />
            ) : (
              <JoinVoice
                id={joinId}
                channelId={channel.id}
                roomId={room.id}
                roomName={room.name}
                turn={turn}
              />
            )
          }
        />
      )}
      {gate.kind === 'open' && !(stage.mode === 'live' && stage.hero) && (
        <div className="mb-4 flex justify-center">
          <MeetingAbsent room={room} meId={meId} />
        </div>
      )}
      <StageNotices stage={stage} />
      {/* The call's controls, on the composer's line. Empty before the call, so nothing shifts. */}
      <div data-stage-controls className="flex h-10 shrink-0 items-center justify-center">
        {inCall && (
          <div className="ts-arrive">
            <CallControls arrival={stage.arrival} />
          </div>
        )}
      </div>
    </main>
  )
}

/**
 * The live screen's keys (shortcuts/keys.ts): full screen, the sound of someone else's screen, and
 * my pen on it. `onFullscreen` is left out where the browser has none.
 */
export function useStageShortcuts(
  stage: StageModel,
  onFullscreen: (() => void) | undefined,
  compact = false,
) {
  const hero = stage.mode === 'live' ? stage.hero : undefined
  useShortcut('fullscreen', hero && onFullscreen ? onFullscreen : null)
  useShortcut(
    'streamSound',
    hero && !hero.isLocal && hero.audio ? () => toggleVolume(hero.identity, true) : null,
  )
  const pen = stage.pen
  useShortcut('pen', hero && pen && !compact ? () => pen.set(!pen.on) : null)
}

function StreamHeader({
  stage,
  onFullscreen,
  within,
  compact = false,
}: {
  stage: StageModel
  onFullscreen?: () => void
  /** The element in full screen, when this is the header shown there. */
  within?: HTMLElement | null
  compact?: boolean
}) {
  const hero = stage.hero
  if (!hero) return null
  return (
    <header data-stage-header className="flex h-10 items-center justify-between gap-3">
      {/* On a phone the title takes what the tools leave, so the two are never an odd gap apart. */}
      <h2 className={`flex min-w-0 items-center gap-3 text-[15px] font-medium ${compact ? 'flex-1' : ''}`}>
        <Face userId={hero.identity} name={stage.personName(hero.identity) || hero.name} size={24} />
        <span className="truncate">{stage.heroName}</span>
        <span className="flex items-center gap-2 text-[13px] font-normal text-(--ts-text-2)">
          <LiveDot />
          Live
        </span>
      </h2>
      <span className="flex items-center gap-3 text-[13px] text-(--ts-text-3)">
        {/* In full screen the call's controls are out of sight: my mic and deafen come along. */}
        {within && stage.here && <CallToggles compact={compact} />}
        <ScreenSwitcher stage={stage} />
        <StreamTools stage={stage} onFullscreen={onFullscreen} within={within} compact={compact} />
        {/* A phone has room for the stream's name or its numbers, not both (as in its header). */}
        {stage.label && !compact && (
          <span className="ts-nums" title={stage.labelDetail ?? 'Stream quality'}>
            {stage.label}
          </span>
        )}
      </span>
    </header>
  )
}

/**
 * The stream's header in full screen: over the top of the picture, on a shade that keeps it
 * readable on any content. `shown` comes and goes with the pointer (useStreamBar); hidden, it
 * takes no press, so a click on the picture is a click on the picture.
 */
export function StreamBar({
  stage,
  shown,
  within,
  onFullscreen,
  compact = false,
}: {
  stage: StageModel
  shown: boolean
  within: HTMLElement | null
  onFullscreen: () => void
  compact?: boolean
}) {
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: keeps a double-click on a control from also leaving full screen.
    <div
      data-stream-bar
      onDoubleClick={(event) => event.stopPropagation()}
      // With my pen on, only the bar's own row takes the pointer: the shade around it is picture
      // to draw on.
      className={`absolute inset-x-0 top-0 bg-linear-to-b from-black/85 via-black/60 via-55% to-transparent px-6 pt-4 pb-12 text-(--ts-text) transition-opacity duration-200 ${
        shown ? 'opacity-100' : 'pointer-events-none opacity-0'
      } ${shown && stage.pen?.on ? 'pointer-events-none [&>header]:pointer-events-auto' : ''}`}
    >
      <StreamHeader stage={stage} onFullscreen={onFullscreen} within={within} compact={compact} />
    </div>
  )
}

/**
 * The picture in the stage's box: the stream and what is drawn on it, or, while that screen is
 * popped out (popOut.ts), a quiet line that says where it went and brings it back. The box keeps
 * its size, so nothing around it moves.
 */
export function StageScreen({ stage }: { stage: StageModel }) {
  const out = usePopOut()
  const hero = stage.hero
  if (!hero) return null
  if (out?.identity === hero.identity)
    return (
      <div data-popped-out className="grid size-full place-items-center">
        <div className="flex flex-col items-center gap-3 text-center">
          <p className="text-[13px] leading-5 text-(--ts-text-2)">Playing in its own window</p>
          <button
            type="button"
            onClick={bringBack}
            className="h-8 rounded-full bg-(--ts-raised) px-3 text-[13px] text-(--ts-text) outline-none hover:brightness-125 focus-visible:ring-2 focus-visible:ring-(--ts-accent)"
          >
            Bring it back
          </button>
        </div>
      </div>
    )
  const picture = (
    <>
      <StreamView
        key={hero.identity}
        track={hero.track}
        label={stage.heroName}
        onQuality={stage.setQuality}
      />
      <StageInk stage={stage} />
    </>
  )
  // My own screen is in front of me at its full size already.
  return hero.isLocal ? picture : <ZoomView key={hero.identity}>{picture}</ZoomView>
}

/** Loaded when a screen first goes live: the app starts without it. */
const InkLayer = lazy(() => import('./InkLayer').then((module) => ({ default: module.InkLayer })))

/**
 * What people draw on the live screen, over its picture, and my own pen when it is on (Escape
 * puts it down). Nothing at all for whoever turned drawings off in Settings.
 */
export function StageInk({ stage }: { stage: StageModel }) {
  const { hero, pen } = stage
  const on = !!pen?.on
  const set = pen?.set
  useEffect(() => {
    if (!on || !set) return
    const down = (event: KeyboardEvent) => {
      if (event.key === 'Escape') set(false)
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [on, set])
  if (!hero || !pen) return null
  return (
    // Gone after a release (an old tab), the layer is left out and the call goes on (newRelease.ts).
    <QuietBoundary>
      <Suspense fallback={null}>
        <InkLayer
          screen={hero.identity}
          aspect={stage.aspect}
          me={stage.me}
          pen={pen.on}
          colorOf={stage.colorOf}
          nameOf={stage.personName}
        />
      </Suspense>
    </QuietBoundary>
  )
}

/** Several screens live at once: a small switcher of faces. */
export function ScreenSwitcher({ stage }: { stage: StageModel }) {
  if (stage.screens.length < 2) return null
  return (
    <fieldset aria-label="Screens" className="m-0 flex items-center gap-1 border-0 p-0">
      {stage.screens.map((screen) => {
        const current = screen.identity === stage.hero?.identity
        return (
          <button
            key={screen.identity}
            type="button"
            aria-pressed={current}
            aria-label={`Watch ${stage.nameOf(screen)}’s screen`}
            title={stage.nameOf(screen)}
            onClick={() => stage.choose(screen.identity)}
            className={`grid size-8 place-items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent) ${
              current ? 'bg-(--ts-raised)' : 'opacity-60 hover:opacity-100'
            }`}
          >
            <Face
              userId={screen.identity}
              name={stage.personName(screen.identity) || screen.name}
              size={20}
            />
          </button>
        )
      })}
    </fieldset>
  )
}

/**
 * The room when no screen is live: who is in its call and, in one 40 px slot under them, what
 * comes next. Before the call that is `action` (Join voice, which also says "Joining"); in it, a
 * line of words when there is something to say. The slot keeps its height, so the portraits hold
 * still while the call connects. `compact` is the phone's band: its action is at the bottom of
 * the screen, in thumb reach.
 */
export function RoomStage({
  stage,
  action = null,
  compact = false,
  quiet = false,
}: {
  stage: StageModel
  action?: ReactNode
  compact?: boolean
  /** No words of the call's own: what stands in the action's place says it all (a meeting room). */
  quiet?: boolean
}) {
  const copy = quiet ? null : stageCopy(stage)
  const people = stage.people.length > 0
  const words = copy && (
    <div
      className="flex flex-col items-center gap-1 text-center"
      role={stage.mode === 'connecting' ? 'status' : undefined}
    >
      <p
        className={people ? 'text-[13px] leading-5 text-(--ts-text-2)' : 'text-[15px] leading-5 font-medium'}
      >
        {copy.title}
      </p>
      {copy.body && <p className="text-[13px] leading-5 text-(--ts-text-2)">{copy.body}</p>}
    </div>
  )
  return (
    <div
      data-room-stage
      className={`flex w-full flex-col items-center ${compact ? 'gap-2 px-4' : 'm-auto gap-6 px-6'}`}
    >
      {people ? (
        <RoomPeople
          people={stage.people}
          adjustable={stage.here && stage.mode !== 'connecting'}
          connecting={stage.mode === 'connecting'}
          compact={compact}
        />
      ) : (
        words
      )}
      {(!compact || (people && words)) && (
        <div className={`flex items-center justify-center ${compact ? '' : 'min-h-10'}`}>
          {action ?? (people ? words : null)}
        </div>
      )}
    </div>
  )
}

/** Rare states of the call, in one quiet line above the controls. */
export function StageNotices({ stage }: { stage: StageModel }) {
  if (stage.audioBlocked)
    return (
      <p className="mb-3 flex justify-center">
        <button
          type="button"
          onClick={() => void voice.startAudio()}
          className="h-8 rounded-full px-3 text-[13px] text-(--ts-text-2) underline-offset-4 outline-none hover:text-(--ts-text) hover:underline focus-visible:ring-2 focus-visible:ring-(--ts-accent)"
        >
          Your browser paused the sound. Turn it on
        </button>
      </p>
    )
  if (stage.reconnecting)
    return (
      <p role="status" className="mb-3 text-center text-[13px] text-(--ts-text-3)">
        Reconnecting…
      </p>
    )
  return null
}
