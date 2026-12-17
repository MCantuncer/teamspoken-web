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

/** Every zone the browser knows, by offset then city, for the time zone picker. */
export function allZones(at = new Date()): { zone: string; label: string }[] {
  const zones: string[] =
    typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [browserZone()]
  const minutes = (zone: string) => {
    const match = /GMT([+-])(\d+)(?::(\d+))?/.exec(zoneOffset(zone, at))
    if (!match) return 0
    const sign = match[1] === '-' ? -1 : 1
    return sign * (Number(match[2]) * 60 + Number(match[3] ?? 0))
  }
  return zones
    .map((zone) => ({ zone, label: zoneLabel(zone, at), offset: minutes(zone) }))
    .sort((a, b) => a.offset - b.offset || a.label.localeCompare(b.label))
    .map(({ zone, label }) => ({ zone, label }))
}
