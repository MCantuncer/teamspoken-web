import assert from 'node:assert/strict'
import { test } from 'node:test'
import { splitCode } from './code.ts'

test('fenced blocks and inline code are split from words', () => {
  assert.deepEqual(splitCode('Try `PAGE_SIZE` here:\n```ts\nconst a = 20\n```\nthen tell me'), [
    { kind: 'text', text: 'Try ' },
    { kind: 'code', text: 'PAGE_SIZE' },
    { kind: 'text', text: ' here:\n' },
    { kind: 'block', text: 'const a = 20' },
    { kind: 'text', text: '\nthen tell me' },
  ])
})

test('an unclosed fence or backtick stays as words', () => {
  assert.deepEqual(splitCode('a ``` b'), [{ kind: 'text', text: 'a ``` b' }])
  assert.deepEqual(splitCode('it`s fine'), [{ kind: 'text', text: 'it`s fine' }])
  assert.deepEqual(splitCode('```\nx\n```'), [{ kind: 'block', text: 'x' }])
})
