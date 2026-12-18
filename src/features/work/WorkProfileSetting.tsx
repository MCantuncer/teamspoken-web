import type { FormEvent } from 'react'
import { useMe } from '@/api/queries'
import {
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  listButton,
  mainAnswer,
} from '@/components/Dialog'
import { GlassDialog } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import { textAction } from '@/features/auth/CenteredCard'
import { useShell } from '@/features/shell/shellContext'
import type { DialogController } from '@/lib/dialog'
import { useWorkProfileFlow } from './useWorkProfileFlow'
import { WorkEmailCode } from './WorkEmailCode'
import { WorkProfileFields } from './WorkProfileFields'
import { workName } from './workName'

/** Settings' row for the work profile: who Work channels see, and a way to change it. */
export function WorkProfileSetting() {
  const { openWorkProfile } = useShell()
  const me = useMe().data
  const profile = me?.workProfile
  return (
    <div className="flex min-h-10 items-center justify-between gap-4">
      <span className="flex min-w-0 flex-col">
        <span className="text-[15px] leading-5 text-(--ts-text)">Work profile</span>
        <span className="truncate text-[13px] leading-5 text-(--ts-text-2)">
          {me?.workEmailPending
            ? `Waiting for the code sent to ${me.workEmailPending}`
            : profile
              ? [workName(profile), profile.role].filter(Boolean).join(' · ')
              : 'Your real name, for Work channels.'}
        </span>
      </span>
      <button type="button" className={listButton} onClick={openWorkProfile}>
        {profile ? 'Edit' : 'Add'}
      </button>
    </div>
  )
}

export const submitButton =
  'inline-flex h-10 flex-1 cursor-pointer items-center justify-center rounded-full px-4 text-[13px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent) disabled:opacity-40'

/** The work profile's own card, opened from Settings in its place; closing it goes back there. */
export function WorkProfileDialog({
  controller,
  onClose,
}: {
  controller: DialogController
  onClose: () => void
}) {
  const me = useMe().data
  const flow = useWorkProfileFlow({
    me,
    done: () => {
      toast.success('Work profile saved')
      controller.setOpen(false)
    },
    later: () => controller.setOpen(false),
  })
  const waiting = flow.pending
  const submit = (event: FormEvent) => {
    event.preventDefault()
    void flow.submit()
  }
  return (
    <GlassDialog
      controller={controller}
      onOpenChange={(open) => {
        if (open) return flow.reset()
        onClose()
      }}
    >
      <DialogContent className="w-[min(40rem,calc(100%-2rem))]">
        <DialogTitle>{waiting ? 'Confirm your work email' : 'Work profile'}</DialogTitle>
        {!waiting && (
          <DialogDescription>
            Every Work channel you are in shows this in place of your nickname.
          </DialogDescription>
        )}
        {waiting ? (
          <WorkEmailCode
            email={waiting}
            formId="work-code-settings"
            problem={flow.problem}
            onConfirm={(code) => void flow.confirm(code)}
            onResend={() => flow.resend()}
            onLater={flow.later}
          />
        ) : (
          <form id="work-profile-settings" noValidate onSubmit={submit} data-work-profile>
            <WorkProfileFields
              draft={flow.draft}
              onChange={flow.setDraft}
              nickname={me?.nickname}
              missing={flow.missing}
              signInEmail={flow.signInEmail}
            />
            {flow.problem && (
              <p role="alert" className="mt-3 text-[13px] leading-5 text-(--ts-text-2)">
                {flow.problem}
              </p>
            )}
            {me?.workEmailPending && (
              <p className="mt-3 flex flex-wrap items-center gap-x-3 text-[13px] leading-5 text-(--ts-text-2)">
                A code went to {me.workEmailPending}.
                <button
                  type="button"
                  className={textAction}
                  onClick={() => me.workEmailPending && flow.enterCode(me.workEmailPending)}
                >
                  Enter the code
                </button>
              </p>
            )}
          </form>
        )}
        <DialogFooter>
          <DialogCancel>Cancel</DialogCancel>
          <button
            type="submit"
            form={waiting ? 'work-code-settings' : 'work-profile-settings'}
            disabled={flow.busy}
            className={`${submitButton} ${mainAnswer}`}
          >
            {waiting ? 'Confirm' : 'Save'}
          </button>
        </DialogFooter>
      </DialogContent>
    </GlassDialog>
  )
}
