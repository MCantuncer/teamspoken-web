import { useQueryClient } from '@tanstack/react-query'
import { api } from '@/api/endpoints'
import { keys } from '@/api/queries'
import {
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogMain,
  DialogTitle,
} from '@/components/Dialog'
import { GlassDialog } from '@/components/liquid-glass/glass-dialog'
import { voice } from '@/features/voice/session'
import type { DialogController } from '@/lib/dialog'
import { AccountSettings } from './AccountSettings'
import { AudioDevices } from './AudioDevices'
import { DrawingsSetting } from './DrawingsSetting'
import { NicknameField } from './NicknameField'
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
        <DialogDescription>Saved on this device, except your nickname, email and password.</DialogDescription>
        <div className="-mx-3 flex min-h-0 flex-col gap-6 overflow-x-hidden overflow-y-auto px-3 pb-1">
          <NicknameField />
          <AccountSettings />
          <ThemeSetting />
          <PushToTalkSetting />
          <ShortcutsSetting />
          <DrawingsSetting />
          <AudioDevices />
        </div>
        <DialogFooter>
          <DialogCancel onClick={() => void signOut()}>Log out</DialogCancel>
          <DialogMain>Done</DialogMain>
        </DialogFooter>
      </DialogContent>
    </GlassDialog>
  )
}
