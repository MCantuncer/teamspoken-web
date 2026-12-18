import { ArrowDown01Icon, ViewIcon } from '@hugeicons/core-free-icons'
import { useId, useMemo } from 'react'
import type { WorkProfile, WorkProfileInput } from '@/api/types'
import { fieldClass } from '@/components/Dialog'
import { Icon } from '@/components/Icon'
import { allZones, browserZone, zoneLabel } from './workName'

/** The form's values: plain strings while typing. */
export type WorkDraft = { firstName: string; lastName: string; role: string; timeZone: string; email: string }

export const NAME_MAX = 40
export const ROLE_MAX = 60

/**
 * A draft from a saved profile, or a blank one in this browser's time zone. The email starts as
 * the saved work email, else the sign-in email.
 */
export const draftOf = (profile: WorkProfile | null | undefined, signInEmail?: string | null): WorkDraft => ({
  firstName: profile?.firstName ?? '',
  lastName: profile?.lastName ?? '',
  role: profile?.role ?? '',
  timeZone: profile ? (profile.timeZone ?? '') : browserZone(),
  email: profile?.email ?? signInEmail ?? '',
})

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type Missing = 'firstName' | 'lastName' | 'email'

/** The profile to save with its email, or the first field still wrong. */
export function readDraft(
  draft: WorkDraft,
):
  | { profile: WorkProfileInput; email: string | null; missing?: never }
  | { profile?: never; email?: never; missing: Missing } {
  const firstName = draft.firstName.trim()
  const lastName = draft.lastName.trim()
  const email = draft.email.trim()
  if (!firstName) return { missing: 'firstName' }
  if (!lastName) return { missing: 'lastName' }
  if (email && !EMAIL.test(email)) return { missing: 'email' }
  return {
    profile: { firstName, lastName, role: draft.role.trim() || null, timeZone: draft.timeZone || null },
    email: email || null,
  }
}

const PROBLEM: Record<Missing, string> = {
  firstName: 'Add your first name.',
  lastName: 'Add your last name.',
  email: 'Enter a valid email, or leave it empty.',
}

const label = 'text-[13px] leading-5 text-(--ts-text-2)'

/**
 * First and last name (required), role and time zone (optional), and a line saying who sees
 * them. Shared by the first Work join, a new Work channel and Settings.
 */
export function WorkProfileFields({
  draft,
  onChange,
  nickname,
  missing,
  signInEmail,
  showEmail = true,
}: {
  draft: WorkDraft
  onChange: (draft: WorkDraft) => void
  /** Shown in the line about Friends channels. */
  nickname: string | undefined
  /** The field still wrong after a try, which gets a line under it. */
  missing?: Missing | null
  /** The account's sign-in email: the work email field says so while it holds it. */
  signInEmail?: string | null | undefined
  /** A new account has no confirmed email yet: its sign-in email becomes the work email later. */
  showEmail?: boolean
}) {
  const id = useId()
  const same = !!signInEmail && draft.email.trim().toLowerCase() === signInEmail.toLowerCase()
  const zones = useMemo(() => {
    const known = allZones()
    // A zone the list leaves out (some browsers say plain "UTC") stays pickable as it is.
    const current = draft.timeZone
    return !current || known.some((each) => each.zone === current)
      ? known
      : [{ zone: current, label: zoneLabel(current) }, ...known]
  }, [draft.timeZone])
  const set = (key: keyof WorkDraft) => (event: { target: { value: string } }) =>
    onChange({ ...draft, [key]: event.target.value })
  const name = (key: 'firstName' | 'lastName', words: string, autoComplete: string) => (
    <span className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={`${id}-${key}`} className={label}>
        {words}
      </label>
      <input
        id={`${id}-${key}`}
        data-work-field={key}
        value={draft[key]}
        onChange={set(key)}
        maxLength={NAME_MAX}
        autoComplete={autoComplete}
        aria-invalid={missing === key ? true : undefined}
        aria-describedby={missing === key ? `${id}-missing` : undefined}
        className={fieldClass}
      />
    </span>
  )
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {name('firstName', 'First name', 'given-name')}
        {name('lastName', 'Last name', 'family-name')}
        {(missing === 'firstName' || missing === 'lastName') && (
          <p
            id={`${id}-missing`}
            role="alert"
            className="text-[13px] leading-5 text-(--ts-text-2) sm:col-span-2"
          >
            {PROBLEM[missing]}
          </p>
        )}
      </div>
      {showEmail && (
        <span className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor={`${id}-email`} className={label}>
            Work email
          </label>
          <span className="relative flex">
            <input
              id={`${id}-email`}
              data-work-field="email"
              type="email"
              value={draft.email}
              onChange={set('email')}
              autoComplete="email"
              aria-invalid={missing === 'email' ? true : undefined}
              aria-describedby={`${id}-email-note`}
              className={`${fieldClass} ${same ? 'sm:pr-40' : ''}`}
            />
            {same && (
              <span
                aria-hidden
                className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-[13px] text-(--ts-text-3) max-sm:hidden"
              >
                Your sign-in email
              </span>
            )}
          </span>
          <span
            id={`${id}-email-note`}
            role={missing === 'email' ? 'alert' : undefined}
            className="text-[13px] leading-5 text-(--ts-text-3)"
          >
            {missing === 'email'
              ? PROBLEM.email
              : same
                ? 'Your sign-in email. Use another address for work and we send it a code to confirm it.'
                : 'We send this address a code to confirm it.'}
          </span>
        </span>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <span className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor={`${id}-role`} className={label}>
            Role <span className="text-(--ts-text-3)">optional</span>
          </label>
          <input
            id={`${id}-role`}
            value={draft.role}
            onChange={set('role')}
            maxLength={ROLE_MAX}
            autoComplete="organization-title"
            placeholder="Product designer"
            className={fieldClass}
          />
        </span>
        <span className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor={`${id}-zone`} className={label}>
            Time zone
          </label>
          <span className="relative flex">
            <select
              id={`${id}-zone`}
              value={draft.timeZone}
              onChange={set('timeZone')}
              className={`${fieldClass} cursor-pointer appearance-none truncate pr-10 [color-scheme:dark]`}
            >
              <option value="">Don’t show</option>
              {zones.map((each) => (
                <option key={each.zone} value={each.zone}>
                  {each.label}
                </option>
              ))}
            </select>
            <span
              aria-hidden
              className="pointer-events-none absolute top-1/2 right-4 flex -translate-y-1/2 text-(--ts-text-3)"
            >
              <Icon icon={ArrowDown01Icon} size={14} />
            </span>
          </span>
        </span>
      </div>
      <p className="flex items-start gap-2.5 rounded-[14px] border border-white/[0.07] bg-white/[0.03] px-3.5 py-2.5 text-[13px] leading-5 text-(--ts-text-2)">
        <span className="mt-0.5 grid shrink-0 text-(--ts-text-3)">
          <Icon icon={ViewIcon} size={14} />
        </span>
        <span>
          {showEmail
            ? 'Only shown in Work channels.'
            : 'Only shown in Work channels. Your sign-in email joins it once you confirm it.'}
          {nickname ? (
            <>
              {' '}
              Friends channels keep your nickname, <span className="text-(--ts-text)">{nickname}</span>.
            </>
          ) : (
            ' Friends channels keep your nickname.'
          )}
        </span>
      </p>
    </div>
  )
}
