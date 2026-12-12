import { emojiKey, FLUENT_BASE, splitEmoji, useFluent } from './fluent'

/** Text with its emoji drawn from the set. `big` for a message that is only a few emoji. */
export function EmojiText({ text, big = false }: { text: string; big?: boolean }) {
  const has = useFluent()
  return splitEmoji(text, has).map((part, index) =>
    part.emoji ? (
      <FluentEmoji
        // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one text never move.
        key={index}
        emoji={part.text}
        file={part.emoji}
        className={big ? 'ts-emoji ts-emoji-big' : 'ts-emoji'}
      />
    ) : (
      part.text
    ),
  )
}

/**
 * One emoji as its picture. The alt text is the emoji itself, so copying a message copies its
 * emoji and screen readers read them as before.
 */
export function FluentEmoji({ emoji, file, className }: { emoji: string; file: string; className: string }) {
  return (
    <img
      src={`${FLUENT_BASE}${file}.webp`}
      alt={emoji}
      draggable={false}
      decoding="async"
      className={className}
    />
  )
}

/** A single emoji (the suggestions list): the picture when the set has it, else the text. */
export function Emoji({ char, className }: { char: string; className: string }) {
  const has = useFluent()
  const key = emojiKey(char)
  return has(key) ? <FluentEmoji emoji={char} file={key} className={className} /> : char
}
