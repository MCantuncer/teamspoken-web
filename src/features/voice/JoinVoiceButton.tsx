import { CallIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { GlassActionButton } from '@/components/liquid-glass'
import { toast } from '@/components/liquid-glass/glass-toast'
import { voice } from './session'
import { useVoice } from './useVoice'

/** The room's main action. One per screen, as the kit asks. */
export function JoinVoiceButton({ roomId }: { roomId: string }) {
  const { roomId: current, status } = useVoice()
  const elsewhere = current !== null && current !== roomId && status !== 'idle'
  return (
    <GlassActionButton
      resetKey={roomId}
      material="tinted"
      className="bg-accent text-neutral-950"
      icon={<HugeiconsIcon icon={CallIcon} />}
      pendingLabel="Joining"
      successLabel="Joined"
      errorLabel="Couldn’t join, retry"
      onAction={() => voice.join(roomId)}
      onActionError={(error) =>
        toast.error('Couldn’t join voice', {
          description:
            error instanceof Error && /permission|notallowed/i.test(`${error.name} ${error.message}`)
              ? 'Allow the microphone for this site, then try again.'
              : 'The voice server didn’t answer. Try again in a moment.',
        })
      }
    >
      {elsewhere ? 'Move voice here' : 'Join voice'}
    </GlassActionButton>
  )
}
