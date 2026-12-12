import assert from 'node:assert/strict'
import { test } from 'node:test'
import { byRoomOrder } from './roomOrder.ts'

const room = (name: string, position: number, voiceEnabled: boolean) => ({ name, position, voiceEnabled })

test('voice rooms come before chat-only rooms', () => {
  const rooms = [room('Dota2', 0, true), room('chat', 1, false), room('KnightOnline', 2, true)]
  assert.deepEqual(
    rooms.sort(byRoomOrder).map((r) => r.name),
    ['Dota2', 'KnightOnline', 'chat'],
  )
})

test('each group keeps its own order', () => {
  const rooms = [room('news', 0, false), room('B', 3, true), room('general', 1, false), room('A', 2, true)]
  assert.deepEqual(
    rooms.sort(byRoomOrder).map((r) => r.name),
    ['A', 'B', 'news', 'general'],
  )
})

test('a room without the voice flag counts as a voice room', () => {
  const rooms = [{ position: 0, voiceEnabled: false }, { position: 1 }]
  assert.deepEqual(rooms.sort(byRoomOrder), [{ position: 1 }, { position: 0, voiceEnabled: false }])
})
