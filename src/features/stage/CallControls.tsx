import {
  HeadphoneMuteIcon,
  HeadphonesIcon,
  Mic01Icon,
  MicOff01Icon,
  VoiceIdIcon,
} from '@hugeicons/core-free-icons'
import { HangUpIcon, Icon, NudgeArrow } from '@/components/Icon'
import {
  GlassActionButton,
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
} from '@/components/liquid-glass'
import { toast } from '@/components/liquid-glass/glass-toast'
import { voice } from '@/features/voice/session'
import { useVoice } from '@/features/voice/useVoice'
import { RING, type Turn } from './useTurn'

/** The one key action, in the one accent. */
const action = 'bg-[#4FE3C1] !text-[13px] !font-medium text-[#0B0B0C]'

/**
 * Before joining: Join voice, where the controls will be. It is the app's one page turn: the
 * stage leans in towards the button while the call connects, and a ring opens from it onto the
 * call (`turn` holds the stage still until then, see useTurn.ts).
 */
export function JoinVoice({
  channelId,
  roomId,
  roomName,
  turn,
}: {
  channelId: string
  roomId: string
  roomName: string
  turn: Turn
}) {
  return (
    <GlassActionButton
      material="tinted"
      className={action}
      pendingLabel="Joining"
      successLabel="Joined"
      errorLabel="Try again"
      icon={<NudgeArrow />}
      aria-label={`Join voice in ${roomName}`}
      onAction={() => {
        turn.begin()
        return voice.join(channelId, roomId)
      }}
      onActionError={(error) => {
        turn.land()
        toast.error('Couldn’t join voice', {
          description: error instanceof Error ? error.message : 'Try again in a moment.',
        })
      }}
      sweep={{ from: 'center', colors: RING, change: turn.land }}
    >
      Join voice
    </GlassActionButton>
  )
}

/** Was this a press of Cancel in the browser's screen picker? Then say nothing. */
const cancelled = (error: unknown) =>
  error instanceof Error && /notallowed|permission|cancel/i.test(error.name + error.message)

/**
 * In the call: mic, deafen and noise suppression in one group, then Share screen (the action
 * button), then Leave. `compact` is the phone's row: icons only, noise suppression as a filled well.
 *
 * Off is a crossed icon in the warning red, the way every call app says it: muted crosses the mic,
 * deafened crosses the headphones and the mic with them, since deafen closes the mic too. Pressing
 * the crossed mic opens it again, and ends deafen if that is what closed it.
 */
export function CallControls({ compact = false }: { compact?: boolean }) {
  const { muted, deafened, noiseSuppression, screen } = useVoice()
  // Icon-only items are 40 px squares: one touch target, and the phone row fits 358 px.
  const square = 'w-10 !px-0'
  const micOff = muted || deafened
  const off = '!text-(--ts-danger)'

  return (
    <div className={`flex items-center ${compact ? 'gap-2' : 'gap-3'}`}>
      <GlassButtonGroup
        aria-label="Voice"
        material="clear"
        tint={0.08}
        className="!font-medium !text-(--ts-text) [--glass-tint:#ffffff]"
      >
        <GlassButtonGroupItem
          aria-label={micOff ? 'Unmute' : 'Mute'}
          aria-pressed={micOff}
          onClick={() => voice.setMuted(!micOff)}
          className={`${square} ${micOff ? off : ''}`}
        >
          <Icon icon={micOff ? MicOff01Icon : Mic01Icon} />
        </GlassButtonGroupItem>
        <GlassButtonGroupItem
          aria-label={deafened ? 'Undeafen' : 'Deafen'}
          aria-pressed={deafened}
          onClick={() => voice.setDeafened(!deafened)}
          className={`${square} ${deafened ? off : ''}`}
        >
          <Icon icon={deafened ? HeadphoneMuteIcon : HeadphonesIcon} />
        </GlassButtonGroupItem>
        {!compact && <GlassButtonGroupSeparator />}
        {/* The icon, the words and the value are the item's own children, never one wrapped
            node: the group swaps each child by itself, and its gap lies between its children. */}
        {compact ? (
          <GlassButtonGroupItem
            aria-label="Noise suppression"
            aria-pressed={noiseSuppression}
            onClick={() => void voice.setNoiseSuppression(!noiseSuppression)}
            className={square}
          >
            {/* Phone: no room for words; "on" is a filled well around the icon. */}
            <span
              className={`grid size-8 place-items-center rounded-full transition-colors duration-150 ${
                noiseSuppression ? 'bg-white/[0.14] text-(--ts-text)' : 'text-(--ts-text-3)'
              }`}
            >
              <Icon icon={VoiceIdIcon} />
            </span>
          </GlassButtonGroupItem>
        ) : (
          <GlassButtonGroupItem
            aria-label="Noise suppression"
            aria-pressed={noiseSuppression}
            onClick={() => void voice.setNoiseSuppression(!noiseSuppression)}
            className="!text-[13px] !font-medium"
          >
            <Icon icon={VoiceIdIcon} />
            <span>Noise suppression</span>
            <span className={noiseSuppression ? 'text-(--ts-text)' : 'text-(--ts-text-3)'}>
              {noiseSuppression ? 'On' : 'Off'}
            </span>
          </GlassButtonGroupItem>
        )}
      </GlassButtonGroup>
      <GlassActionButton
        // A new start each time sharing starts or stops: the droplet splits off again.
        resetKey={screen}
        material="tinted"
        className={action}
        pendingLabel={screen ? 'Stopping' : 'Starting'}
        successLabel={screen ? 'Stopped' : 'Sharing'}
        icon={<NudgeArrow />}
        aria-label={screen ? 'Stop sharing' : 'Share screen'}
        onAction={() => voice.setScreen(!screen)}
        onActionError={(error) => {
          if (!cancelled(error))
            toast.error('Couldn’t share your screen', {
              description: error instanceof Error ? error.message : 'Try again.',
            })
        }}
      >
        {/* The phone's row is 358 px: one word, so the gaps beside the droplet keep their 8 px. */}
        {compact ? (screen ? 'Stop' : 'Share') : screen ? 'Stop sharing' : 'Share screen'}
      </GlassActionButton>
      <GlassButton
        aria-label="Leave call"
        title="Leave call"
        tint={0.08}
        className="w-10 !px-0 [--glass-tint:#ffffff]"
        onClick={() => void voice.leave()}
      >
        <HangUpIcon />
      </GlassButton>
    </div>
  )
}
