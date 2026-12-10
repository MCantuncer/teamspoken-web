import { FullScreenIcon, VolumeHighIcon, VolumeLowIcon, VolumeMute01Icon } from '@hugeicons/core-free-icons'
import { Icon } from '@/components/Icon'
import { ScreenModeMenu } from './ScreenModeMenu'
import type { Stage } from './useStage'
import { VolumePopover } from './VolumePopover'

/** A quiet icon button, as the panels' "…" buttons are. `size-8` beside text, `size-10` on a phone. */
const tool =
  'ts-row grid shrink-0 cursor-pointer place-items-center rounded-lg text-(--ts-text-2) hover:bg-(--ts-raised) hover:text-(--ts-text)'

/**
 * What you can do with the stream on the stage, beside its title: over your own screen, how it
 * is sent; over someone else's, how loud its sound is for you (when it has any); and full screen.
 */
export function StreamTools({
  stage,
  onFullscreen,
  compact = false,
}: {
  stage: Stage
  /** Left out where the browser has no full screen. */
  onFullscreen?: () => void
  compact?: boolean
}) {
  const hero = stage.hero
  if (!hero) return null
  const size = compact ? 'size-10' : 'size-8'
  return (
    <>
      {hero.isLocal && !compact && <ScreenModeMenu />}
      <span className="flex items-center gap-1 empty:hidden">
        {!hero.isLocal && hero.audio && (
          <VolumePopover
            // A new stream starts from its own remembered volume.
            key={hero.identity}
            stream
            userId={hero.identity}
            name={stage.heroName}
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
            aria-label="Full screen"
            title="Full screen"
            onClick={onFullscreen}
            className={`${tool} ${size} outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent)`}
          >
            <Icon icon={FullScreenIcon} />
          </button>
        )}
      </span>
    </>
  )
}
