import assert from 'node:assert/strict'
import { test } from 'node:test'
import { allZones, behindOrAhead, offsetMinutes, shownMember, workName, zoneLabel } from './workName.ts'

test('a member with a work profile shows their real name', () => {
  const work = { firstName: 'Maya', lastName: 'Collins', role: 'Designer', timeZone: null, email: null }
  assert.equal(workName(work), 'Maya Collins')
  assert.equal(shownMember({ nickname: 'maya', work }).nickname, 'Maya Collins')
  assert.equal(shownMember({ nickname: 'maya' }).nickname, 'maya')
})

test('zones read as a city and an offset', () => {
  const winter = new Date('2026-01-15T12:00:00Z')
  assert.equal(zoneLabel('Europe/Istanbul', winter), 'Istanbul, GMT+3')
  assert.equal(zoneLabel('America/New_York', winter), 'New York, GMT-5')
  const zones = allZones(winter)
  assert.ok(zones.length > 100)
  const index = (zone: string) => zones.findIndex((each) => each.zone === zone)
  assert.ok(index('America/New_York') < index('Europe/Istanbul'))
})

test('the time between two people reads in hours and minutes', () => {
  const winter = new Date('2026-01-15T12:00:00Z')
  assert.equal(offsetMinutes('Asia/Kolkata', winter), 330)
  assert.equal(behindOrAhead(0, 180), '3 hours behind you')
  assert.equal(behindOrAhead(330, 180), '2 hours 30 min ahead of you')
  assert.equal(behindOrAhead(240, 180), '1 hour ahead of you')
  assert.equal(behindOrAhead(180, 180), 'the same time as you')
})
