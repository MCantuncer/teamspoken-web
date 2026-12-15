import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useMe } from '@/api/queries'
import type { Room } from '@/api/types'
import { ConfirmDialog } from '@/components/Dialog'
import { createConfirm } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import { voice } from '@/features/voice/session'
import { calendarApi } from './api'
import { timeValue } from './week'

/**
 * "Is the meeting over?": asked of the last person to leave a meeting's call before its end time.
 * End meeting closes its room now; Keep open leaves it until the end time, in case someone comes
 * back. Unanswered, the room closes by itself at the end time once its call is empty.
 */
export function MeetingEndAsk() {
  const client = useQueryClient()
  const meId = useMe().data?.id
  const [confirm] = useState(() => createConfirm())
  const [asked, setAsked] = useState<{ title: string; endsAt: string } | null>(null)

  useEffect(() => {
    if (!meId) return
    let last = voice.getSnapshot()
    const off = voice.subscribe(() => {
      const was = last
      const now = voice.getSnapshot()
      last = now
      const left =
        was.roomId && was.status === 'connected' && (now.roomId !== was.roomId || now.status === 'idle')
      if (!left || !was.roomId) return
      const room = client
        .getQueriesData<Room[]>({ queryKey: ['rooms'] })
        .flatMap(([, rooms]) => rooms ?? [])
        .find((each) => each.id === was.roomId)
      const meeting = room?.meeting
      if (!room || !meeting || !meeting.guests.includes(meId)) return
      if (room.voice.some((userId) => userId !== meId)) return
      // After the end time an empty room closes by itself: nothing to ask.
      if (new Date(meeting.endsAt).getTime() <= Date.now()) return
      setAsked({ title: meeting.title, endsAt: meeting.endsAt })
      void confirm().then(async (yes) => {
        if (!yes) return
        try {
          await calendarApi.end(meeting.id)
          toast.success('Meeting ended', { description: meeting.title })
        } catch (error) {
          toast.error('Meeting not ended', {
            description: error instanceof Error ? error.message : 'Try again in a moment.',
          })
        }
      })
    })
    return () => {
      off()
    }
  }, [client, confirm, meId])

  return (
    <ConfirmDialog
      controller={confirm.controller}
      title="Is the meeting over?"
      description={
        asked
          ? `Everyone has left ${asked.title}. End it now, or keep its room open until ${timeValue(new Date(asked.endsAt))} in case someone comes back.`
          : ''
      }
      cancelLabel="Keep open"
      confirmLabel="End meeting"
    />
  )
}
