import type { Member, WorkProfile } from '../../api/types.ts'

/** The name a work profile shows: first and last. */
export const workName = (profile: Pick<WorkProfile, 'firstName' | 'lastName'>) =>
  `${profile.firstName} ${profile.lastName}`

/**
 * A member as the app shows them. In a Work channel the server sends their work profile with
 * them, and their real name stands where the nickname would: every list, message, call tile and
 * mention follows from this one place. Friends channels send no profile, so nicknames stay.
 */
export function shownMember<T extends Pick<Member, 'nickname' | 'work'>>(member: T): T {
  return member.work ? { ...member, nickname: workName(member.work) } : member
}

/** The zone this browser is in, such as `Europe/Istanbul`. */
export const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

/** "GMT+3" for a zone at a moment. */
export function zoneOffset(zone: string, at = new Date()): string {
  const part = new Intl.DateTimeFormat('en', { timeZone: zone, timeZoneName: 'shortOffset' })
    .formatToParts(at)
    .find((each) => each.type === 'timeZoneName')
  return part?.value ?? 'GMT'
}

/** "Istanbul, GMT+3": a zone's city and its offset now. */
export function zoneLabel(zone: string, at = new Date()): string {
  const city = (zone.split('/').pop() ?? zone).replaceAll('_', ' ')
  return `${city}, ${zoneOffset(zone, at)}`
}

/** Minutes a zone is ahead of UTC at a moment (Istanbul: 180). */
export function offsetMinutes(zone: string, at = new Date()): number {
  const match = /GMT([+-])(\d+)(?::(\d+))?/.exec(zoneOffset(zone, at))
  if (!match) return 0
  const sign = match[1] === '-' ? -1 : 1
  return sign * (Number(match[2]) * 60 + Number(match[3] ?? 0))
}

/** "3 hours behind you", "30 min ahead of you", "the same time as you". */
export function behindOrAhead(theirs: number, mine: number): string {
  const diff = theirs - mine
  if (diff === 0) return 'the same time as you'
  const size = Math.abs(diff)
  const hours = Math.floor(size / 60)
  const minutes = size % 60
  const amount = [hours ? `${hours} ${hours === 1 ? 'hour' : 'hours'}` : '', minutes ? `${minutes} min` : '']
    .filter(Boolean)
    .join(' ')
  return `${amount} ${diff > 0 ? 'ahead of' : 'behind'} you`
}

/** "14:42" in a zone, in the viewer's own 12 or 24 hour style. */
export const timeIn = (zone: string, at = new Date()) =>
  new Intl.DateTimeFormat(undefined, { timeZone: zone, hour: 'numeric', minute: '2-digit' }).format(at)

/** Every zone the browser knows, by offset then city, for the time zone picker. */
export function allZones(at = new Date()): { zone: string; label: string }[] {
  const zones: string[] =
    typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [browserZone()]
  return zones
    .map((zone) => ({ zone, label: zoneLabel(zone, at), offset: offsetMinutes(zone, at) }))
    .sort((a, b) => a.offset - b.offset || a.label.localeCompare(b.label))
    .map(({ zone, label }) => ({ zone, label }))
}
