import { useEffect, useRef } from 'react'
import type { Member } from '@/api/types'
import { Face } from '@/components/Face'
import { optionId } from './emoji/EmojiSuggestions'

/**
 * The channel's people who match the @query, over the composer: the emoji list's surface, place
 * and keys. The field keeps focus: arrows move, Enter or Tab picks, Escape closes.
 */
export function MentionSuggestions({
  id,
  query,
  people,
  active,
  onActive,
  onPick,
}: {
  id: string
  query: string
  people: Member[]
  active: number
  onActive: (index: number) => void
  onPick: (member: Member) => void
}) {
  const list = useRef<HTMLDivElement>(null)

  // The highlighted row stays in view when the list is short of room and scrolls.
  useEffect(() => {
    list.current?.querySelector(`#${CSS.escape(optionId(id, active))}`)?.scrollIntoView({ block: 'nearest' })
  }, [id, active])

  return (
    <div className="ts-menu ts-suggest absolute inset-x-0 bottom-full z-20 mb-2 flex flex-col rounded-[12px] p-1">
      <p className="flex h-7 shrink-0 items-center px-3 text-[12px] text-(--ts-text-3)">
        <span>{query ? 'People matching' : 'People in this channel'}</span>
        {query && <span className="ml-1 truncate text-(--ts-text-2)">@{query}</span>}
      </p>
      <div
        ref={list}
        id={id}
        role="listbox"
        aria-label="People"
        className="min-h-0 overflow-y-auto [scrollbar-width:thin]"
      >
        {people.map((member, index) => (
          // biome-ignore lint/a11y/useKeyWithClickEvents: the field keeps focus; its keys move and pick.
          <div
            key={member.id}
            id={optionId(id, index)}
            role="option"
            tabIndex={-1}
            aria-selected={index === active}
            data-row
            onPointerDown={(event) => event.preventDefault()}
            onPointerMove={(event) => event.pointerType === 'mouse' && index !== active && onActive(index)}
            onClick={() => onPick(member)}
            className="ts-row flex h-10 cursor-pointer items-center gap-3 rounded-lg px-3 select-none aria-selected:bg-white/[0.07]"
          >
            <Face userId={member.id} name={member.nickname} size={24} />
            <span className="truncate text-[13px] text-(--ts-text)">{member.nickname}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
