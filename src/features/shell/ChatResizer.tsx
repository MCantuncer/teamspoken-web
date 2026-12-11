import { type KeyboardEvent, type PointerEvent, useRef } from 'react'
import { CHAT_WIDTH, clampChatWidth, setChatColumn, useChatColumn } from './chatColumn'

const STEP = 16

/**
 * The gap left of the chat is its handle: drag it to widen or narrow the chat, or use the arrow
 * keys once it has focus. Double-click puts the chat back to its usual width. A thin line shows
 * where it is on hover and while dragging.
 */
export function ChatResizer() {
  const { width } = useChatColumn()
  const drag = useRef<{ x: number; width: number } | null>(null)
  const current = clampChatWidth(width)

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { x: event.clientX, width: current }
  }
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return
    // The handle is on the chat's left: moving left widens it.
    setChatColumn({ width: clampChatWidth(drag.current.width + drag.current.x - event.clientX) })
  }
  const onPointerUp = () => {
    drag.current = null
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next =
      event.key === 'ArrowLeft'
        ? current + STEP
        : event.key === 'ArrowRight'
          ? current - STEP
          : event.key === 'Home'
            ? CHAT_WIDTH.min
            : event.key === 'End'
              ? CHAT_WIDTH.max
              : null
    if (next === null) return
    event.preventDefault()
    setChatColumn({ width: clampChatWidth(next) })
  }

  return (
    // biome-ignore lint/a11y/useSemanticElements: a focusable, valued separator is the ARIA pattern for a splitter; <hr> cannot take focus.
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize chat"
      aria-valuemin={CHAT_WIDTH.min}
      aria-valuemax={CHAT_WIDTH.max}
      aria-valuenow={current}
      tabIndex={0}
      data-resizer
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={() => setChatColumn({ width: CHAT_WIDTH.default })}
      onKeyDown={onKeyDown}
      className="group absolute inset-y-0 -left-3 z-10 flex w-3 cursor-col-resize touch-none justify-center outline-none"
    >
      <span
        aria-hidden
        className="my-4 w-0.5 rounded-full bg-(--ts-accent) opacity-0 transition-opacity duration-150 group-hover:opacity-40 group-focus-visible:opacity-100 group-active:opacity-70"
      />
    </div>
  )
}
