import {
  HeadphoneMuteIcon,
  HeadphonesIcon,
  Mic01Icon,
  MicOff01Icon,
  Settings01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useMe } from '@/api/queries'
import { Avatar } from '@/components/Avatar'
import { GlassButtonGroup, GlassButtonGroupItem } from '@/components/liquid-glass'
import { keyLabel, useSettings } from '@/features/settings/settingsStore'
import { voice } from '@/features/voice/session'
import { useVoice } from '@/features/voice/useVoice'
import { useShell } from './shellContext'

/** You: avatar, name, what your mic is doing, and the mic / deafen / settings controls. */
export function UserBar() {
  const me = useMe().data?.user
  const { muted, deafened, live, status } = useVoice()
  const { pushToTalk, pushToTalkKey } = useSettings()
  const { openSettings } = useShell()

  const inCall = status === 'connected' || status === 'reconnecting'
  let state = 'Online'
  if (inCall) {
    if (deafened) state = 'Deafened'
    else if (muted) state = 'Muted'
    else if (pushToTalk) state = live ? 'Talking' : `Hold ${keyLabel(pushToTalkKey)} to talk`
    else state = 'Voice connected'
  }

  return (
    <div className="flex h-10 items-center gap-2">
      <Avatar user={me} size="md" online />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate text-sm font-semibold">{me?.nickname}</p>
        <p className={`truncate text-xs ${inCall && live ? 'text-accent' : 'text-white/45'}`}>{state}</p>
      </div>
      <GlassButtonGroup aria-label="Your audio" className="bg-neutral-800 text-white">
        <GlassButtonGroupItem
          aria-label={muted ? 'Unmute' : 'Mute'}
          aria-pressed={muted}
          className="px-0"
          onClick={() => voice.setMuted(!muted)}
        >
          <HugeiconsIcon icon={muted ? MicOff01Icon : Mic01Icon} className={muted ? 'text-rose-500' : ''} />
        </GlassButtonGroupItem>
        <GlassButtonGroupItem
          aria-label={deafened ? 'Undeafen' : 'Deafen'}
          aria-pressed={deafened}
          className="px-0"
          onClick={() => voice.setDeafened(!deafened)}
        >
          <HugeiconsIcon
            icon={deafened ? HeadphoneMuteIcon : HeadphonesIcon}
            className={deafened ? 'text-rose-500' : ''}
          />
        </GlassButtonGroupItem>
        <GlassButtonGroupItem aria-label="Settings" className="px-0" onClick={openSettings}>
          <HugeiconsIcon icon={Settings01Icon} />
        </GlassButtonGroupItem>
      </GlassButtonGroup>
    </div>
  )
}
