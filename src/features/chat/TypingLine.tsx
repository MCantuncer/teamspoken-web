import type { Member } from '@/api/types'
import { useTyping } from '@/realtime/typing'
import { typingText } from '@/realtime/typingText'

/**
 * "Maya is typing…" just over the composer. It takes a line of its own while someone types, and
 * the history (anchored at its newest message) moves up by that line rather than being covered.
 * Screen readers are not told each time: it would talk over the conversation.
 */
export function TypingLine({ roomId, members }: { roomId: string; members: Map<string, Member> }) {
  const names = useTyping(roomId)
    .map((id) => members.get(id)?.nickname)
    .filter((name): name is string => !!name)
  const text = typingText(names)
  if (!text) return null
  return (
    <p
      data-typing
      className="ts-typing mt-2 flex h-5 shrink-0 items-center text-[13px] leading-5 text-(--ts-text-2)"
    >
      <span className="truncate">{text}</span>
      <span aria-hidden className="ts-typing-dots shrink-0">
        <span>.</span>
        <span>.</span>
        <span>.</span>
      </span>
    </p>
  )
}
