/** One emoji and its :shortcodes:, the first one the name it is shown by. Common ones win ties. */
export type Emoji = { char: string; names: string[]; common: boolean }
export type Match = { char: string; name: string }
/** The :query being typed: where its colon is and what follows it. */
export type Query = { start: number; end: number; text: string }

/** Discord asks for two letters before it suggests: one gives a list too long to mean anything. */
export const MIN_QUERY = 2
const CODE = /[a-z0-9_+-]/i

/** Reads the generated list ("😄 smile grinning_face_with_closed_eyes" per line, the most used first). */
export function parseEmoji(data: string, common = 0): Emoji[] {
  return data.split('\n').map((line, index) => {
    const [char, ...names] = line.split(' ')
    return { char, names, common: index < common }
  })
}

/**
 * The :query the caret is in, or null. The colon starts the text or follows a space or an opening
 * bracket, so a time (10:30) or a link (https://) does not open the list.
 */
export function findQuery(value: string, caret: number): Query | null {
  let start = caret
  while (start > 0 && CODE.test(value[start - 1])) start--
  if (value[start - 1] !== ':') return null
  const before = value[start - 2]
  if (before !== undefined && !/[\s([{]/.test(before)) return null
  const text = value.slice(start, caret).toLowerCase()
  if (text.length < MIN_QUERY) return null
  return { start: start - 1, end: caret, text }
}

/**
 * The emoji whose shortcodes match, best first: the exact name, then names that begin with the
 * query, then a word inside a name (":heart" finds "broken_heart"), then any part of a name. Shorter names come first within each, then the emoji's own order.
 */
export function searchEmoji(list: Emoji[], query: string, limit = 8): Match[] {
  const scored: { rank: number; common: boolean; length: number; order: number; match: Match }[] = []
  list.forEach((emoji, order) => {
    let best: { rank: number; name: string } | null = null
    for (const name of emoji.names) {
      const rank =
        name === query
          ? 0
          : name.startsWith(query)
            ? 1
            : name.includes(`_${query}`)
              ? 2
              : name.includes(query)
                ? 3
                : -1
      if (rank < 0) continue
      if (!best || rank < best.rank) best = { rank, name }
    }
    if (best) {
      scored.push({
        rank: best.rank,
        common: emoji.common,
        length: best.name.length,
        order,
        match: { char: emoji.char, name: best.name },
      })
    }
  })
  scored.sort(
    (a, b) =>
      a.rank - b.rank || Number(b.common) - Number(a.common) || a.length - b.length || a.order - b.order,
  )
  return scored.slice(0, limit).map((entry) => entry.match)
}

/** The emoji a finished :name: stands for, if any. */
export function exactEmoji(list: Emoji[], name: string): string | null {
  const lower = name.toLowerCase()
  return list.find((emoji) => emoji.names.includes(lower))?.char ?? null
}
