import type { Item, Link, Status } from './api.ts'

/** The epic an item counts toward: its own for work, its parent's for a sub-task. */
export function epicOf(item: Item, byId: Map<string, Item>): string | null {
  if (item.type === 'epic' || !item.parentId) return null
  if (item.type !== 'subtask') return item.parentId
  return byId.get(item.parentId)?.parentId ?? null
}

/** Items under a parent, in rank order. */
export function childrenOf(items: Item[], parentId: string) {
  return items.filter((each) => each.parentId === parentId).sort((a, b) => a.rank - b.rank)
}

export type Progress = {
  /** Work items under the epic. */
  count: number
  done: number
  points: number
  pointsDone: number
  /** 0 to 1: by points when the work has any, else by items. */
  share: number
  /** How many sit in each status, in flow order. */
  byStatus: { status: Status; count: number }[]
}

/** How far an epic is: its work's points done (sub-tasks count toward their parent, not here). */
export function progressOf(epicId: string, items: Item[], statuses: Status[]): Progress {
  const work = items.filter((each) => each.parentId === epicId && each.type !== 'subtask')
  const doneIds = new Set(statuses.filter((each) => each.category === 'done').map((each) => each.id))
  const finished = work.filter((each) => doneIds.has(each.statusId))
  const sum = (list: Item[]) => list.reduce((total, each) => total + (each.points ?? 0), 0)
  const points = sum(work)
  const pointsDone = sum(finished)
  return {
    count: work.length,
    done: finished.length,
    points,
    pointsDone,
    share: points > 0 ? pointsDone / points : work.length ? finished.length / work.length : 0,
    byStatus: statuses.map((status) => ({
      status,
      count: work.filter((each) => each.statusId === status.id).length,
    })),
  }
}

/** Sub-tasks done of all, per parent id; parents without sub-tasks are left out. */
export function subtaskCounts(items: Item[], statuses: Status[]) {
  const doneIds = new Set(statuses.filter((each) => each.category === 'done').map((each) => each.id))
  const counts = new Map<string, { done: number; all: number }>()
  for (const item of items) {
    if (item.type !== 'subtask' || !item.parentId) continue
    const count = counts.get(item.parentId) ?? { done: 0, all: 0 }
    count.all += 1
    if (doneIds.has(item.statusId)) count.done += 1
    counts.set(item.parentId, count)
  }
  return counts
}

/**
 * What each item waits on: the key of its first blocker that is not done. A blocker outside the
 * loaded items (another project) counts as open, named by `keyOf`.
 */
export function waitingOn(links: Link[], items: Item[], statuses: Status[], keyOf = (_id: string) => '') {
  const byId = new Map(items.map((item) => [item.id, item]))
  const doneIds = new Set(statuses.filter((each) => each.category === 'done').map((each) => each.id))
  const waiting = new Map<string, string>()
  for (const link of links) {
    if (link.kind !== 'blocks' || waiting.has(link.toId)) continue
    const blocker = byId.get(link.fromId)
    if (blocker && doneIds.has(blocker.statusId)) continue
    const key = blocker?.key ?? keyOf(link.fromId)
    if (key) waiting.set(link.toId, key)
  }
  return waiting
}
