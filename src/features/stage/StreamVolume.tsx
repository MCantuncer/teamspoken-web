import { type KeyboardEvent, useEffect, useRef, useState } from 'react'
import { Icon } from '@/components/Icon'
import { useVolume, VolumeSlider, volumeIcon } from './volume'

/** How long the slider stays after the pointer has left it, and how long it takes to fold away. */
const LINGER_MS = 400
const FOLD_MS = 200
const STEP = 5

type Props = {
  userId: string
  /** Whose screen it is, as the stage names it: "Leo’s screen". */
  name: string
  /** The look and size of the speaker, the same as the tools beside it. */
  className: string
}

/**
 * The sound of someone's shared screen, for me alone, as a video player has it: a speaker beside
 * the stream's title, and a slider that unfolds from it while the pointer is on it. The speaker
 * silences the stream and brings it back. No words and no card: the picture stays the subject.
 *
 * A mouse opens the slider by pointing, the keyboard by focus (and the arrow keys change the
 * level from the speaker itself). A touch has neither, so its first tap opens the slider and the
 * next ones mute; a tap anywhere else folds it away.
 */
export function StreamVolume({ userId, name, className }: Props) {
  const { volume, set, toggle } = useVolume(userId, true)
  const [open, setOpen] = useState(false)
  // The slider is in the page while it is open and while it folds away.
  const [present, setPresent] = useState(false)
  const root = useRef<HTMLSpanElement>(null)
  const linger = useRef<ReturnType<typeof setTimeout>>(undefined)
  const openAtPress = useRef(false)

  const show = () => {
    clearTimeout(linger.current)
    setPresent(true)
    setOpen(true)
  }
  const hideSoon = () => {
    clearTimeout(linger.current)
    linger.current = setTimeout(() => setOpen(false), LINGER_MS)
  }
  useEffect(() => () => clearTimeout(linger.current), [])

  useEffect(() => {
    if (open) {
      const outside = (event: PointerEvent) => {
        if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
      }
      document.addEventListener('pointerdown', outside)
      return () => document.removeEventListener('pointerdown', outside)
    }
    const timer = setTimeout(() => setPresent(false), FOLD_MS)
    return () => clearTimeout(timer)
  }, [open])

  const onKeyDown = (event: KeyboardEvent) => {
    // On the speaker itself; the slider has its own keys.
    if (!(event.target instanceof HTMLButtonElement)) return
    const up = event.key === 'ArrowUp' || event.key === 'ArrowRight'
    const down = event.key === 'ArrowDown' || event.key === 'ArrowLeft'
    if (!up && !down) return
    event.preventDefault()
    show()
    set(volume + (up ? STEP : -STEP))
  }

  const muted = volume === 0
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the group only watches its controls: pointing at them or focusing them unfolds the slider.
    <span
      ref={root}
      data-stream-volume
      data-open={open || undefined}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') show()
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse') hideSoon()
      }}
      onFocus={show}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) hideSoon()
      }}
      onKeyDown={onKeyDown}
      className={`ts-row flex items-center rounded-lg ${open ? 'bg-(--ts-raised)' : ''}`}
    >
      <span className="ts-volume-fold" data-open={open || undefined}>
        {present && (
          <span className="block w-28">
            <VolumeSlider label={`Volume of ${name}`} value={volume} onChange={set} />
          </span>
        )}
      </span>
      <button
        type="button"
        aria-label={muted ? `Unmute ${name}` : `Mute ${name}`}
        aria-pressed={muted}
        title={muted ? 'Unmute stream' : 'Mute stream'}
        onPointerDown={() => {
          openAtPress.current = open
        }}
        onClick={(event) => {
          // A press from the keyboard has no pointer to open the slider first: it mutes, and the
          // slider shows what happened.
          if (event.detail === 0 || openAtPress.current) toggle()
          show()
        }}
        className={`${className} outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent) ${
          open ? 'text-(--ts-text)' : ''
        }`}
      >
        <Icon icon={volumeIcon(volume)} />
      </button>
    </span>
  )
}
