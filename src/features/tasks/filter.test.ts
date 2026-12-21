import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Item } from './api.ts'
import { describe, isActive, lightWords, matches, priorityWords, tidy } from './filter.ts'

const item = (over: Partial<Item>): Item =>
  ({
    title: 'Safari export crash on long pages',
    key: 'ATL-142',
    description: 'Stops past 40 pages.',
    assigneeId: 'leo',
    priority: 'high',
    type: 'bug',
    dueOn: null,
    ...over,
  }) as Item

const today = new Date(2026, 11, 14, 10)

test('words match the title, key and description, all of them', () => {
  assert.ok(matches(item({}), { text: 'safari' }, today))
  assert.ok(matches(item({}), { text: 'atl-142' }, today))
  assert.ok(matches(item({}), { text: 'crash 40' }, today))
  assert.ok(!matches(item({}), { text: 'crash ipad' }, today))
})

test('people, priorities and types narrow; no one is "none"', () => {
  assert.ok(matches(item({}), { people: ['leo', 'maya'] }, today))
  assert.ok(!matches(item({}), { people: ['maya'] }, today))
  assert.ok(matches(item({ assigneeId: null }), { people: ['none'] }, today))
  assert.ok(matches(item({}), { priorities: ['high', 'highest'], types: ['bug'] }, today))
  assert.ok(!matches(item({}), { types: ['story'] }, today))
})

test('due: overdue, today, this week (7 days from today) and none', () => {
  assert.ok(matches(item({ dueOn: '2026-12-13' }), { due: 'overdue' }, today))
  assert.ok(!matches(item({ dueOn: '2026-12-14' }), { due: 'overdue' }, today))
  assert.ok(matches(item({ dueOn: '2026-12-14' }), { due: 'today' }, today))
  assert.ok(matches(item({ dueOn: '2026-12-20' }), { due: 'week' }, today))
  assert.ok(!matches(item({ dueOn: '2026-12-21' }), { due: 'week' }, today))
  assert.ok(matches(item({}), { due: 'none' }, today))
  assert.ok(!matches(item({ dueOn: '2026-12-20' }), { due: 'none' }, today))
})

test('a filter is tidied and read back in words', () => {
  assert.ok(!isActive({ text: '  ', people: [] }))
  assert.deepEqual(tidy({ text: ' safari ', people: [], due: 'week' }), { text: 'safari', due: 'week' })
  assert.equal(priorityWords(['highest', 'high']), 'High and up')
  assert.equal(priorityWords(['medium', 'high', 'highest']), 'Medium and up')
  assert.equal(priorityWords(['low', 'high']), 'Low, High')
  assert.equal(priorityWords(['low', 'medium', 'high', 'highest']), 'Low, Medium, High, Highest')
  assert.deepEqual(
    describe({ text: 'safari', people: ['leo', 'none'], priorities: ['high', 'highest'] }, () => 'Leo'),
    ['“safari”', 'Leo, No one', 'High and up'],
  )
})

test('searched words are lit in the title, case kept', () => {
  assert.deepEqual(lightWords('Safari export on safari', 'safari'), [
    { text: 'Safari', lit: true },
    { text: ' export on ', lit: false },
    { text: 'safari', lit: true },
  ])
  assert.deepEqual(lightWords('Title', ''), [{ text: 'Title', lit: false }])
})
