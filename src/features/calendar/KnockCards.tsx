import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { keys, useMemberMap } from '@/api/queries'
import type { Room } from '@/api/types'
import { listButton } from '@/components/Dialog'
import { Face } from '@/components/Face'
import { toast } from '@/components/liquid-glass/glass-toast'
import { calendarApi, type MeetingKnock } from './api'
import { knocks, useKnocks } from './knocks'
import { mintButton } from './meetingRoom'

/**
 * People asking to join a meeting I can let them into, one card each, top right (toasts keep the
 * top centre). They stay until answered, here or by someone else who heard the knock.
 */
export function KnockCards() {
  const { waiting } = useKnocks()
  if (!waiting.length) return null
  return (
    <section
      aria-label="Asking to join"
      className="pointer-events-none fixed top-4 right-4 z-50 flex w-[min(360px,calc(100vw-32px))] flex-col gap-2"
    >
      {waiting.map((knock) => (
        <KnockCard key={`${knock.meetingId}:${knock.userId}`} knock={knock} />
      ))}
    </section>
  )
}

function KnockCard({ knock }: { knock: MeetingKnock }) {
  const client = useQueryClient()
  const members = useMemberMap(knock.channelId)
  const [busy, setBusy] = useState(false)
  const name = members.get(knock.userId)?.nickname ?? 'Someone'
  const title =
    client.getQueryData<Room[]>(keys.rooms(knock.channelId))?.find((room) => room.id === knock.roomId)
      ?.meeting?.title ?? 'your meeting'
  const answer = async (letIn: boolean) => {
    setBusy(true)
    try {
      await calendarApi.answerKnock(knock.meetingId, knock.userId, letIn)
    } catch (error) {
      // Answered elsewhere already, or gone: the card has nothing left to do.
      if (!(error instanceof Error && /Nobody is waiting/.test(error.message))) {
        toast.error('Couldn’t answer', {
          description: error instanceof Error ? error.message : 'Try again in a moment.',
        })
        setBusy(false)
        return
      }
    }
    knocks.closed(knock)
  }
  return (
    <div
      role="alertdialog"
      aria-label={`${name} asks to join ${title}`}
      data-knock
      className="ts-arrive pointer-events-auto flex flex-col gap-3 rounded-[14px] border border-(--ts-line-lit) bg-(--ts-surface-solid) p-4 shadow-[0_12px_32px_rgb(0_0_0/0.45)]"
    >
      <div className="flex min-w-0 items-center gap-3">
        <Face userId={knock.userId} name={name} size={32} />
        <div className="min-w-0">
          <p className="truncate text-[15px] leading-5 font-medium">{name}</p>
          <p className="truncate text-[13px] leading-5 text-(--ts-text-2)">Asks to join {title}</p>
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" className={listButton} disabled={busy} onClick={() => void answer(false)}>
          Not now
        </button>
        <button type="button" className={mintButton} disabled={busy} onClick={() => void answer(true)}>
          Let in
        </button>
      </div>
    </div>
  )
}
