import { useEffect, useRef } from 'react'
import { Emoji } from './FluentEmoji'
import type { Match } from './search'

/**
 * The emoji that match the :query, over the composer, Discord's pattern on the app's raised
 * surface (elevation 2, like a menu). The field keeps focus and the keyboard: arrows move, Enter
 * or Tab picks, Escape closes. A tap or click picks without taking focus, so a phone's keyboard
 * stays up.
 */
export function EmojiSuggestions({
  id,
  query,
  matches,
  active,
  onActive,
  onPick,
}: {
  id: string
  query: string
  matches: Match[]
  active: number
  onActive: (index: number) => void
  onPick: (match: Match) => void
}) {
  const list = useRef<HTMLDivElement>(null)

  // The highlighted row stays in view when the list is short of room and scrolls.
  useEffect(() => {
    list.current?.querySelector(`#${CSS.escape(optionId(id, active))}`)?.scrollIntoView({ block: 'nearest' })
  }, [id, active])

  return (
    <div className="ts-menu ts-suggest absolute inset-x-0 bottom-full z-20 mb-2 flex flex-col rounded-[12px] p-1">
      <p className="flex h-7 shrink-0 items-center px-3 text-[12px] text-(--ts-text-3)">
        <span>Emoji matching</span>
        <span className="ml-1 truncate text-(--ts-text-2)">:{query}</span>
      </p>
      <div
        ref={list}
        id={id}
        role="listbox"
        aria-label="Emoji"
        className="min-h-0 overflow-y-auto [scrollbar-width:thin]"
      >
        {matches.map((match, index) => (
          // biome-ignore lint/a11y/useKeyWithClickEvents: the field keeps focus; its keys move and pick.
          <div
            key={match.char}
            id={optionId(id, index)}
            role="option"
            tabIndex={-1}
            aria-selected={index === active}
            data-row
            onPointerDown={(event) => event.preventDefault()}
            onPointerMove={(event) => event.pointerType === 'mouse' && index !== active && onActive(index)}
            onClick={() => onPick(match)}
            className="ts-row flex h-10 cursor-pointer items-center gap-3 rounded-lg px-3 select-none aria-selected:bg-white/[0.07]"
          >
            <span aria-hidden className="flex w-6 justify-center text-[20px] leading-none">
              <Emoji char={match.char} className="size-6" />
            </span>
            <span className="truncate text-[13px] text-(--ts-text)">:{match.name}:</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export const optionId = (list: string, index: number) => `${list}-${index}`
