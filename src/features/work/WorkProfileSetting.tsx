import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { api } from '@/api/endpoints'
import { keys, useMe } from '@/api/queries'
import type { Me } from '@/api/types'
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
import { useShell } from '@/features/shell/shellContext'
import type { DialogController } from '@/lib/dialog'
import { draftOf, readDraft, type WorkDraft, WorkProfileFields } from './WorkProfileFields'
import { workName } from './workName'

/** Settings' row for the work profile: who Work channels see, and a way to change it. */
export function WorkProfileSetting() {
  const { openWorkProfile } = useShell()
  const profile = useMe().data?.workProfile
  return (
    <div className="flex min-h-10 items-center justify-between gap-4">
      <span className="flex min-w-0 flex-col">
        <span className="text-[15px] leading-5 text-(--ts-text)">Work profile</span>
        <span className="truncate text-[13px] leading-5 text-(--ts-text-2)">
          {profile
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

/** The work profile's own card, opened from Settings in its place; closing it goes back there. */
export function WorkProfileDialog({
  controller,
  onClose,
}: {
  controller: DialogController
  onClose: () => void
}) {
  const client = useQueryClient()
  const me = useMe().data
  const [draft, setDraft] = useState<WorkDraft>(() => draftOf(me?.workProfile))
  const [missing, setMissing] = useState<'firstName' | 'lastName' | null>(null)
  const save = useMutation({
    mutationFn: api.setWorkProfile,
    onSuccess: (workProfile) => {
      client.setQueryData<Me | null>(keys.me, (old) => old && { ...old, workProfile })
      toast.success('Work profile saved')
      controller.setOpen(false)
    },
    onError: (error) => toast.error('Work profile not saved', { description: error.message }),
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const read = readDraft(draft)
    setMissing(read.missing ?? null)
    if (read.profile) save.mutate(read.profile)
    else document.querySelector<HTMLInputElement>(`[data-work-field="${read.missing}"]`)?.focus()
  }
  return (
    <GlassDialog
      controller={controller}
      onOpenChange={(open) => {
        if (open) {
          setDraft(draftOf(me?.workProfile))
          setMissing(null)
          return
        }
        onClose()
      }}
    >
      <DialogContent className="w-[min(40rem,calc(100%-2rem))]">
        <DialogTitle>Work profile</DialogTitle>
        <DialogDescription>
          Every Work channel you are in shows this in place of your nickname.
        </DialogDescription>
        <form className="flex flex-col gap-4" noValidate onSubmit={submit} data-work-profile>
          <WorkProfileFields draft={draft} onChange={setDraft} nickname={me?.nickname} missing={missing} />
          <DialogFooter>
            <DialogCancel>Cancel</DialogCancel>
            <button
              type="submit"
              disabled={save.isPending}
              className={`inline-flex h-10 flex-1 cursor-pointer items-center justify-center rounded-full px-4 text-[13px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-(--ts-accent) disabled:opacity-40 ${mainAnswer}`}
            >
              Save
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </GlassDialog>
  )
}
