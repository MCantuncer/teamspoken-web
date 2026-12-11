import assert from 'node:assert/strict'
import { test } from 'node:test'
import { typingText } from './typingText.ts'

test('typing line for nobody, one, two, three and more', () => {
  assert.equal(typingText([]), null)
  assert.equal(typingText(['Maya']), 'Maya is typing')
  assert.equal(typingText(['Maya', 'Leo']), 'Maya and Leo are typing')
  assert.equal(typingText(['Maya', 'Leo', 'Sam']), 'Maya, Leo and Sam are typing')
  assert.equal(typingText(['Maya', 'Leo', 'Sam', 'Noor']), 'Several people are typing')
})
