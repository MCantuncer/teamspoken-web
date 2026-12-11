import {
  FullScreenIcon,
  MinimizeScreenIcon,
  VolumeHighIcon,
  VolumeLowIcon,
  VolumeMute01Icon,
} from '@hugeicons/core-free-icons'
import { Icon } from '@/components/Icon'
import { ScreenModeMenu } from './ScreenModeMenu'
import type { Stage } from './useStage'
import { VolumePopover } from './VolumePopover'
import { WatchQualityMenu } from './WatchQualityMenu'

/** A quiet icon button, as the panels' "…" buttons are. `size-8` beside text, `size-10` on a phone. */
const tool =
  'ts-row grid shrink-0 cursor-pointer place-items-center rounded-lg text-(--ts-text-2) hover:bg-(--ts-raised) hover:text-(--ts-text)'

/**
 * What you can do with the stream on the stage, beside its title: over your own screen, how it
 * is sent; over someone else's, how much of it you take and how loud its sound is for you (when it
 * has any); and full screen.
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
  if (!hero) return null
  const size = compact ? 'size-10' : 'size-8'
  return (
    <>
      {/* A phone has no room for either word; held upright it is sent the lighter picture anyway. */}
      {!compact && (hero.isLocal ? <ScreenModeMenu within={within} /> : <WatchQualityMenu within={within} />)}
      <span className="flex items-center gap-1 empty:hidden">
        {!hero.isLocal && hero.audio && (
          <VolumePopover
            // A new stream starts from its own remembered volume.
            key={hero.identity}
            stream
            userId={hero.identity}
            name={stage.heroName}
            within={within}
            shape="rounded-lg"
            className={`${tool} ${size} data-[popup-open]:bg-(--ts-raised) data-[popup-open]:text-(--ts-text)`}
          >
            {(volume) => (
              <Icon icon={volume === 0 ? VolumeMute01Icon : volume < 50 ? VolumeLowIcon : VolumeHighIcon} />
            )}
          </VolumePopover>
        )}
        {onFullscreen && (
          <button
            type="button"
            aria-label={within ? 'Leave full screen' : 'Full screen'}
            title={within ? 'Leave full screen' : 'Full screen'}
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
