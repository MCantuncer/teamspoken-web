import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { request } from '@/api/client'
import { addDays } from './week'

/** A meeting as the API sends it. `invited` leaves out the owner. Times are ISO, in UTC. */
export type Meeting = {
  id: string
  channelId: string
  ownerId: string
  title: string
  startsAt: string
  endsAt: string
  invited: string[]
  createdAt: string
  updatedAt: string
}

export type MeetingInput = { title: string; startsAt: string; endsAt: string; invited: string[] }

export type MeetingEvent =
  | { type: 'meeting.created'; data: Meeting }
  | { type: 'meeting.updated'; data: Meeting }
  | { type: 'meeting.deleted'; data: { id: string; channelId: string } }

export const calendarApi = {
  meetings: async (channelId: string, from: Date, to: Date) =>
    (
      await request<{ meetings: Meeting[] }>(
        'GET',
        `/channels/${encodeURIComponent(channelId)}/meetings?from=${from.toISOString()}&to=${to.toISOString()}`,
      )
    ).meetings,
  create: async (channelId: string, input: MeetingInput) =>
    (
      await request<{ meeting: Meeting }>(
        'POST',
        `/channels/${encodeURIComponent(channelId)}/meetings`,
        input,
      )
    ).meeting,
  update: async (id: string, patch: Partial<MeetingInput>) =>
    (await request<{ meeting: Meeting }>('PATCH', `/meetings/${encodeURIComponent(id)}`, patch)).meeting,
  cancel: async (id: string) => {
    await request('DELETE', `/meetings/${encodeURIComponent(id)}`)
  },
}

export const meetingKeys = {
  channel: (channelId: string) => ['meetings', channelId] as const,
  week: (channelId: string, weekStart: Date) => ['meetings', channelId, weekStart.toISOString()] as const,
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

export function applyMeetingEvent(client: QueryClient, event: MeetingEvent) {
  if (event.type === 'meeting.deleted') place(client, event.data.channelId, null, event.data.id)
  else place(client, event.data.channelId, event.data)
}

export function useMeetingMutations(channelId: string) {
  const client = useQueryClient()
  const settle = (meeting: Meeting) => place(client, channelId, meeting)
  return {
    create: useMutation({
      mutationFn: (input: MeetingInput) => calendarApi.create(channelId, input),
      onSuccess: settle,
    }),
    update: useMutation({
      mutationFn: ({ id, patch }: { id: string; patch: Partial<MeetingInput> }) =>
        calendarApi.update(id, patch),
      onSuccess: settle,
    }),
    cancel: useMutation({
      mutationFn: (id: string) => calendarApi.cancel(id),
      onSuccess: (_, id) => place(client, channelId, null, id),
    }),
  }
}
