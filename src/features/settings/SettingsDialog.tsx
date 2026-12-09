import { useQueryClient } from '@tanstack/react-query'
import { api } from '@/api/endpoints'
import { keys } from '@/api/queries'
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from '@/components/liquid-glass/glass-dialog'
import { voice } from '@/features/voice/session'
import type { DialogController } from '@/lib/dialog'
import { AudioDevices } from './AudioDevices'
import { NicknameField } from './NicknameField'
import { PushToTalkSetting } from './PushToTalkSetting'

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
      <GlassDialogContent className="w-[min(30rem,calc(100%-2rem))]">
        <GlassDialogTitle>Settings</GlassDialogTitle>
        <GlassDialogDescription>Saved on this device, except your nickname.</GlassDialogDescription>
        <div className="-mx-1 flex min-h-0 flex-col gap-6 overflow-y-auto px-1 pb-1">
          <NicknameField />
          <PushToTalkSetting />
          <AudioDevices />
        </div>
        <GlassDialogFooter>
          <GlassDialogClose variant="destructive" onClick={() => void signOut()}>
            Sign Out
          </GlassDialogClose>
          <GlassDialogClose variant="solid">Done</GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}
