import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseLine } from './parse.ts'

const people = [
  { id: 'u1', name: 'Sam' },
  { id: 'u2', name: 'Samira' },
  { id: 'u3', name: 'Leo' },
]
// Wednesday 16 December 2026.
const today = new Date(2026, 11, 16)

test('tokens leave the title', () => {
  assert.deepEqual(parseLine('Toast cut off on small windows @leo !high thu', people, today), {
    title: 'Toast cut off on small windows',
    assignee: { id: 'u3', name: 'Leo' },
    priority: 'high',
    dueOn: '2026-12-17',
  })
})

test('the first matching person, numbered priorities', () => {
  const parsed = parseLine('Fix it @sam !4', people, today)
  assert.equal(parsed.assignee?.id, 'u1')
  assert.equal(parsed.priority, 'highest')
  assert.equal(parsed.dueOn, undefined)
})

test('due days: today, tomorrow, weekdays from today on, dates', () => {
  assert.equal(parseLine('A today', people, today).dueOn, '2026-12-16')
  assert.equal(parseLine('A tomorrow', people, today).dueOn, '2026-12-17')
  assert.equal(parseLine('A wed', people, today).dueOn, '2026-12-16')
  assert.equal(parseLine('A monday', people, today).dueOn, '2026-12-21')
  assert.equal(parseLine('A 20 dec', people, today).dueOn, '2026-12-20')
  assert.equal(parseLine('A jan 5', people, today).dueOn, '2027-01-05')
  assert.equal(parseLine('A 3 dec', people, today).dueOn, '2027-12-03', 'past dates are next year')
})

test('words that only look like tokens stay', () => {
  assert.deepEqual(parseLine('Email @nobody about the !urgent thing', people, today), {
    title: 'Email @nobody about the !urgent thing',
  })
  assert.equal(parseLine('Tomorrow', people, today).title, 'Tomorrow', 'never the whole title')
  assert.equal(parseLine('Wednesday standup notes', people, today).dueOn, undefined, 'only at the end')
  assert.equal(parseLine('Ship monitor', people, today).dueOn, undefined)
})
