import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { errorCode } from '@/api/client'
import { api } from '@/api/endpoints'
import { keys } from '@/api/queries'
import type { Me, WorkProfile } from '@/api/types'
import { draftOf, type Missing, readDraft, type WorkDraft } from './WorkProfileFields'

/**
 * The work profile form's state, shared by the first Work join, a new Work channel and Settings:
 * the fields, then (only when the work email is a new address) its code. `done` runs once the
 * profile is saved and the email confirmed or put off.
 */
export function useWorkProfileFlow({
  me,
  done,
  later: putOff = done,
  withEmail = true,
}: {
  me: Me | null | undefined
  done: () => void
  /** "Confirm later" on the code: by default the same as done. */
  later?: () => void
  /** A new account saves its profile with the sign-up; there is no email to set here. */
  withEmail?: boolean
}) {
  const client = useQueryClient()
  const signInEmail = me?.account?.emailVerified ? me.account.email : null
  const [draft, setDraft] = useState<WorkDraft>(() => draftOf(me?.workProfile, signInEmail))
  const [missing, setMissing] = useState<Missing | null>(null)
  const [pending, setPending] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  // The account can load after the form first draws (a page opened straight from a link).
  const meId = me?.id
  const loadedEmail = signInEmail
  // biome-ignore lint/correctness/useExhaustiveDependencies: refill only when the account arrives.
  useEffect(() => {
    if (meId) setDraft(draftOf(me?.workProfile, loadedEmail))
  }, [meId, loadedEmail])

  const keep = (patch: Partial<Me>) =>
    client.setQueryData<Me | null>(keys.me, (old) => old && { ...old, ...patch })

  const reset = () => {
    setDraft(draftOf(me?.workProfile, signInEmail))
    setMissing(null)
    setPending(null)
    setProblem(null)
  }

  /** The fields as a profile, or null after pointing at what is wrong. */
  const read = () => {
    const result = readDraft(withEmail ? draft : { ...draft, email: '' })
    setMissing(result.missing ?? null)
    if (result.missing)
      document.querySelector<HTMLInputElement>(`[data-work-field="${result.missing}"]`)?.focus()
    return result.profile ? result : null
  }

  /** Saves the fields; asks for a code when the email is a new address, else is done. */
  const submit = async () => {
    const result = read()
    if (!result || busy) return
    setBusy(true)
    setProblem(null)
    try {
      let saved: WorkProfile = await api.setWorkProfile(result.profile)
      keep({ workProfile: saved })
      const before = saved.email
      if (withEmail && result.email && result.email.toLowerCase() !== before?.toLowerCase()) {
        const answer = await api.setWorkEmail(result.email)
        saved = answer.workProfile
        keep({ workProfile: saved, workEmailPending: answer.pending })
        if (answer.pending) {
          setPending(answer.pending)
          return
        }
      } else if (withEmail && !result.email && before) {
        keep({ workProfile: await api.removeWorkEmail() })
      }
      done()
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  /** Types back the code; right, and it is done. */
  const confirm = async (code: string) => {
    if (busy) return
    setBusy(true)
    setProblem(null)
    try {
      keep({ workProfile: await api.confirmWorkEmail(code), workEmailPending: null })
      setPending(null)
      done()
    } catch (error) {
      setProblem(
        errorCode(error) === 'wrong_code'
          ? 'That code isn’t right. Check the email and try again.'
          : errorCode(error) === 'code_expired'
            ? 'That code has expired. Send a new one.'
            : error instanceof Error
              ? error.message
              : 'Something went wrong. Try again.',
      )
    } finally {
      setBusy(false)
    }
  }

  /** Mails the code again; false when one went out under a minute ago. */
  const resend = async (to = pending) => {
    if (!to) return false
    const answer = await api.setWorkEmail(to)
    setPending(answer.pending)
    setProblem(null)
    return answer.sent
  }

  /** Leaves the code for later (Settings has it): the work email stays as it was. */
  const later = () => {
    setPending(null)
    setProblem(null)
    putOff()
  }

  /** Opens the code step for a code sent earlier. */
  const enterCode = (email: string) => {
    setProblem(null)
    setPending(email)
  }

  return {
    draft,
    setDraft,
    missing,
    pending,
    busy,
    problem,
    signInEmail,
    read,
    submit,
    confirm,
    resend,
    later,
    enterCode,
    reset,
  }
}

export type WorkProfileFlow = ReturnType<typeof useWorkProfileFlow>
