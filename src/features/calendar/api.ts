import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { request } from '@/api/client'
import type { Every, Repeat } from './repeat'
import { addDays } from './week'

export type Answer = 'going' | 'maybe' | 'declined'

/**
 * A meeting as the API sends it. `invited` leaves out the owner; `answers` holds what invited
 * people answered (missing: not yet). Times are ISO, in UTC.
 */
export type Meeting = {
  id: string
  channelId: string
  ownerId: string
  title: string
  startsAt: string
  endsAt: string
  invited: string[]
  answers: Record<string, Answer>
  /** Its one-time room once it has had one: where its chat stays after it ends. */
  room: { id: string; closed: boolean } | null
  /** Who joined its call, first join first. */
  came: string[]
  /** The first join of its call, and when its room closed. */
  startedAt: string | null
  endedAt: string | null
  /** The series it repeats in, if any. */
  repeat: Repeat | null
  createdAt: string
  updatedAt: string
}

/** How to repeat, sent with the asker's time zone; null stops repeating from this meeting on. */
export type RepeatInput = { every: Every; until?: string; timeZone: string } | null

export type MeetingInput = {
  title: string
  startsAt: string
  endsAt: string
  invited: string[]
  repeat?: RepeatInput
}

/** For a repeating meeting: this one alone, or this and the later ones. */
export type Scope = 'one' | 'following'

export type MeetingEvent =
  | { type: 'meeting.created'; data: Meeting }
  | { type: 'meeting.updated'; data: Meeting }
  | { type: 'meeting.deleted'; data: { id: string; channelId: string } }
  | { type: 'meeting.knocked'; data: MeetingKnock }
  | { type: 'meeting.knockAnswered'; data: MeetingKnock & { letIn: boolean; by: string } }

/** Someone not invited asking to join a meeting's room. */
export type MeetingKnock = { meetingId: string; channelId: string; roomId: string; userId: string }

/** A server one release behind sends no answers: they read as none. */
const whole = (meeting: Meeting): Meeting => ({
  ...meeting,
  answers: meeting.answers ?? {},
  room: meeting.room ?? null,
  came: meeting.came ?? [],
  startedAt: meeting.startedAt ?? null,
  endedAt: meeting.endedAt ?? null,
  repeat: meeting.repeat ?? null,
})

export const calendarApi = {
  meetings: async (channelId: string, from: Date, to: Date) =>
    (
      await request<{ meetings: Meeting[] }>(
        'GET',
        `/channels/${encodeURIComponent(channelId)}/meetings?from=${from.toISOString()}&to=${to.toISOString()}`,
      )
    ).meetings.map(whole),
  create: async (channelId: string, input: MeetingInput) =>
    (
      await request<{ meeting: Meeting }>(
        'POST',
        `/channels/${encodeURIComponent(channelId)}/meetings`,
        input,
      )
    ).meeting,
  update: async (id: string, patch: Partial<MeetingInput> & { scope?: Scope }) =>
    whole(
      (await request<{ meeting: Meeting }>('PATCH', `/meetings/${encodeURIComponent(id)}`, patch)).meeting,
    ),
  cancel: async (id: string, scope: Scope = 'one') => {
    await request('DELETE', `/meetings/${encodeURIComponent(id)}?scope=${scope}`)
  },
  answer: async (id: string, answer: Answer, reason?: string) =>
    whole(
      (
        await request<{ meeting: Meeting }>('PUT', `/meetings/${encodeURIComponent(id)}/answer`, {
          answer,
          ...(reason ? { reason } : {}),
        })
      ).meeting,
    ),
  end: async (id: string) =>
    whole((await request<{ meeting: Meeting }>('POST', `/meetings/${encodeURIComponent(id)}/end`)).meeting),
  knock: async (id: string) => {
    await request('POST', `/meetings/${encodeURIComponent(id)}/knock`)
  },
  answerKnock: async (id: string, userId: string, letIn: boolean) => {
    await request('PUT', `/meetings/${encodeURIComponent(id)}/knocks/${encodeURIComponent(userId)}`, {
      letIn,
    })
  },
  /** Mine across every channel with Calendar on: for Your day. */
  mine: async (from: Date, to: Date) =>
    (
      await request<{ meetings: Meeting[] }>(
        'GET',
        `/me/meetings?from=${from.toISOString()}&to=${to.toISOString()}`,
      )
    ).meetings.map(whole),
  reasons: async (id: string) =>
    (
      await request<{ reasons: { userId: string; reason: string }[] }>(
        'GET',
        `/meetings/${encodeURIComponent(id)}/reasons`,
      )
    ).reasons,
}

export const meetingKeys = {
  reasons: (meetingId: string) => ['meeting-reasons', meetingId] as const,
  channel: (channelId: string) => ['meetings', channelId] as const,
  week: (channelId: string, weekStart: Date) => ['meetings', channelId, weekStart.toISOString()] as const,
  mine: (from: Date) => ['my-meetings', from.toISOString()] as const,
}

/** My meetings across channels for the 7 days from `from` (a local midnight). */
export function useMyMeetings(from: Date, enabled = true) {
  return useQuery({
    queryKey: meetingKeys.mine(from),
    queryFn: () => calendarApi.mine(from, addDays(from, 7)),
    enabled,
    staleTime: 60_000,
    placeholderData: (previous) => previous,
  })
}

/** A channel's meetings in the week that starts at `weekStart` (a local Monday, 00:00). */
export function useWeekMeetings(channelId: string, weekStart: Date) {
  return useQuery({
    queryKey: meetingKeys.week(channelId, weekStart),
    queryFn: () => calendarApi.meetings(channelId, weekStart, addDays(weekStart, 7)),
    staleTime: 60_000,
    placeholderData: (previous) => previous,
  })
}

/** Puts a meeting where it belongs in every loaded week, or takes it out of all of them. */
function place(client: QueryClient, channelId: string, meeting: Meeting | null, goneId?: string) {
  // Your day spans channels and asks the server who is in which meeting: it reads again.
  void client.invalidateQueries({ queryKey: ['my-meetings'] })
  for (const [key, list] of client.getQueriesData<Meeting[]>({ queryKey: meetingKeys.channel(channelId) })) {
    if (!list) continue
    const weekStart = new Date(String(key[2]))
    const weekEnd = addDays(weekStart, 7)
    const id = meeting?.id ?? goneId
    const rest = list.filter((each) => each.id !== id)
    const inWeek = meeting && new Date(meeting.startsAt) < weekEnd && new Date(meeting.endsAt) > weekStart
    client.setQueryData<Meeting[]>(
      key,
      inWeek
        ? [...rest, meeting].sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.id.localeCompare(b.id))
        : rest,
    )
  }
}

export function applyMeetingEvent(
  client: QueryClient,
  event: Extract<MeetingEvent, { type: 'meeting.created' | 'meeting.updated' | 'meeting.deleted' }>,
) {
  if (event.type === 'meeting.deleted') place(client, event.data.channelId, null, event.data.id)
  else {
    place(client, event.data.channelId, whole(event.data))
    // An answer may have come with a reason, for the owner's eyes.
    void client.invalidateQueries({ queryKey: meetingKeys.reasons(event.data.id) })
  }
}

/** Why people declined the meeting: asked for only by its owner. */
export function useDeclineReasons(meetingId: string, enabled: boolean) {
  return useQuery({
    queryKey: meetingKeys.reasons(meetingId),
    queryFn: () => calendarApi.reasons(meetingId),
    enabled,
    staleTime: 60_000,
  })
}

export function useMeetingMutations(channelId: string) {
  const client = useQueryClient()
  const settle = (meeting: Meeting) => place(client, channelId, meeting)
  return {
    create: useMutation({
      mutationFn: async (input: MeetingInput) => whole(await calendarApi.create(channelId, input)),
      onSuccess: (meeting) => {
        settle(meeting)
        if (meeting.repeat) void client.invalidateQueries({ queryKey: meetingKeys.channel(channelId) })
      },
    }),
    update: useMutation({
      mutationFn: async ({ id, patch }: { id: string; patch: Partial<MeetingInput> & { scope?: Scope } }) =>
        whole(await calendarApi.update(id, patch)),
      onSuccess: (meeting, { patch }) => {
        settle(meeting)
        // A series change made and removed meetings besides this one: read the weeks again.
        if (meeting.repeat || patch.repeat !== undefined)
          void client.invalidateQueries({ queryKey: meetingKeys.channel(channelId) })
      },
    }),
    answer: useMutation({
      mutationFn: ({ id, answer, reason }: { id: string; answer: Answer; reason?: string }) =>
        calendarApi.answer(id, answer, reason),
      onSuccess: settle,
    }),
    cancel: useMutation({
      mutationFn: ({ id, scope = 'one' }: { id: string; scope?: Scope }) => calendarApi.cancel(id, scope),
      onSuccess: (_, { id, scope }) => {
        place(client, channelId, null, id)
        if (scope === 'following') void client.invalidateQueries({ queryKey: meetingKeys.channel(channelId) })
      },
    }),
  }
}
