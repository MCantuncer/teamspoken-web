import { PlusSignIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useState } from 'react'
import { useMe } from '@/api/queries'
import { GlassButton } from '@/components/liquid-glass'
import { createDialogController } from '@/components/liquid-glass/glass-dialog'
import { InviteButton } from './InviteButton'
import { RoomList } from './RoomList'
import { RoomNameDialog } from './RoomNameDialog'
import { UserBar } from './UserBar'

/** The left panel: the group, its rooms with who is in each call, and you. */
export function Sidebar() {
  const me = useMe().data
  const isOwner = me?.user.role === 'owner'
  const [createRoom] = useState(() => createDialogController())

  return (
    <nav
      aria-label="Rooms"
      className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] rounded-3xl border border-white/10 bg-[#0c0c14] md:bg-neutral-950/55 md:backdrop-blur-xl"
    >
      <header className="flex h-16 items-center justify-between gap-2 border-b border-white/[0.06] px-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-[0.18em] text-white/40 uppercase">Group</p>
          <h1 className="truncate text-[15px] font-semibold tracking-tight">{me?.groupName}</h1>
        </div>
        {isOwner && (
          <GlassButton aria-label="Add room" className="w-10 !px-0" onClick={() => void createRoom.open()}>
            <HugeiconsIcon icon={PlusSignIcon} />
          </GlassButton>
        )}
      </header>

      <div className="min-h-0 overflow-y-auto px-2 py-3">
        <RoomList />
      </div>

      <footer className="flex flex-col gap-3 border-t border-white/[0.06] p-3">
        <InviteButton />
        <UserBar />
      </footer>

      {isOwner && <RoomNameDialog controller={createRoom} mode="create" />}
    </nav>
  )
}
