import { useSyncExternalStore } from 'react'

/**
 * Emoji drawn as Microsoft's Fluent 3D set (MIT), so every device that is not Apple's shows the
 * same glossy emoji instead of its own (Windows' above all). iPhone, iPad and Mac keep Apple's.
 * The pictures are 64 px WebP files under /assets/emoji (cached for good), fetched one by one as
 * they appear; the list of what the set has comes in its own small file.
 */
export const FLUENT_BASE = '/assets/emoji/fluent-1/'

/** Apple's own emoji are the look people want; there the text stays text. */
export const usesFluent = (userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent) =>
  !/Macintosh|iPhone|iPad|iPod/.test(userAgent)

/** An emoji's file name: its code points in hex, joined by dashes, without the VS16 selector. */
export function emojiKey(emoji: string) {
  const points: string[] = []
  for (const char of emoji) {
    const point = char.codePointAt(0) ?? 0
    if (point !== 0xfe0f) points.push(point.toString(16))
  }
  return points.join('-')
}

const MAYBE_EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}|⃣/u

export type EmojiPart = { text: string; emoji?: string }

/**
 * Splits text into plain runs and single emoji the set can draw (whole sequences: skin tones,
 * families, flags). Anything else, newer emoji among them, stays text.
 */
export function splitEmoji(text: string, has: (key: string) => boolean): EmojiPart[] {
  if (!MAYBE_EMOJI.test(text)) return [{ text }]
  const parts: EmojiPart[] = []
  let run = ''
  for (const { segment } of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)) {
    const key = MAYBE_EMOJI.test(segment) ? emojiKey(segment) : ''
    if (key && has(key)) {
      if (run) parts.push({ text: run })
      run = ''
      parts.push({ text: segment, emoji: key })
    } else {
      run += segment
    }
  }
  if (run) parts.push({ text: run })
  return parts
}

/** Only emoji (and spaces), at most this many: drawn large, as a reaction is. */
const BIG_MAX = 10

export const onlyEmoji = (parts: EmojiPart[]) => {
  const emoji = parts.filter((part) => part.emoji).length
  return emoji > 0 && emoji <= BIG_MAX && parts.every((part) => part.emoji || !part.text.trim())
}

let keys: Set<string> | null = null
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()

function load() {
  if (loading) return
  loading = import('./fluentKeys').then(
    (module) => {
      keys = new Set(module.default.split(' '))
      for (const listener of listeners) listener()
    },
    () => {
      // Offline: plain emoji until the next try.
      loading = null
    },
  )
}

const NONE = () => false

/** Whether the set has an emoji, once its list is here; `() => false` before, and on Apple. */
export function useFluent(): (key: string) => boolean {
  return useSyncExternalStore(
    (listener) => {
      if (usesFluent()) load()
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => (keys ? hasKey : NONE),
    () => NONE,
  )
}

const hasKey = (key: string) => keys?.has(key) ?? false
