import { Popover, PopoverContent, PopoverTrigger } from '@ui-sdk/react/popover'
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from '@ui-sdk/react/slider'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Icon } from '@/components/Icon'
import { useVolume, volumeIcon } from './volume'

type Props = {
  userId: string
  /** Whose volume it is, for its name: the person, or their screen. */
  name: string
  /** The sound of their shared screen instead of their voice. */
  stream?: boolean
  /** The trigger's content. A function gets the volume (0 to 100), to draw it. */
  children: ReactNode | ((volume: number) => ReactNode)
  /** The trigger's corners: a pill around a chip, a soft square around a portrait. */
  shape?: string
  /** The trigger's own look, in place of the quiet highlight a chip gets. */
  className?: string
  /** Where the popup is put in the page: the element in full screen, so it shows there. */
  within?: HTMLElement | null
  /** How large the capsule's speaker is, in px: 40 on a phone. The stream's is its trigger's size. */
  size?: 32 | 40
  /** A chip with the person's face at its start: the capsule stands over the face, not the name. */
  overFace?: boolean
}

/** How long the pointer rests on the stream's speaker before its capsule opens, and how long after leaving it goes. */
const HOVER_MS = 120
const LEAVE_MS = 220
/** The pointer counts as on the capsule this many px around it. */
const REACH = 4
/** Where the middle of the face is in a person's chip (PeopleStrip.tsx): 12 px in, 24 px wide. */
const FACE_MIDDLE = 24

/**
 * Per-person volume, remembered on this device: a person's voice (their chip is the trigger) or
 * the sound of their shared screen (the speaker beside the stream's title).
 *
 * It is one slim capsule: a speaker that mutes, a thin track with a small thumb, and the level as
 * a number. Over a person it stands above them, the speaker nearest. The stream's grows down out
 * of the speaker that opens it, whose place its own speaker takes, so pressing the speaker again
 * mutes; resting the pointer on that speaker opens it as well, so one press mutes and one drag
 * sets the level.
 */
export function VolumePopover({
  userId,
  name,
  stream = false,
  children,
  shape = 'rounded-full',
  className = 'hover:bg-white/[0.04]',
  within,
  size = 32,
  overFace = false,
}: Props) {
  const { volume, set, toggle } = useVolume(userId, stream)
  const [open, setOpen] = useState(false)
  const capsule = useRef<HTMLDivElement>(null)
  // The stream's capsule goes when the mouse has left it, also after something in it was pressed
  // (the popover by itself would then stay until a press elsewhere). It goes by where the pointer
  // is, not by one leave event, so a held thumb keeps it wherever the pointer goes, and it goes
  // when the thumb is let go somewhere else. Only a mouse that opened it or has been on it closes
  // it: opened from the keyboard, it stays until Escape.
  const held = useRef(false)
  const byMouse = useRef(false)
  // The thumb's focus ring is the keyboard's alone: shown once the capsule was opened from the
  // keyboard or a key was pressed in it, until the pointer presses in it.
  const [keys, setKeys] = useState(false)
  const leaving = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    if (!open) return
    let at: { x: number; y: number } | null = null
    const inside = () => {
      const box = capsule.current?.getBoundingClientRect()
      return (
        !box ||
        !at ||
        (at.x >= box.left - REACH &&
          at.x <= box.right + REACH &&
          at.y >= box.top - REACH &&
          at.y <= box.bottom + REACH)
      )
    }
    const stay = () => {
      if (leaving.current) clearTimeout(leaving.current)
      leaving.current = null
    }
    const follow = (event: PointerEvent) => {
      if (!stream || event.pointerType !== 'mouse') return
      at = { x: event.clientX, y: event.clientY }
      if (held.current) return
      if (inside()) {
        if (capsule.current) byMouse.current = true
        stay()
      } else if (byMouse.current)
        leaving.current ??= setTimeout(() => {
          leaving.current = null
          // Asked again when the time is up: the capsule may have only just been put in its place.
          if (!held.current && !inside()) setOpen(false)
        }, LEAVE_MS)
    }
    const release = (event: PointerEvent) => {
      if (!held.current) return
      held.current = false
      follow(event)
    }
    const inCapsule = (event: Event) =>
      event.target instanceof Node && capsule.current?.contains(event.target)
    const typed = (event: KeyboardEvent) => inCapsule(event) && setKeys(true)
    const pressed = (event: PointerEvent) => inCapsule(event) && setKeys(false)
    window.addEventListener('pointermove', follow)
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    window.addEventListener('keydown', typed, true)
    window.addEventListener('pointerdown', pressed, true)
    return () => {
      held.current = false
      byMouse.current = false
      stay()
      window.removeEventListener('pointermove', follow)
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
      window.removeEventListener('keydown', typed, true)
      window.removeEventListener('pointerdown', pressed, true)
    }
  }, [open, stream])

  const whose = `${stream ? 'of' : 'for'} ${name}`
  const muted = volume === 0
  return (
    <Popover
      open={open}
      onOpenChange={(next, details) => {
        if (!next && held.current) return details.cancel()
        if (next) {
          byMouse.current = details.source === 'mouse'
          setKeys(details.source === 'keyboard')
        }
        setOpen(next)
      }}
      openOnHover={stream}
      delay={HOVER_MS}
      closeDelay={LEAVE_MS}
    >
      <PopoverTrigger
        aria-label={`Volume ${whose}, ${volume}%`}
        title={stream ? 'Stream volume' : undefined}
        className={`${shape} outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent) ${className}`}
      >
        {typeof children === 'function' ? children(volume) : children}
      </PopoverTrigger>
      <PopoverContent
        aria-label={`Volume ${whose}`}
        container={within ?? undefined}
        side={stream ? 'bottom' : 'top'}
        // Over a chip's face: the face's middle is 24 px in, the capsule's 20 + 1 px of border.
        align={overFace ? 'start' : 'center'}
        alignOffset={overFace ? FACE_MIDDLE - (size + 8) / 2 : 0}
        // The stream's capsule starts over its speaker: its own speaker lands exactly on it.
        sideOffset={stream ? -(size + 4) : 8}
        initialFocus="input[type=range]"
        className="group ts-menu z-50 rounded-full outline-none"
      >
        {/* The speaker is at the end nearest whatever the capsule belongs to, the number at the far end. */}
        <div
          ref={capsule}
          style={{ width: size + 6 }}
          className="flex flex-col items-center gap-1 p-[3px] group-data-[side=bottom]:pb-[7px] group-data-[side=top]:flex-col-reverse group-data-[side=top]:pt-[7px]"
        >
          <button
            type="button"
            aria-pressed={muted}
            aria-label={muted ? `Unmute ${name}` : `Mute ${name}`}
            title={muted ? 'Unmute' : 'Mute'}
            onClick={toggle}
            onPointerDown={(event) => {
              if (event.pointerType === 'mouse') byMouse.current = true
            }}
            style={{ width: size, height: size }}
            className={`ts-row grid shrink-0 cursor-pointer place-items-center rounded-full outline-none hover:bg-white/[0.07] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) ${
              muted ? 'text-(--ts-text-3)' : 'text-(--ts-text-2)'
            }`}
          >
            <Icon icon={volumeIcon(volume)} />
          </button>
          <Slider
            orientation="vertical"
            value={volume}
            onValueChange={(value) => set(value)}
            largeStep={10}
            format={{ style: 'unit', unit: 'percent' }}
            className="w-full"
          >
            <SliderControl
              className="ts-volume"
              data-keys={keys ? '' : undefined}
              onPointerDown={(event) => {
                held.current = true
                if (event.pointerType === 'mouse') byMouse.current = true
              }}
            >
              <SliderTrack className="ts-volume-track">
                <SliderIndicator className="ts-volume-fill" />
                <SliderThumb aria-label={`Volume ${whose}`} className="ts-volume-thumb" />
              </SliderTrack>
            </SliderControl>
          </Slider>
          <output aria-hidden className="ts-mono leading-4 text-(--ts-text-2) select-none">
            {volume}
          </output>
        </div>
      </PopoverContent>
    </Popover>
  )
}
