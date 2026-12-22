import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Item, Link, Status } from './api.ts'
import { epicOf, progressOf, subtaskCounts, waitingOn } from './family.ts'

const statuses = [
  { id: 'todo', category: 'todo' },
  { id: 'doing', category: 'doing' },
  { id: 'done', category: 'done' },
] as Status[]

const item = (
  id: string,
  type: Item['type'],
  parentId: string | null,
  statusId = 'todo',
  points: number | null = null,
) => ({ id, type, parentId, statusId, points, rank: 0 }) as Item

test('an epic counts its work by points; sub-tasks count toward their parent only', () => {
  const items = [
    item('e', 'epic', null),
    item('a', 'story', 'e', 'done', 5),
    item('b', 'task', 'e', 'doing', 3),
    item('c', 'bug', 'e', 'todo', 2),
    item('s', 'subtask', 'a', 'done', 8),
    item('x', 'task', null, 'done', 13),
  ]
  const progress = progressOf('e', items, statuses)
  assert.deepEqual([progress.count, progress.done, progress.points, progress.pointsDone], [3, 1, 10, 5])
  assert.equal(progress.share, 0.5)
  assert.deepEqual(
    progress.byStatus.map((each) => each.count),
    [1, 1, 1],
  )
  const byId = new Map(items.map((each) => [each.id, each]))
  assert.equal(epicOf(byId.get('s') as Item, byId), 'e')
  assert.equal(epicOf(byId.get('x') as Item, byId), null)
  assert.deepEqual([...subtaskCounts(items, statuses)], [['a', { done: 1, all: 1 }]])
})

test('work with no points is counted by items', () => {
  const items = [item('a', 'story', 'e', 'done'), item('b', 'story', 'e')]
  assert.equal(progressOf('e', items, statuses).share, 0.5)
})

test('an item waits on its first blocker that is not done', () => {
  const items = [item('a', 'task', null, 'doing'), item('b', 'task', null, 'done'), item('c', 'task', null)]
  const keyed = items.map((each) => ({ ...each, key: each.id.toUpperCase() }))
  const link = (fromId: string, toId: string, kind: Link['kind'] = 'blocks') =>
    ({ id: `${fromId}${toId}`, fromId, toId, kind }) as Link
  const waiting = waitingOn([link('b', 'c'), link('a', 'c'), link('a', 'b', 'relates')], keyed, statuses)
  assert.deepEqual([...waiting], [['c', 'A']])
})
