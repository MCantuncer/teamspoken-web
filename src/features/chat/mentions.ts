import type { Member } from '@/api/types'

/**
 * How a message names a person. On the wire it is `<@` their id `>`, so a nickname can change or
 * be shared by two people and the mention still means one of them. In the field it reads as
 * `@Nickname`, and is turned into its id when the message goes.
 */
const TOKEN = /<@([0-9A-HJKMNP-TV-Z]{26})>/g

export type Named = { id: string; name: string }
export type BodyPart = { text: string; mention?: string }
/** The @query being typed: where its @ is and what follows it. */
export type MentionQuery = { start: number; end: number; text: string }

const NAME_CHAR = /[^\s@<>]/

/** Splits a body into text and mentions (their user ids), in order. */
export function splitMentions(body: string): BodyPart[] {
  const parts: BodyPart[] = []
  let from = 0
  for (const found of body.matchAll(TOKEN)) {
    if (found.index > from) parts.push({ text: body.slice(from, found.index) })
    parts.push({ text: found[0], mention: found[1] })
    from = found.index + found[0].length
  }
  if (from < body.length) parts.push({ text: body.slice(from) })
  return parts
}

const nameOf = (members: ReadonlyMap<string, Pick<Member, 'nickname'>>, id: string) =>
  members.get(id)?.nickname ?? 'Former member'

/** A body as plain words, each mention as @ and the person's nickname now (quotes, notifications). */
export function plainBody(body: string, members: ReadonlyMap<string, Pick<Member, 'nickname'>>): string {
  return body.replace(TOKEN, (_, id: string) => `@${nameOf(members, id)}`)
}

/** A sent body as the field shows it, with the people it names, for editing it. */
export function toField(
  body: string,
  members: ReadonlyMap<string, Pick<Member, 'nickname'>>,
): { text: string; named: Named[] } {
  const named: Named[] = []
  const text = body.replace(TOKEN, (_, id: string) => {
    const name = nameOf(members, id)
    if (!named.some((entry) => entry.id === id)) named.push({ id, name })
    return `@${name}`
  })
  return { text, named }
}

/**
 * The field's text as it is sent: each `@Nickname` that was picked from the list becomes its id.
 * Longer names go first, so "@Ada Lovelace" is not read as "@Ada". A name typed by hand, or
 * changed after it was picked, stays as words.
 */
export function toWire(text: string, named: readonly Named[]): string {
  const byLength = [...named].sort((a, b) => b.name.length - a.name.length)
  let out = ''
  let at = 0
  while (at < text.length) {
    const hit =
      text[at] === '@' &&
      (at === 0 || !NAME_CHAR.test(text[at - 1] ?? '')) &&
      byLength.find((entry) => {
        const end = at + 1 + entry.name.length
        return text.startsWith(entry.name, at + 1) && !/[\p{L}\p{N}_]/u.test(text[end] ?? '')
      })
    if (hit) {
      out += `<@${hit.id}>`
      at += 1 + hit.name.length
    } else {
      out += text[at]
      at++
    }
  }
  return out
}

/**
 * The @query the caret is in, or null. The @ starts the text or follows a space or an opening
 * bracket, so an email address does not open the list. A bare @ lists everyone.
 */
export function findMention(value: string, caret: number): MentionQuery | null {
  let start = caret
  while (start > 0 && NAME_CHAR.test(value[start - 1] ?? '')) start--
  if (value[start - 1] !== '@') return null
  const before = value[start - 2]
  if (before !== undefined && !/[\s([{]/.test(before)) return null
  return { start: start - 1, end: caret, text: value.slice(start, caret).toLowerCase() }
}

/**
 * The members whose nickname matches, best first: names that begin with the query, then a later
 * word that does, then any part. People who are online come first within each, then by name.
 */
export function searchMembers<T extends Pick<Member, 'id' | 'nickname' | 'online'>>(
  members: Iterable<T>,
  query: string,
  limit = 8,
  skipId?: string,
): T[] {
  const scored: { rank: number; member: T }[] = []
  for (const member of members) {
    if (member.id === skipId) continue
    const name = member.nickname.toLowerCase()
    const rank = !query
      ? 0
      : name.startsWith(query)
        ? 0
        : name.split(/\s+/).some((word) => word.startsWith(query))
          ? 1
          : name.includes(query)
            ? 2
            : -1
    if (rank >= 0) scored.push({ rank, member })
  }
  scored.sort(
    (a, b) =>
      a.rank - b.rank ||
      Number(b.member.online) - Number(a.member.online) ||
      a.member.nickname.localeCompare(b.member.nickname),
  )
  return scored.slice(0, limit).map((entry) => entry.member)
}
