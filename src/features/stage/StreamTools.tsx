import {
  Edit02Icon,
  FullScreenIcon,
  HeadphoneMuteIcon,
  HeadphonesIcon,
  Mic01Icon,
  MicOff01Icon,
  MinimizeScreenIcon,
  PictureInPictureExitIcon,
  PictureInPictureOnIcon,
  ZoomInAreaIcon,
  ZoomOutAreaIcon,
} from '@hugeicons/core-free-icons'
import { Icon } from '@/components/Icon'
import { useShortcutHint } from '@/features/shortcuts/useShortcuts'
import { voice } from '@/features/voice/session'
import { useVoice } from '@/features/voice/useVoice'
import { bringBack, canPopOut, popOut, usePopOut } from './popOut'
import { ScreenModeMenu } from './ScreenModeMenu'
import type { Stage } from './useStage'
import { getZoom, setZoom, useZoomed } from './useZoom'
import { VolumePopover } from './VolumePopover'
import { volumeIcon } from './volume'
import { WatchQualityMenu } from './WatchQualityMenu'
import { ownSize, WHOLE } from './zoom'

/** A quiet icon button, as the panels' "…" buttons are. `size-8` beside text, `size-10` on a phone. */
const tool =
  'ts-row grid shrink-0 cursor-pointer place-items-center rounded-lg text-(--ts-text-2) hover:bg-(--ts-raised) hover:text-(--ts-text)'

/**
 * What you can do with the stream on the stage, beside its title: over your own screen, how it
 * is sent; over someone else's, how much of it you take and how loud its sound is for you (when it
 * has any); a pen to draw on it, for everyone to see; a closer look at someone else's; and full screen.
 * In full screen they are in the bar over the picture (`within` is that screen, for their popups).
 */
export function StreamTools({
  stage,
  onFullscreen,
  compact = false,
  within,
}: {
  stage: Stage
  /** Left out where the browser has no full screen. */
  onFullscreen?: () => void
  compact?: boolean
  /** The element in full screen, when these are the tools shown there. */
  within?: HTMLElement | null
}) {
  const hero = stage.hero
  const fullscreenHint = useShortcutHint('fullscreen')
  if (!hero) return null
  const size = compact ? 'size-10' : 'size-8'
  return (
    <>
      {/* A phone has no room for either word; held upright it is sent the lighter picture anyway. */}
      {!compact && (hero.isLocal ? <ScreenModeMenu within={within} /> : <WatchQualityMenu within={within} />)}
      <span className="flex items-center gap-1 empty:hidden">
        {/* A phone shows what others draw and has no pen of its own. */}
        {stage.pen && !compact && <PenToggle pen={stage.pen} size={size} />}
        {!hero.isLocal && hero.audio && (
          <VolumePopover
            // A new stream starts from its own remembered volume.
            key={hero.identity}
            stream
            userId={hero.identity}
            name={stage.heroName}
            within={within}
            size={compact ? 40 : 32}
            shape="rounded-lg"
            className={`${tool} ${size} data-[popup-open]:bg-(--ts-raised) data-[popup-open]:text-(--ts-text)`}
          >
            {(volume) => <Icon icon={volumeIcon(volume)} />}
          </VolumePopover>
        )}
        {!hero.isLocal && !compact && <ZoomToggle size={size} />}
        {/* Someone else's screen only: my own would show itself, over and over. */}
        {!hero.isLocal && !within && canPopOut() && (
          <PopOutToggle identity={hero.identity} name={stage.heroName} size={size} />
        )}
        {onFullscreen && (
          <button
            type="button"
            aria-label={within ? 'Leave full screen' : 'Full screen'}
            title={`${within ? 'Leave full screen' : 'Full screen'}${fullscreenHint}`}
            onClick={onFullscreen}
            className={`${tool} ${size} outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent)`}
          >
            <Icon icon={within ? MinimizeScreenIcon : FullScreenIcon} />
          </button>
        )}
      </span>
    </>
  )
}

/**
 * Pops the screen out into a small window that stays on top (popOut.ts), and brings it back.
 * Pressed while that screen is out.
 */
function PopOutToggle({ identity, name, size }: { identity: string; name: string; size: string }) {
  const out = usePopOut()?.identity === identity
  const label = out ? 'Bring back the screen' : 'Pop out'
  return (
    <button
      type="button"
      aria-pressed={out}
      aria-label={label}
      title={out ? label : 'Pop out: keep watching anywhere'}
      onClick={() => (out ? bringBack() : void popOut(identity, name))}
      className={`${tool} ${size} outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent) ${
        out ? 'bg-(--ts-raised) !text-(--ts-accent)' : ''
      }`}
    >
      <Icon icon={out ? PictureInPictureExitIcon : PictureInPictureOnIcon} />
    </button>
  )
}

/**
 * A closer look: the shared screen at its own size, and back to the whole of it. The wheel and a
 * pinch do the same by degrees (ZoomView.tsx).
 */
function ZoomToggle({ size }: { size: string }) {
  const zoomed = useZoomed()
  // Popped out, the picture is not on the stage to look closer at.
  const out = usePopOut() !== null
  const label = zoomed ? 'Show the whole screen' : 'Zoom in'
  const toggle = () => {
    if (getZoom().scale > 1) return setZoom(WHOLE, true)
    const box = document.querySelector('[data-zoom]')
    const video = box?.querySelector('video')
    if (box && video) setZoom(ownSize(video.videoWidth, box.clientWidth), true)
  }
  return (
    <button
      type="button"
      aria-pressed={zoomed}
      aria-label={label}
      title={zoomed ? label : 'Zoom in: drag to move, Ctrl and scroll for more'}
      disabled={out}
      onClick={toggle}
      className={`${tool} ${size} outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent) disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent ${
        zoomed ? 'bg-(--ts-raised) !text-(--ts-accent)' : ''
      }`}
    >
      <Icon icon={zoomed ? ZoomOutAreaIcon : ZoomInAreaIcon} />
    </button>
  )
}

/** My pen for the screen on the stage: pressed while the pointer draws. Escape puts it down too. */
function PenToggle({ pen, size }: { pen: NonNullable<Stage['pen']>; size: string }) {
  const label = pen.on ? 'Stop drawing' : 'Draw on the screen'
  const hint = useShortcutHint('pen')
  return (
    <button
      type="button"
      aria-pressed={pen.on}
      aria-label={label}
      title={`${label}${hint}`}
      onClick={() => pen.set(!pen.on)}
      className={`${tool} ${size} outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent) ${
        pen.on ? 'bg-(--ts-raised) !text-(--ts-accent)' : ''
      }`}
    >
      <Icon icon={Edit02Icon} />
    </button>
  )
}

/**
 * My mic and deafen, for the full screen bar: the call's controls are out of sight there. They
 * say what they say at the bottom of the page: off is the crossed icon in the warning red, and
 * deafen crosses the mic too. A thin rule keeps them apart from the stream's own tools.
 */
export function CallToggles({ compact = false }: { compact?: boolean }) {
  const { muted, deafened, held } = useVoice()
  const muteHint = useShortcutHint('mute')
  const deafenHint = useShortcutHint('deafen')
  const micOff = muted || deafened || !!held
  const size = compact ? 'size-10' : 'size-8'
  const micLabel = held ? (held === 'muted' ? 'Muted by a manager' : 'Timed out') : micOff ? 'Unmute' : 'Mute'
  const deafenLabel = deafened ? 'Undeafen' : 'Deafen'
  const button = `${tool} ${size} outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent) disabled:cursor-default disabled:hover:bg-transparent`
  return (
    <>
      <span className="flex items-center gap-1">
        <button
          type="button"
          aria-pressed={micOff}
          aria-label={micLabel}
          title={held ? micLabel : `${micLabel}${muteHint}`}
          disabled={!!held}
          onClick={() => voice.setMuted(!micOff)}
          className={`${button} ${micOff ? '!text-(--ts-danger)' : ''}`}
        >
          <Icon icon={micOff ? MicOff01Icon : Mic01Icon} />
        </button>
        <button
          type="button"
          aria-pressed={deafened}
          aria-label={deafenLabel}
          title={`${deafenLabel}${deafenHint}`}
          onClick={() => voice.setDeafened(!deafened)}
          className={`${button} ${deafened ? '!text-(--ts-danger)' : ''}`}
        >
          <Icon icon={deafened ? HeadphoneMuteIcon : HeadphonesIcon} />
        </button>
      </span>
      <span aria-hidden className="h-4 w-px bg-white/15" />
    </>
  )
}
