import type { MyChannel, Room } from '@/api/types'
import { Face } from '@/components/Face'
import { LiveDot } from '@/components/Panel'
import { voice } from '@/features/voice/session'
import { CallControls, JoinVoice } from './CallControls'
import { PeopleStrip } from './PeopleStrip'
import { StreamView } from './StreamView'
import { type Stage as StageModel, stageCopy, useStage } from './useStage'

/**
 * The centre column. Live: the first shared screen fills the stage at its own aspect ratio,
 * nothing over its pixels, its title and real `1080p60` above, the people strip below. Otherwise
 * a calm card says who is here. The controls sit centred at the bottom: Join voice before the
 * call, the call controls in it.
 */
export function Stage({ channel, room }: { channel: MyChannel; room: Room }) {
  const stage = useStage(channel, room)
  return (
    // Top and bottom rows line up with the side panels: the header with theirs (border + 16 px),
    // the controls with the composer.
    <main aria-label={`${room.name} stage`} className="flex min-h-0 flex-col py-[17px] [container-type:size]">
      {stage.mode === 'live' && stage.hero ? (
        // As wide as the column allows, and never so tall that it pushes the controls off.
        <div
          className="m-auto flex w-full flex-col"
          style={{ maxWidth: `calc((100cqh - 190px) * ${stage.aspect})` }}
        >
          <StreamHeader stage={stage} />
          <div
            className="ts-screen mt-3 w-full overflow-hidden rounded-[14px] bg-black"
            style={{ aspectRatio: stage.aspect }}
          >
            <StreamView
              key={stage.hero.identity}
              track={stage.hero.track}
              label={stage.heroName}
              onQuality={stage.setQuality}
            />
          </div>
          <div className="mt-3">
            <PeopleStrip people={stage.people} adjustable />
          </div>
        </div>
      ) : (
        <div className="m-auto flex w-full max-w-[480px] flex-col">
          <StageCard stage={stage} roomName={room.name} />
          {stage.people.length > 0 && (
            <div className="mt-3">
              <PeopleStrip people={stage.people} adjustable={stage.here} />
            </div>
          )}
        </div>
      )}
      <StageNotices stage={stage} />
      <div data-stage-controls className="flex h-10 shrink-0 items-center justify-center">
        {stage.here && stage.mode !== 'connecting' ? (
          <CallControls />
        ) : (
          <JoinVoice channelId={channel.id} roomId={room.id} roomName={room.name} />
        )}
      </div>
    </main>
  )
}

function StreamHeader({ stage }: { stage: StageModel }) {
  const hero = stage.hero
  if (!hero) return null
  return (
    <header data-stage-header className="flex h-10 items-center justify-between gap-3">
      <h2 className="flex min-w-0 items-center gap-3 text-[15px] font-medium">
        <Face userId={hero.identity} color={stage.colorOf(hero.identity)} size={24} />
        <span className="truncate">{stage.heroName}</span>
        <span className="flex items-center gap-2 text-[13px] font-normal text-(--ts-text-2)">
          <LiveDot />
          Live
        </span>
      </h2>
      <span className="flex items-center gap-3 text-[13px] text-(--ts-text-3)">
        <ScreenSwitcher stage={stage} />
        {stage.label && (
          <span className="ts-mono" title="Stream quality">
            {stage.label}
          </span>
        )}
      </span>
    </header>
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
            <Face userId={screen.identity} color={stage.colorOf(screen.identity)} size={20} />
          </button>
        )
      })}
    </fieldset>
  )
}

/** Where the stream would be: a calm card that says who is here, or that no one is. */
export function StageCard({ stage, roomName }: { stage: StageModel; roomName: string }) {
  const { title, body } = stageCopy(stage, roomName)
  return (
    <div
      className="ts-panel grid aspect-video w-full place-items-center rounded-[14px]"
      role={stage.mode === 'connecting' ? 'status' : undefined}
    >
      <div className="flex flex-col items-center gap-1 px-6 text-center">
        <p className="text-[15px] font-medium">{title}</p>
        <p className="text-[13px] leading-5 text-(--ts-text-2)">{body}</p>
      </div>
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
