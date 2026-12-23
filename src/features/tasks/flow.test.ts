import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Project, Status } from './api.ts'
import { changesOf, draftFrom, freshName, ordered, problemOf, removeStatus } from './flow.ts'

const status = (id: string, name: string, category: Status['category'], moves: string[] = []) =>
  ({ id, name, category, icon: 'target', wipLimit: null, moves }) as Status
const project = {
  id: 'p',
  statuses: [
    status('a', 'To do', 'todo'),
    status('b', 'In progress', 'doing', ['c']),
    status('c', 'In review', 'doing'),
    status('d', 'Done', 'done'),
  ],
} as Project

test('a draft says what it changes', () => {
  const draft = draftFrom(project)
  assert.deepEqual(changesOf(project, draft), [])
  draft.statuses.splice(3, 0, {
    ref: 'new-1',
    name: 'In test',
    category: 'doing',
    icon: 'flask',
    wipLimit: 3,
    moves: [],
  })
  const renamed = draft.statuses[2]
  if (renamed) renamed.name = 'Code review'
  const cut = removeStatus(draft, 'a', null)
  assert.deepEqual(changesOf(project, cut), [
    'In review renamed Code review',
    'In test added',
    'To do taken out',
  ])
  assert.equal(problemOf(cut), 'New items start in the first status: keep a To do one')
  assert.equal(problemOf(draft), undefined)
  const arrows = draftFrom(project)
  arrows.statuses[0]?.moves.push('b', 'd')
  if (arrows.statuses[1]) arrows.statuses[1].moves = []
  assert.deepEqual(changesOf(project, arrows), ['2 arrows added', '1 arrow taken away'])
})

test('taking a status out drops the moves to it and sends its items on', () => {
  const draft = removeStatus(draftFrom(project), 'c', 'b')
  assert.deepEqual(draft.statuses.find((each) => each.ref === 'b')?.moves, [])
  assert.deepEqual(draft.moveItems, { c: 'b' })
})

test('the flow keeps its three parts in order, and new names do not clash', () => {
  const draft = draftFrom(project)
  const moved = draft.statuses.map((each) =>
    each.ref === 'a' ? { ...each, category: 'done' as const } : each,
  )
  assert.deepEqual(
    ordered(moved).map((each) => each.ref),
    ['b', 'c', 'a', 'd'],
  )
  assert.equal(
    freshName([...draft.statuses, { ...draft.statuses[0], name: 'New status' } as never]),
    'New status 2',
  )
})
