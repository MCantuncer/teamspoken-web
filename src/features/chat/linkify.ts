export type Part = { text: string; href?: string }

/** A web address: one that starts with http(s):// or www. Bare names (example.com) stay text. */
const LINK = /\b(?:https?:\/\/|www\.)[^\s<>"]+/gi
/** Sentence punctuation that ends a link's run of text but is not part of the link. */
const TRAILING = /[.,;:!?'*_~]+$/
const PAIRS: Record<string, string> = { ')': '(', ']': '[', '}': '{' }

/** A closing bracket the link did not open (a link in brackets) is left out of it. */
function trim(candidate: string): string {
  let link = candidate
  for (;;) {
    const before = link
    link = link.replace(TRAILING, '')
    const last = link.at(-1)
    const open = last && PAIRS[last]
    if (open && link.split(open).length <= link.split(last).length - 1) link = link.slice(0, -1)
    if (link === before) return link
  }
}

/** The address to open, or null: only http and https, so a message can never carry a script link. */
function safeHref(link: string): string | null {
  try {
    const url = new URL(/^www\./i.test(link) ? `https://${link}` : link)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

/** Splits a message into text and links, in order, keeping every character. */
export function linkify(body: string): Part[] {
  const parts: Part[] = []
  let from = 0
  for (const found of body.matchAll(LINK)) {
    const link = trim(found[0])
    const href = link.length > 4 ? safeHref(link) : null
    if (!href) continue
    if (found.index > from) parts.push({ text: body.slice(from, found.index) })
    parts.push({ text: link, href })
    from = found.index + link.length
  }
  if (from < body.length) parts.push({ text: body.slice(from) })
  return parts
}
