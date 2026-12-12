import { Logout02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react'

/** Every icon draws a 1.2 px line whatever its size, so a 14 px glyph matches a 16 px one. */
export const STROKE = 1.2

export function Icon({ icon, size = 16 }: { icon: IconSvgElement; size?: number }) {
  return <HugeiconsIcon icon={icon} size={size} strokeWidth={STROKE} absoluteStrokeWidth aria-hidden />
}

/**
 * Leave: a door with the way out, since you leave a room, not hang up a phone. Its own colour:
 * the glass sets the button's text colour from its tone.
 */
export function LeaveIcon() {
  return (
    <span className="grid text-(--ts-danger)">
      <HugeiconsIcon icon={Logout02Icon} size={18} strokeWidth={STROKE} absoluteStrokeWidth aria-hidden />
    </span>
  )
}

/** The droplet's arrow, leaning forward now and then while the action button waits. */
export function NudgeArrow() {
  return (
    <svg
      aria-hidden
      className="ts-nudge"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  )
}
