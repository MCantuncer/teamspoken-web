import { HashtagIcon, VolumeHighIcon } from '@hugeicons/core-free-icons'
import type { IconSvgElement } from '@hugeicons/react'
import { type FormEvent, useState } from 'react'
import {
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogMain,
  DialogTitle,
  fieldClass,
} from '@/components/Dialog'
import { Icon } from '@/components/Icon'
import { GlassDialog } from '@/components/liquid-glass/glass-dialog'
import type { DialogController } from '@/lib/dialog'

type Kind = { voiceEnabled: boolean; icon: IconSvgElement; title: string; detail: string }

const KINDS: Kind[] = [
  {
    voiceEnabled: true,
    icon: VolumeHighIcon,
    title: 'Voice and chat',
    detail: 'Talk, share screens and write',
  },
  { voiceEnabled: false, icon: HashtagIcon, title: 'Chat only', detail: 'Messages, no call' },
]

/** Names a new room and says what it is for: a room with a call, or a chat-only room. */
export function NewRoomDialog({
  controller,
  onSubmit,
}: {
  controller: DialogController
  onSubmit: (room: { name: string; voiceEnabled: boolean }) => void
}) {
  // A fresh form each time it opens: an empty name, and voice, the usual room.
  const [key, setKey] = useState(0)
  const submit = (event: FormEvent<HTMLFormElement>) => {
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') ?? '').trim()
    if (name) onSubmit({ name, voiceEnabled: form.get('kind') !== 'chat' })
  }
  return (
    <GlassDialog controller={controller} onOpenChange={(open) => open && setKey((k) => k + 1)}>
      <DialogContent>
        <DialogTitle>New room</DialogTitle>
        <DialogDescription>Every room has its own chat. Pick whether it has a call too.</DialogDescription>
        <form key={key} method="dialog" className="flex flex-col gap-4" onSubmit={submit}>
          <input
            name="name"
            aria-label="Room name"
            placeholder="Room name"
            required
            maxLength={50}
            autoComplete="off"
            className={fieldClass}
          />
          <fieldset className="flex flex-col gap-2">
            <legend className="sr-only">Room type</legend>
            {KINDS.map((kind) => (
              <label
                key={kind.title}
                className="ts-row flex h-14 cursor-pointer items-center gap-3 rounded-[20px] border border-transparent px-4 hover:bg-(--ts-raised)/60 has-checked:border-(--ts-line) has-checked:bg-(--ts-raised) has-focus-visible:ring-2 has-focus-visible:ring-(--ts-accent) has-focus-visible:ring-inset"
              >
                <input
                  type="radio"
                  name="kind"
                  value={kind.voiceEnabled ? 'voice' : 'chat'}
                  defaultChecked={kind.voiceEnabled}
                  className="peer sr-only"
                />
                <span className="flex shrink-0 text-(--ts-text-2)">
                  <Icon icon={kind.icon} size={20} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[15px] leading-5 text-(--ts-text)">{kind.title}</span>
                  <span className="text-[13px] leading-4 text-(--ts-text-2)">{kind.detail}</span>
                </span>
                {/* The radio's mark: a ring, filled with the accent when picked. */}
                <span
                  aria-hidden
                  className="grid size-4 shrink-0 place-items-center rounded-full border border-(--ts-text-3) peer-checked:border-(--ts-accent) peer-checked:[&>span]:opacity-100"
                >
                  <span className="size-2 rounded-full bg-(--ts-accent) opacity-0" />
                </span>
              </label>
            ))}
          </fieldset>
          <DialogFooter>
            <DialogCancel>Cancel</DialogCancel>
            <DialogMain type="submit">Create</DialogMain>
          </DialogFooter>
        </form>
      </DialogContent>
    </GlassDialog>
  )
}
