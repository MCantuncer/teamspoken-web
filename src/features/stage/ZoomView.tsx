import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { getZoom, setZoom, useZoom } from './useZoom'
import { pan, WHOLE, zoomAt } from './zoom'

/** How much a wheel's step or a pinch zooms, and how far one event may take it. */
const WHEEL_RATE = 0.01
const WHEEL_MOST = 25
/** A wheel that counts in lines (Firefox with a mouse), in pixels. */
const LINE_PX = 16

/**
 * Someone's shared screen, as close as I want it: a wide monitor on a smaller screen is only
 * readable a part at a time. A pinch on a trackpad or Ctrl (Command) and the wheel zoom at the
 * pointer; zoomed in, a drag or a plain scroll moves the picture. Mine alone: nobody else's
 * picture changes. What is drawn on the screen lies inside, so it stays on the same things.
 *
 * The picture is really made larger, not stretched by a transform, so the browser scales the
 * video's own pixels once and drawn lines stay sharp.
 */
export function ZoomView({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const { zoom, gliding } = useZoom()
  const [held, setHeld] = useState(false)
  const last = useRef<{ x: number; y: number } | null>(null)
  const zoomed = zoom.scale > 1

  // Each screen starts whole.
  useEffect(() => () => setZoom(WHOLE), [])

  // Not React's onWheel, which cannot keep the browser from zooming the page instead.
  useEffect(() => {
    const element = box.current
    if (!element) return
    const onWheel = (event: WheelEvent) => {
      const zoom = getZoom()
      const closer = event.ctrlKey || event.metaKey
      if (!closer && zoom.scale === 1) return
      event.preventDefault()
      const { left, top, width, height } = element.getBoundingClientRect()
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE_PX : 1
      if (closer) {
        const step = Math.max(-WHEEL_MOST, Math.min(WHEEL_MOST, event.deltaY * unit))
        const at = { x: (event.clientX - left) / width, y: (event.clientY - top) / height }
        setZoom(zoomAt(zoom, Math.exp(-step * WHEEL_RATE), at))
      } else setZoom(pan(zoom, { x: (-event.deltaX * unit) / width, y: (-event.deltaY * unit) / height }))
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [])

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    // With my pen on, the picture is there to be drawn on.
    if (!zoomed || event.button !== 0 || (event.target as Element).closest('[data-pen]')) return
    event.currentTarget.setPointerCapture(event.pointerId)
    last.current = { x: event.clientX, y: event.clientY }
    setHeld(true)
  }
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!last.current) return
    const { width, height } = event.currentTarget.getBoundingClientRect()
    const by = { x: (event.clientX - last.current.x) / width, y: (event.clientY - last.current.y) / height }
    last.current = { x: event.clientX, y: event.clientY }
    setZoom(pan(getZoom(), by))
  }
  const letGo = () => {
    last.current = null
    setHeld(false)
  }

  const { scale, x, y } = zoom
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: moves the picture by hand; the zoom button is the keyboard's way in.
    <div
      ref={box}
      data-zoom={zoomed ? 'in' : 'whole'}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={letGo}
      onPointerCancel={letGo}
      className={`absolute inset-0 overflow-hidden rounded-[inherit] ${
        zoomed ? (held ? 'cursor-grabbing' : 'cursor-grab') : ''
      }`}
    >
      <div
        className={`absolute ${
          gliding
            ? 'transition-[left,top,width,height] duration-200 ease-out motion-reduce:transition-none'
            : ''
        }`}
        style={{
          width: `${scale * 100}%`,
          height: `${scale * 100}%`,
          left: `${(0.5 - x * scale) * 100}%`,
          top: `${(0.5 - y * scale) * 100}%`,
        }}
      >
        {children}
      </div>
    </div>
  )
}
