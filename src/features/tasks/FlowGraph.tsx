import { Add01Icon, MinusSignIcon, PlusSignIcon } from '@hugeicons/core-free-icons'
import { type PointerEvent, useEffect, useRef, useState } from 'react'
import { Icon } from '@/components/Icon'
import type { Category, FlowDraft, FlowStatus } from './api'
import { MAX_STATUSES } from './flow'

export type Arrow = { from: string; to: string }

const W = 160
const H = 48
const GAP = 48
const BAND = 136
const TOP = 44
const LEFT = 32
const PARTS: Category[] = ['todo', 'doing', 'done']
const PART_NAMES: Record<Category, string> = { todo: 'To do', doing: 'In progress', done: 'Done' }
const ZOOMS = [0.6, 0.7, 0.8, 0.9, 1, 1.2] as const

type Box = { x: number; y: number; part: number; column: number }

/**
 * Where each status sits: its part is its band, top to bottom, and each status has a column of its
 * own in flow order, so the flow steps down to the right and no line has to cross a card.
 */
function layout(statuses: FlowStatus[]) {
  const boxes = new Map<string, Box>()
  statuses.forEach((status, column) => {
    const part = PARTS.indexOf(status.category)
    boxes.set(status.ref, { x: LEFT + column * (W + GAP), y: part * BAND + TOP, part, column })
  })
  return {
    boxes,
    width: Math.max(640, LEFT * 2 + statuses.length * (W + GAP) - GAP + 48),
    height: BAND * PARTS.length,
  }
}

const R = 10

/**
 * The line of an arrow. Down to a later part: straight down from the card, then a rounded turn
 * into the target's left side. Back up to an earlier part: out of the left side, then up into the
 * target's bottom (kept beside the line down, so a pair both ways reads as two). Within a part, the
 * next card is a straight line; further along arcs over, back along arcs under.
 */
function pathOf(from: Box, to: Box) {
  if (to.part > from.part) {
    const sx = from.x + W / 2 - 12
    const ey = to.y + H / 2 - 8
    return `M ${sx} ${from.y + H} L ${sx} ${ey - R} Q ${sx} ${ey} ${sx + R} ${ey} L ${to.x - 2} ${ey}`
  }
  if (to.part < from.part) {
    const sy = from.y + H / 2 + 8
    const ex = to.x + W / 2 + 12
    return `M ${from.x} ${sy} L ${ex + R} ${sy} Q ${ex} ${sy} ${ex} ${sy - R} L ${ex} ${to.y + H + 2}`
  }
  const curve = (sx: number, sy: number, ex: number, ey: number, lift: number) =>
    `M ${sx} ${sy} C ${sx} ${sy + lift}, ${ex} ${ey + lift}, ${ex} ${ey}`
  if (to.column === from.column + 1) return `M ${from.x + W} ${from.y + H / 2} L ${to.x - 2} ${to.y + H / 2}`
  if (to.column > from.column) return curve(from.x + W * 0.7, from.y, to.x + W * 0.3, to.y - 2, -38)
  return curve(from.x + W * 0.3, from.y + H, to.x + W * 0.7, to.y + H + 2, 38)
}

const dotTone: Record<Category, string> = {
  todo: 'bg-white/45',
  doing: 'bg-(--ts-accent)/70',
  done: 'bg-(--ts-accent)',
}

const toolButton =
  'flex h-8 min-w-8 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2 text-[13px] text-(--ts-text-2) outline-none transition-colors hover:bg-white/[0.07] hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:bg-white/[0.1] disabled:cursor-default disabled:opacity-40'

/**
 * The flow as a map: a band for each part, a card for each status, and the moves between them as
 * arrows. Admins draw an arrow by dragging from the dot on a card's right edge to another card (or
 * by pressing the dot, then the card); a card or an arrow pressed opens it beside the map.
 */
export function FlowGraph({
  draft,
  counts,
  selected,
  arrow,
  admin,
  onSelect,
  onSelectArrow,
  onConnect,
  onAdd,
}: {
  draft: FlowDraft
  counts: Map<string, number>
  selected: string | undefined
  arrow: Arrow | null
  admin: boolean
  onSelect: (ref: string) => void
  onSelectArrow: (arrow: Arrow) => void
  onConnect: (arrow: Arrow) => void
  onAdd: () => void
}) {
  const { boxes, width, height } = layout(draft.statuses)
  const [zoom, setZoom] = useState<(typeof ZOOMS)[number]>(1)
  const scroller = useRef<HTMLDivElement>(null)
  // Opens zoomed so the whole flow fits across, down to 70%; past that it pans.
  const fitted = useRef(false)
  useEffect(() => {
    const room = scroller.current?.clientWidth
    if (fitted.current || !room) return
    fitted.current = true
    setZoom([...ZOOMS].reverse().find((each) => each >= 0.7 && each <= 1 && width * each <= room) ?? 0.7)
  }, [width])
  const [drawing, setDrawing] = useState<{ from: string; x: number; y: number; moved: boolean } | null>(null)
  const [picking, setPicking] = useState<string | null>(null)
  const canvas = useRef<HTMLDivElement>(null)
  const byRef = new Map(draft.statuses.map((each) => [each.ref, each]))

  // Escape lets go of an arrow being drawn before it leaves the page.
  useEffect(() => {
    if (!picking && !drawing) return
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopImmediatePropagation()
      setPicking(null)
      setDrawing(null)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [picking, drawing])

  const point = (event: PointerEvent) => {
    const rect = canvas.current?.getBoundingClientRect()
    return rect
      ? { x: (event.clientX - rect.left) / zoom, y: (event.clientY - rect.top) / zoom }
      : { x: 0, y: 0 }
  }
  const statusAt = (x: number, y: number) =>
    [...boxes].find(([, box]) => x >= box.x && x <= box.x + W && y >= box.y && y <= box.y + H)?.[0]
  const connect = (from: string, to: string | undefined) => {
    if (to && to !== from) onConnect({ from, to })
  }
  const pick = (ref: string) => {
    if (picking) {
      connect(picking, ref)
      setPicking(null)
      return
    }
    onSelect(ref)
  }
  const target = drawing ? statusAt(drawing.x, drawing.y) : undefined
  const drawingTo = target && target !== drawing?.from ? byRef.get(target) : undefined
  const hint = drawing
    ? drawingTo
      ? `Release on ${drawingTo.name} to connect`
      : 'Drop on a status to connect'
    : picking
      ? `Pick where ${byRef.get(picking)?.name ?? 'it'} moves to · Esc to stop`
      : undefined

  const edges = draft.statuses.flatMap((status) =>
    status.moves.map((to) => ({ from: status.ref, to })).filter((each) => boxes.has(each.to)),
  )

  return (
    <div className="relative flex min-h-[360px] flex-1 flex-col overflow-hidden rounded-[16px] border border-(--ts-line) bg-[radial-gradient(rgb(255_255_255/0.06)_1px,transparent_1px)] bg-size-[18px_18px]">
      <div ref={scroller} className="min-h-0 flex-1 overflow-auto" data-flow-graph data-audit-scroll-x>
        <div style={{ width: width * zoom, height: height * zoom + 64 }}>
          <div
            ref={canvas}
            className="relative origin-top-left"
            style={{ width, height, transform: `scale(${zoom})` }}
          >
            {PARTS.map((category, part) => (
              <div
                key={category}
                className={`absolute inset-x-0 ${part ? 'border-t border-(--ts-line)' : ''}`}
                style={{ top: part * BAND, height: BAND }}
              >
                <span className="absolute top-2.5 right-4 flex items-center gap-2 text-[13px] leading-4 text-(--ts-text-3)">
                  <span aria-hidden className={`size-1.5 rounded-full ${dotTone[category]}`} />
                  {PART_NAMES[category]}
                </span>
              </div>
            ))}
            <svg
              aria-label="Moves"
              className="absolute inset-0 overflow-visible"
              width={width}
              height={height}
            >
              <defs>
                {(['rest', 'on'] as const).map((tone) => (
                  <marker
                    key={tone}
                    id={`flow-head-${tone}`}
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="7"
                    markerHeight="7"
                    orient="auto-start-reverse"
                  >
                    <path
                      d="M 1 1.5 L 8 5 L 1 8.5"
                      fill="none"
                      stroke={tone === 'on' ? 'var(--ts-accent)' : 'rgb(255 255 255 / 0.4)'}
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </marker>
                ))}
              </defs>
              {edges.map((edge) => {
                const from = boxes.get(edge.from)
                const to = boxes.get(edge.to)
                if (!from || !to) return null
                const d = pathOf(from, to)
                const on =
                  (arrow?.from === edge.from && arrow.to === edge.to) ||
                  (!arrow && (selected === edge.from || selected === edge.to))
                const label = `Arrow from ${byRef.get(edge.from)?.name} to ${byRef.get(edge.to)?.name}`
                const open = () => onSelectArrow(edge)
                return (
                  // A pointer shortcut only: the same moves are set from the keyboard in the status
                  // editor's "Can move to".
                  // biome-ignore lint/a11y/noStaticElementInteractions: see above.
                  // biome-ignore lint/a11y/useKeyWithClickEvents: see above.
                  <g
                    key={`${edge.from}-${edge.to}`}
                    onClick={open}
                    className="group cursor-pointer"
                    data-flow-arrow={label}
                  >
                    <title>{label}</title>
                    <path d={d} fill="none" stroke="transparent" strokeWidth="16" />
                    <path
                      d={d}
                      fill="none"
                      strokeWidth={on ? 1.6 : 1.2}
                      strokeLinecap="round"
                      markerEnd={`url(#flow-head-${on ? 'on' : 'rest'})`}
                      className={`transition-[stroke] ${
                        on ? 'stroke-(--ts-accent)' : 'stroke-white/30 group-hover:stroke-white/60'
                      }`}
                    />
                  </g>
                )
              })}
              {drawing && (
                <path
                  d={(() => {
                    const from = boxes.get(drawing.from)
                    if (!from) return ''
                    const sx = from.x + W
                    const sy = from.y + H / 2
                    const mid = (sx + drawing.x) / 2
                    return `M ${sx} ${sy} C ${mid} ${sy}, ${mid} ${drawing.y}, ${drawing.x} ${drawing.y}`
                  })()}
                  fill="none"
                  stroke="var(--ts-accent)"
                  strokeWidth="1.6"
                  strokeDasharray="5 5"
                  strokeLinecap="round"
                  markerEnd="url(#flow-head-on)"
                  pointerEvents="none"
                />
              )}
            </svg>
            {draft.statuses.map((status) => {
              const box = boxes.get(status.ref)
              if (!box) return null
              const count = counts.get(status.ref) ?? 0
              const isOn = selected === status.ref && !arrow
              const lit = drawingTo?.ref === status.ref || (picking && picking !== status.ref)
              return (
                <div
                  key={status.ref}
                  className="group/node absolute"
                  style={{ left: box.x, top: box.y, width: W, height: H }}
                  data-flow-node={status.name}
                >
                  <button
                    type="button"
                    onClick={() => pick(status.ref)}
                    aria-pressed={isOn}
                    className={`flex size-full cursor-pointer items-center gap-2.5 rounded-[12px] border bg-(--ts-raised) px-3.5 text-left text-[14px] outline-none transition-[border-color,box-shadow] focus-visible:ring-2 focus-visible:ring-(--ts-accent) ${
                      isOn
                        ? 'border-(--ts-accent)/60 shadow-[0_0_0_3px_color-mix(in_srgb,var(--ts-accent)_14%,transparent)]'
                        : lit
                          ? 'border-(--ts-accent)/45 border-dashed'
                          : 'border-white/10 hover:border-white/20'
                    }`}
                  >
                    <span
                      aria-hidden
                      className={`size-2 shrink-0 rounded-full ${dotTone[status.category]}`}
                    />
                    <span className="min-w-0 flex-1 truncate">{status.name}</span>
                    <span className="shrink-0 text-[12px] text-(--ts-text-3) tabular-nums">{count}</span>
                  </button>
                  {status.moves.length === 0 && (
                    <span className="pointer-events-none absolute bottom-full left-0 mb-1.5 rounded-full border border-dashed border-white/15 px-2.5 text-[11px] leading-[18px] whitespace-nowrap text-(--ts-text-3)">
                      Moves to any status
                    </span>
                  )}
                  {admin && (
                    <button
                      type="button"
                      aria-label={`Draw an arrow from ${status.name}`}
                      title="Drag to a status, or press then pick one"
                      onPointerDown={(event) => {
                        event.preventDefault()
                        event.currentTarget.setPointerCapture(event.pointerId)
                        setPicking(null)
                        setDrawing({ from: status.ref, ...point(event), moved: false })
                      }}
                      onPointerMove={(event) => {
                        if (!drawing) return
                        setDrawing({ ...drawing, ...point(event), moved: true })
                      }}
                      onPointerUp={(event) => {
                        if (!drawing) return
                        const at = point(event)
                        if (drawing.moved) connect(drawing.from, statusAt(at.x, at.y))
                        else setPicking(drawing.from)
                        setDrawing(null)
                      }}
                      onKeyDown={(event) => {
                        if (event.key !== 'Enter' && event.key !== ' ') return
                        event.preventDefault()
                        setPicking(picking === status.ref ? null : status.ref)
                      }}
                      // Stays a full 32 px target whatever the zoom.
                      style={{ width: 32 / zoom, height: 32 / zoom, right: -16 / zoom }}
                      className="absolute top-1/2 grid -translate-y-1/2 cursor-crosshair touch-none place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent)"
                      data-flow-handle
                    >
                      <span
                        className={`size-2.5 rounded-full border-[1.5px] bg-(--ts-raised) transition-[border-color,scale] group-hover/node:scale-125 ${
                          picking === status.ref || drawing?.from === status.ref
                            ? 'scale-125 border-(--ts-accent)'
                            : 'border-white/35 group-hover/node:border-(--ts-accent)'
                        }`}
                      />
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>
      <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-wrap items-end gap-2">
        <div
          className="pointer-events-auto flex items-center gap-0.5 rounded-full border border-(--ts-line) bg-(--ts-raised) p-1 shadow-[0_6px_20px_rgb(0_0_0/0.35)]"
          data-flow-tools
        >
          {admin && (
            <>
              <button
                type="button"
                onClick={onAdd}
                disabled={draft.statuses.length >= MAX_STATUSES}
                className={`${toolButton} pr-3`}
              >
                <Icon icon={Add01Icon} size={14} />
                Status
              </button>
              <span aria-hidden className="mx-1 h-4 w-px bg-(--ts-line)" />
            </>
          )}
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => setZoom(ZOOMS[Math.max(0, ZOOMS.indexOf(zoom) - 1)] ?? 1)}
            disabled={zoom === ZOOMS[0]}
            className={toolButton}
          >
            <Icon icon={MinusSignIcon} size={14} />
          </button>
          <span className="w-12 text-center text-[12px] text-(--ts-text-2) tabular-nums" aria-live="polite">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => setZoom(ZOOMS[Math.min(ZOOMS.length - 1, ZOOMS.indexOf(zoom) + 1)] ?? 1)}
            disabled={zoom === ZOOMS[ZOOMS.length - 1]}
            className={toolButton}
          >
            <Icon icon={PlusSignIcon} size={14} />
          </button>
        </div>
        {hint && (
          <span
            className="rounded-full border border-(--ts-line) bg-(--ts-raised) px-3 text-[12px] leading-8 text-(--ts-text-2)"
            role="status"
            data-flow-hint
          >
            {hint}
          </span>
        )}
      </div>
    </div>
  )
}
