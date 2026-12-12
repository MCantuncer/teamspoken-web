import { useState } from 'react'
import { useAdminMutations, useAdminReports } from '@/api/queries'
import type { Report, ReportedPerson, ReportReason } from '@/api/types'
import { ConfirmDialog } from '@/components/Dialog'
import { Face } from '@/components/Face'
import { createConfirm } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import { formatDay, formatFull, formatTime } from '@/lib/format'

export const REASON_LABEL: Record<ReportReason, string> = {
  harassment: 'Harassment',
  hate: 'Hate',
  threat: 'Threat',
  sexual: 'Sexual content',
  child_safety: 'Child safety',
  underage: 'Under 18',
  spam: 'Spam',
  other: 'Something else',
}

const failed = (title: string) => (error: Error) => toast.error(title, { description: error.message })

/**
 * Open reports, one row per person reported, newest first. The only place anyone sees a reported
 * message's text (the API logs each look). An admin dismisses the reports (and lifts any hold),
 * puts the person on hold or lets them go, takes their photo down, or bans them: the account goes
 * and its email stays out. A photo stays visible here while the account is on hold (it is hidden
 * from everyone else).
 * Nothing shows while there are no open reports.
 */
export function Reports() {
  const { data: people = [] } = useAdminReports()
  const { hold, dismiss, ban, removePhoto } = useAdminMutations()
  const [confirmBan] = useState(() => createConfirm())
  const [target, setTarget] = useState<ReportedPerson | null>(null)
  if (people.length === 0) return null

  const askBan = async (person: ReportedPerson) => {
    setTarget(person)
    if (!(await confirmBan())) return
    ban.mutate(person.user.id, {
      onSuccess: () => toast.success(`${person.user.nickname} was banned`),
      onError: failed('Not banned'),
    })
  }

  return (
    <section aria-labelledby="admin-reports" className="mt-2 flex max-h-[45%] min-h-0 shrink-0 flex-col">
      <h2 id="admin-reports" className="flex h-8 items-center text-[13px] text-(--ts-text-3)">
        Reports
        <span className="ml-2 tabular-nums">{people.length}</span>
      </h2>
      <ul className="-mx-3 min-h-0 overflow-y-auto px-3 [scrollbar-width:thin]">
        {people.map((person) => {
          const held = person.user.heldAt !== null
          return (
            <li key={person.user.id} className="border-b border-(--ts-line) py-3 last:border-b-0">
              <div className="flex min-h-10 flex-wrap items-center gap-x-3 gap-y-2">
                <Face
                  userId={person.user.id}
                  name={person.user.nickname}
                  size={32}
                  look={{ photo: person.user.avatarUrl, seed: person.user.avatarSeed }}
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex min-w-0 items-start text-[15px] leading-5">
                    <span className="truncate">{person.user.nickname}</span>
                    {held && <OnHoldBadge />}
                  </span>
                  <span className="truncate text-[13px] leading-5 text-(--ts-text-3)">
                    {person.user.email ?? 'No email'} · joined {formatDay(person.user.createdAt)}
                  </span>
                </span>
                {/* Phone: the answers on their own line, under the name. */}
                <span className="flex shrink-0 basis-full gap-2 pl-11 md:basis-auto md:pl-0">
                  <RowButton
                    onClick={() =>
                      dismiss.mutate(person.user.id, {
                        onSuccess: () => toast.success(`Reports on ${person.user.nickname} dismissed`),
                        onError: failed('Not dismissed'),
                      })
                    }
                  >
                    Dismiss
                  </RowButton>
                  <RowButton
                    onClick={() =>
                      hold.mutate(
                        { userId: person.user.id, onHold: !held },
                        {
                          onSuccess: () =>
                            toast.success(
                              held
                                ? `${person.user.nickname} can write and speak again`
                                : `${person.user.nickname} is on hold`,
                            ),
                          onError: failed('Not changed'),
                        },
                      )
                    }
                  >
                    {held ? 'Release' : 'Hold'}
                  </RowButton>
                  {person.user.avatarUrl && (
                    <RowButton
                      onClick={() =>
                        removePhoto.mutate(person.user.id, {
                          onSuccess: () => toast.success(`${person.user.nickname}’s photo was removed`),
                          onError: failed('Photo not removed'),
                        })
                      }
                    >
                      Remove photo
                    </RowButton>
                  )}
                  <RowButton danger onClick={() => void askBan(person)}>
                    Ban
                  </RowButton>
                </span>
              </div>
              <ul className="mt-2 flex flex-col gap-2 pl-11">
                {person.reports.map((report) => (
                  <ReportLine key={report.id} report={report} />
                ))}
              </ul>
            </li>
          )
        })}
      </ul>
      <ConfirmDialog
        controller={confirmBan.controller}
        title={`Ban ${target?.user.nickname ?? 'this person'}?`}
        description="Their account and messages go for good, and their email can never sign up again."
        confirmLabel="Ban"
      />
    </section>
  )
}

function ReportLine({ report }: { report: Report }) {
  return (
    <li className="flex flex-col gap-1">
      <span className="text-[13px] leading-5 text-(--ts-text-2)">
        <span
          className={
            report.reason === 'child_safety' || report.reason === 'underage'
              ? 'text-(--ts-danger)'
              : 'text-(--ts-text)'
          }
        >
          {REASON_LABEL[report.reason]}
        </span>
        {' · '}
        {report.messageId ? 'a message' : 'the person'}
        {report.channel && ` in ${report.channel.name}`}
        {' · from '}
        {report.reporter.nickname}
        {' · '}
        <time dateTime={report.createdAt} title={formatFull(report.createdAt)}>
          {formatDay(report.createdAt)} {formatTime(report.createdAt)}
        </time>
      </span>
      {report.messageBody && (
        <blockquote className="rounded-lg border border-(--ts-line) bg-(--ts-raised) px-3 py-2 text-[13px] leading-5 break-words whitespace-pre-wrap text-(--ts-text)">
          {report.messageBody}
        </blockquote>
      )}
    </li>
  )
}

function RowButton({
  children,
  onClick,
  danger = false,
}: {
  children: string
  onClick: () => void
  danger?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`ts-row h-8 cursor-pointer rounded-lg border border-(--ts-line) px-3 text-[13px] outline-none hover:bg-(--ts-raised) focus-visible:ring-2 focus-visible:ring-(--ts-accent) focus-visible:ring-inset ${
        danger ? 'text-(--ts-danger)' : 'text-(--ts-text)'
      }`}
    >
      {children}
    </button>
  )
}

/** "On hold", small at the top right of the name, like the Admin badge. */
export function OnHoldBadge() {
  return (
    <span className="mt-[-1px] ml-1 shrink-0 rounded-full border border-(--ts-danger)/50 px-2 text-[11px] leading-4 text-(--ts-danger)">
      On hold
    </span>
  )
}
