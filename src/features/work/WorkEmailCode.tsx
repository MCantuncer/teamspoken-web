import { type FormEvent, useState } from 'react'
import { fieldClass } from '@/components/Dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import { textAction } from '@/features/auth/CenteredCard'

/**
 * The work email's code: six digits from the email, typed back. The caller's own button
 * submits the form (`formId`), so each place keeps its footer.
 */
export function WorkEmailCode({
  email,
  formId,
  problem,
  onConfirm,
  onResend,
  onLater,
}: {
  email: string
  formId: string
  problem: string | null
  onConfirm: (code: string) => void
  onResend: () => Promise<boolean>
  onLater: () => void
}) {
  const [code, setCode] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (/^\d{6}$/.test(code)) onConfirm(code)
  }
  return (
    <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-3" data-work-code>
      <p className="text-[15px] leading-6 text-(--ts-text-2)">
        We sent a 6-digit code to <span className="text-(--ts-text)">{email}</span>. Type it here to use it as
        your work email.
      </p>
      <label htmlFor={`${formId}-code`} className="sr-only">
        Code from the email
      </label>
      <input
        id={`${formId}-code`}
        value={code}
        onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
        inputMode="numeric"
        autoComplete="one-time-code"
        // biome-ignore lint/a11y/noAutofocus: the step's one field, right after the code was sent.
        autoFocus
        placeholder="000000"
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? `${formId}-problem` : undefined}
        className={`${fieldClass} text-center text-[20px] font-semibold tracking-[0.4em] tabular-nums`}
      />
      {problem && (
        <p id={`${formId}-problem`} role="alert" className="text-[13px] leading-5 text-(--ts-text-2)">
          {problem}
        </p>
      )}
      <span className="flex flex-wrap items-center gap-x-4">
        <button
          type="button"
          className={textAction}
          onClick={() =>
            void onResend().then((sent) =>
              sent
                ? toast.success('Code sent', { description: `Check ${email}.` })
                : toast.info('Code already sent', { description: 'Wait a minute before asking again.' }),
            )
          }
        >
          Send a new code
        </button>
        <button type="button" className={textAction} onClick={onLater}>
          Confirm later
        </button>
      </span>
    </form>
  )
}
