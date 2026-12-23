import type { Category, FlowDraft, FlowStatus, Project } from './api.ts'

export const MAX_STATUSES = 12
const ORDER: Category[] = ['todo', 'doing', 'done']

/** The project's flow as the builder starts from it. */
export function draftFrom(project: Project): FlowDraft {
  return {
    statuses: project.statuses.map(({ id, ...rest }) => ({ ...rest, ref: id, moves: [...rest.moves] })),
    moveItems: {},
  }
}

/** Keeps the flow in its three parts, To do, then In progress, then Done, each in its own order. */
export function ordered(statuses: FlowStatus[]): FlowStatus[] {
  return ORDER.flatMap((category) => statuses.filter((each) => each.category === category))
}

/** A new status's name: "New status", then "New status 2"... */
export function freshName(statuses: FlowStatus[], base = 'New status') {
  const taken = new Set(statuses.map((each) => each.name.toLowerCase()))
  if (!taken.has(base.toLowerCase())) return base
  for (let n = 2; ; n++) if (!taken.has(`${base} ${n}`.toLowerCase())) return `${base} ${n}`
}

/** Takes a status out, with where its items go, and drops the moves that led to it. */
export function removeStatus(draft: FlowDraft, ref: string, itemsTo: string | null): FlowDraft {
  const statuses = draft.statuses
    .filter((each) => each.ref !== ref)
    .map((each) => ({ ...each, moves: each.moves.filter((to) => to !== ref) }))
  const moveItems = Object.fromEntries(
    Object.entries(draft.moveItems)
      .filter(([from]) => from !== ref)
      .map(([from, to]) => [from, to === ref ? (itemsTo ?? '') : to]),
  )
  if (itemsTo) moveItems[ref] = itemsTo
  return { statuses, moveItems }
}

/** What the draft changes, in a few words each: "In test added", "Backlog taken out". */
export function changesOf(project: Project, draft: FlowDraft): string[] {
  const before = new Map(project.statuses.map((each) => [each.id, each]))
  const after = new Set(draft.statuses.map((each) => each.ref))
  const changes: string[] = []
  let added = 0
  let taken = 0
  for (const status of draft.statuses) {
    const old = before.get(status.ref)
    if (!old) {
      changes.push(`${status.name} added`)
      continue
    }
    if (old.name !== status.name) changes.push(`${old.name} renamed ${status.name}`)
    else if (old.category !== status.category || old.icon !== status.icon || old.wipLimit !== status.wipLimit)
      changes.push(`${status.name} changed`)
    added += status.moves.filter((to) => !old.moves.includes(to)).length
    taken += old.moves.filter((to) => after.has(to) && !status.moves.includes(to)).length
  }
  if (added) changes.push(`${added} ${added === 1 ? 'arrow' : 'arrows'} added`)
  if (taken) changes.push(`${taken} ${taken === 1 ? 'arrow' : 'arrows'} taken away`)
  for (const old of project.statuses) if (!after.has(old.id)) changes.push(`${old.name} taken out`)
  const kept = draft.statuses.filter((each) => before.has(each.ref)).map((each) => each.ref)
  const was = project.statuses.filter((each) => after.has(each.id)).map((each) => each.id)
  if (kept.join() !== was.join()) changes.push('order changed')
  return changes
}

/** Why the draft cannot be published, in words; undefined when it can. */
export function problemOf(draft: FlowDraft): string | undefined {
  const { statuses } = draft
  if (!statuses.length) return 'A flow needs at least one status'
  if (statuses.length > MAX_STATUSES) return `A flow has at most ${MAX_STATUSES} statuses`
  const names = statuses.map((each) => each.name.trim().toLowerCase())
  if (names.some((name) => !name)) return 'Every status needs a name'
  if (new Set(names).size !== names.length) return 'Two statuses have the same name'
  if (statuses[0]?.category !== 'todo') return 'New items start in the first status: keep a To do one'
  if (!statuses.some((each) => each.category === 'done')) return 'A flow needs a Done status'
  return undefined
}
