import { useId, useState } from 'react'
import type { MyChannel } from '@/api/types'
import { Choice } from '@/components/Choice'
import {
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogMain,
  DialogTitle,
} from '@/components/Dialog'
import { GlassDialog } from '@/components/liquid-glass/glass-dialog'
import type { DialogController } from '@/lib/dialog'
import { inviteToChannel } from './invite'

const EXPIRES = [
  { value: 1, label: '1 hour' },
  { value: 24, label: '1 day' },
  { value: 24 * 7, label: '7 days' },
  { value: 24 * 30, label: '30 days' },
] as const

const USES = [
  { value: 1, label: '1', 'aria-label': 'One person' },
  { value: 5, label: '5', 'aria-label': '5 people' },
  { value: 25, label: '25', 'aria-label': '25 people' },
  { value: 100, label: '100', 'aria-label': '100 people' },
] as const

/** "Invite people": how long the link works and for how many, then Copy link makes and copies it. */
export function InviteDialog({ controller, channel }: { controller: DialogController; channel: MyChannel }) {
  const [hours, setHours] = useState<number>(24 * 7)
  const [uses, setUses] = useState<number>(1)
  const ids = { expires: useId(), uses: useId() }
  return (
    <GlassDialog controller={controller}>
      <DialogContent className="w-[min(26rem,calc(100%-2rem))]">
        <DialogTitle>Invite people</DialogTitle>
        <DialogDescription>Anyone with the link can join {channel.name}.</DialogDescription>
        <form
          method="dialog"
          className="flex flex-col gap-4"
          onSubmit={() =>
            void inviteToChannel(channel.id, channel.name, { expiresInHours: hours, maxUses: uses })
          }
        >
          <div className="flex flex-col gap-2">
            <span className="text-[15px] leading-5 text-(--ts-text)" id={ids.expires}>
              Expires after
            </span>
            <Choice options={EXPIRES} value={hours} onChange={setHours} labelledBy={ids.expires} />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-[15px] leading-5 text-(--ts-text)" id={ids.uses}>
              People it lets in
            </span>
            <Choice options={USES} value={uses} onChange={setUses} labelledBy={ids.uses} />
          </div>
          <DialogFooter>
            <DialogCancel>Cancel</DialogCancel>
            <DialogMain type="submit">Copy link</DialogMain>
          </DialogFooter>
        </form>
      </DialogContent>
    </GlassDialog>
  )
}
