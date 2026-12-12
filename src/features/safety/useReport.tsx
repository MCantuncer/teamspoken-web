import { useState } from 'react'
import { useReport as useReportMutation } from '@/api/queries'
import type { ReportReason } from '@/api/types'
import { ChoiceDialog } from '@/components/ChoiceDialog'
import { createDialogController } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'

const REASONS: { reason: ReportReason; label: string }[] = [
  { reason: 'harassment', label: 'Harassment or bullying' },
  { reason: 'hate', label: 'Hate' },
  { reason: 'threat', label: 'Threat or violence' },
  { reason: 'sexual', label: 'Sexual content' },
  { reason: 'child_safety', label: 'A child’s safety' },
  { reason: 'underage', label: 'Under 18' },
  { reason: 'spam', label: 'Spam' },
  { reason: 'other', label: 'Something else' },
]

type Target =
  | { kind: 'message'; messageId: string; name: string }
  | { kind: 'member'; channelId: string; userId: string; name: string }

/**
 * Reporting a message or a person: a choice of reasons, then a quiet thank-you. Only Speik's
 * admins see reports; the person reported is not told who reported them.
 */
export function useReport() {
  const report = useReportMutation()
  const [dialog] = useState(() => createDialogController())
  const [target, setTarget] = useState<Target | null>(null)

  const open = (next: Target) => {
    setTarget(next)
    dialog.open()
  }

  const send = (reason: ReportReason) => {
    if (!target) return
    const input =
      target.kind === 'message'
        ? { messageId: target.messageId, reason }
        : { channelId: target.channelId, userId: target.userId, reason }
    report.mutate(input, {
      onSuccess: () =>
        toast.success('Thanks for telling us', { description: 'An admin will look at it soon.' }),
      onError: (error) => toast.error('Report not sent', { description: error.message }),
    })
  }

  const reportDialog = (
    <ChoiceDialog
      controller={dialog}
      title={target?.kind === 'message' ? 'Report this message?' : `Report ${target?.name ?? 'them'}?`}
      description={`Only Speik’s admins see reports. ${target?.name ?? 'They'} won’t know who sent it.`}
      choices={REASONS.map(({ reason, label }) => ({ label, onChoose: () => send(reason) }))}
    />
  )

  return {
    reportMessage: (messageId: string, name: string) => open({ kind: 'message', messageId, name }),
    reportMember: (channelId: string, userId: string, name: string) =>
      open({ kind: 'member', channelId, userId, name }),
    reportDialog,
  }
}
