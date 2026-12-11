import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Destination, rankDestinations, step } from './rank.ts'

const room = (roomName: string, channelName: string, unread = false): Destination => ({
  roomId: `${channelName}/${roomName}`,
  channelId: channelName,
  roomName,
  channelName,
  voice: true,
  unread,
})
const all = [
  room('Lounge', 'Friday crew'),
  room('Game night', 'Friday crew'),
  room('announcements', 'Friday crew', true),
  room('Lounge', 'Weekend crew'),
  room('Saturday night planning', 'Weekend crew', true),
]
const names = (list: Destination[]) => list.map((d) => d.roomId)

test('no query: unread first, then the dock order', () => {
  assert.deepEqual(names(rankDestinations(all, '')), [
    'Friday crew/announcements',
    'Weekend crew/Saturday night planning',
    'Friday crew/Lounge',
    'Friday crew/Game night',
    'Weekend crew/Lounge',
  ])
})

test('a name that starts with the query, then a word, then any part, then the channel', () => {
  assert.deepEqual(names(rankDestinations(all, 'n')), [
    'Weekend crew/Saturday night planning',
    'Friday crew/Game night',
    'Friday crew/announcements',
    'Friday crew/Lounge',
    'Weekend crew/Lounge',
  ])
  assert.deepEqual(names(rankDestinations(all, 'LOU')), ['Friday crew/Lounge', 'Weekend crew/Lounge'])
  assert.deepEqual(names(rankDestinations(all, 'weekend')), [
    'Weekend crew/Saturday night planning',
    'Weekend crew/Lounge',
  ])
  assert.deepEqual(rankDestinations(all, 'zzz'), [])
})

test('step goes round the ends', () => {
  assert.equal(step(['a', 'b', 'c'], 'c', 1), 'a')
  assert.equal(step(['a', 'b', 'c'], 'a', -1), 'c')
  assert.equal(step(['a', 'b'], undefined, 1), 'a')
  assert.equal(step([], 'a', 1), undefined)
})
