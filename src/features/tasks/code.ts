/** A piece of a comment's body: words, `inline` code, or a ``` fenced block. */
export type Piece = { kind: 'text' | 'code' | 'block'; text: string }

/** A closed ``` block (a language word on its first line is dropped), or `code` on one line. */
const CODE = /```(?:[\w+-]*\n)?([\s\S]*?)\n?```|`([^`\n]+)`/g

/** Splits a body into words and code. A fence or backtick that is never closed stays as words. */
export function splitCode(body: string): Piece[] {
  const pieces: Piece[] = []
  let from = 0
  for (const found of body.matchAll(CODE)) {
    if (found.index > from) pieces.push({ kind: 'text', text: body.slice(from, found.index) })
    if (found[1] !== undefined) {
      if (found[1]) pieces.push({ kind: 'block', text: found[1] })
    } else pieces.push({ kind: 'code', text: found[2] ?? '' })
    from = found.index + found[0].length
  }
  if (from < body.length) pieces.push({ kind: 'text', text: body.slice(from) })
  return pieces
}
