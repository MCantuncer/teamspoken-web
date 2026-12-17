import { useQueryClient } from '@tanstack/react-query'
import { api } from '@/api/endpoints'
import { keys, useMe } from '@/api/queries'
import { DialogContent, DialogDescription, DialogFooter, DialogMain, DialogTitle } from '@/components/Dialog'
import { GlassDialog } from '@/components/liquid-glass/glass-dialog'
import { voice } from '@/features/voice/session'
import { WorkProfileSetting } from '@/features/work/WorkProfileSetting'
import type { DialogController } from '@/lib/dialog'
import { AccountSettings } from './AccountSettings'
import { AlertsSetting } from './AlertsSetting'
import { AudioDevices } from './AudioDevices'
import { DrawingsSetting } from './DrawingsSetting'
import { NicknameField } from './NicknameField'
import { ProfilePhoto } from './ProfilePhoto'
import { PushToTalkSetting } from './PushToTalkSetting'
import { ShortcutsSetting } from './ShortcutsSetting'
import { ThemeSetting } from './ThemeSetting'

type Props = { controller: DialogController }

export function SettingsDialog({ controller }: Props) {
  const client = useQueryClient()

  const signOut = async () => {
    await voice.leave()
    await api.logout().catch(() => {})
    client.setQueryData(keys.me, null)
    client.removeQueries({ predicate: (query) => query.queryKey[0] !== 'me' })
  }

  return (
    <GlassDialog controller={controller}>
      <DialogContent className="w-[min(30rem,calc(100%-2rem))] text-[13px]">
        <DialogTitle>Settings</DialogTitle>
        <DialogDescription>
          Saved on this device, except your photo, nickname, work profile, email and password.
        </DialogDescription>
        <div className="-mx-3 flex min-h-0 flex-col gap-6 overflow-x-hidden overflow-y-auto px-3 pb-1">
          <ProfilePhoto />
          <NicknameField />
          <WorkProfileSetting />
          <AccountSettings />
          <ThemeSetting />
          <PushToTalkSetting />
          <ShortcutsSetting />
          <DrawingsSetting />
          <AlertsSetting />
          <AudioDevices />
          <LogOut onLogOut={() => void signOut()} />
        </div>
        {/* One way out of Settings: Done. Log out is a row of its own at the end of the list, never
            beside Done, where it read as Back. */}
        <DialogFooter>
          <DialogMain>Done</DialogMain>
        </DialogFooter>
      </DialogContent>
    </GlassDialog>
  )
}

/** The list's last row, under a rule: who is logged in here, and the way out, in the warning red. */
function LogOut({ onLogOut }: { onLogOut: () => void }) {
  const email = useMe().data?.account?.email
  return (
    <div className="flex min-h-10 items-center justify-between gap-4 border-t border-(--ts-line) pt-4">
      <span className="min-w-0 truncate text-[13px] leading-5 text-(--ts-text-2)">
        {email ? `Logged in as ${email}` : 'Logged in on this device'}
      </span>
      <button
        type="button"
        onClick={onLogOut}
        className="ts-row -mr-1 h-10 shrink-0 cursor-pointer rounded-full px-3 text-[13px] font-medium text-(--ts-danger) outline-none hover:bg-(--ts-danger)/10 focus-visible:ring-2 focus-visible:ring-(--ts-accent)"
      >
        Log out
      </button>
    </div>
  )
}
