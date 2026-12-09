import { CallEnd01Icon, ComputerScreenShareIcon, Video01Icon, VideoOffIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem } from '@/components/liquid-glass'
import { toast } from '@/components/liquid-glass/glass-toast'
import { voice } from './session'
import { useVoice } from './useVoice'

const failed = (what: string) => (error: unknown) => {
  // Cancelling the browser's picker is not an error worth a toast.
  if (error instanceof DOMException && error.name === 'NotAllowedError') return
  toast.error(`${what} didn’t start`, { description: error instanceof Error ? error.message : undefined })
}

/** In a call: camera and screen share in one body, and Leave on its own. One 40 px row. */
export function CallControls() {
  const { camera, screen, status, audioBlocked } = useVoice()
  const connected = status === 'connected'

  return (
    <>
      {audioBlocked && <GlassButton onClick={() => void voice.startAudio()}>Turn on sound</GlassButton>}
      {status === 'connecting' || status === 'reconnecting' ? (
        <span role="status" className="text-sm text-white/55">
          {status === 'connecting' ? 'Connecting…' : 'Reconnecting…'}
        </span>
      ) : null}
      <GlassButtonGroup aria-label="Share">
        <GlassButtonGroupItem
          reveal={camera ? 'Stop camera' : 'Camera'}
          aria-pressed={camera}
          disabled={!connected}
          onClick={() => void voice.setCamera(!camera).catch(failed('Camera'))}
        >
          <HugeiconsIcon icon={camera ? VideoOffIcon : Video01Icon} />
        </GlassButtonGroupItem>
        <GlassButtonGroupItem
          reveal={screen ? 'Stop sharing' : 'Share screen'}
          aria-pressed={screen}
          disabled={!connected}
          onClick={() => void voice.setScreen(!screen).catch(failed('Screen share'))}
        >
          <HugeiconsIcon icon={ComputerScreenShareIcon} className={screen ? 'text-accent' : ''} />
        </GlassButtonGroupItem>
      </GlassButtonGroup>
      <GlassButton
        material="tinted"
        className="bg-rose-500 text-white"
        icon={<HugeiconsIcon icon={CallEnd01Icon} />}
        iconPosition="start"
        onClick={() => voice.leave()}
      >
        Leave
      </GlassButton>
    </>
  )
}
