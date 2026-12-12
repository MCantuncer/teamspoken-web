import {
  HeadphoneMuteIcon,
  HeadphonesIcon,
  Mic01Icon,
  MicOff01Icon,
  VoiceIdIcon,
} from '@hugeicons/core-free-icons'
import { useEffect, useId, useRef, useState } from 'react'
import { Icon, LeaveIcon, NudgeArrow } from '@/components/Icon'
import {
  GlassActionButton,
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
} from '@/components/liquid-glass'
import { toast } from '@/components/liquid-glass/glass-toast'
import { useTheme } from '@/features/theme/useTheme'
import { voice } from '@/features/voice/session'
import { useVoice } from '@/features/voice/useVoice'
import type { Stage } from './useStage'
import type { Turn } from './useTurn'

/** The one key action, in the one accent. */
const action = 'bg-(--ts-accent) !text-[13px] !font-medium text-[#0B0B0C]'

/**
 * Before joining: Join voice, where the controls will be. It is the app's one page turn: the
 * stage leans in towards the button while the call connects, and a ring opens from it onto the
 * call (`turn` holds the stage still until then, see useTurn.ts).
 */
export function JoinVoice({
  id,
  channelId,
  roomId,
  roomName,
  turn,
}: {
  /** From useJoinOnArrival: a click on the room's row in the sidebar presses this button. */
  id?: string
  channelId: string
  roomId: string
  roomName: string
  turn: Turn
}) {
  const { ring } = useTheme()
  return (
    <GlassActionButton
      id={id}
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
      sweep={{ from: 'center', colors: ring, change: turn.land }}
    >
      Join voice
    </GlassActionButton>
  )
}

/** Was this a press of Cancel in the browser's screen picker? Then say nothing. */
const cancelled = (error: unknown) =>
  error instanceof Error && /notallowed|permission|cancel/i.test(error.name + error.message)

/** Whether a page turn can play right now: what the kit asks itself before a sweep. */
const canTurnPage = () =>
  document.visibilityState === 'visible' &&
  'startViewTransition' in document &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** How long someone's name sits on the button before it goes, and how long the page leans in. */
const NAME_READ_MS = 500
const GUEST_LEAN_MS = 900

/** A name as the button's label: the row has no room for a long one. */
const short = (name: string, most: number) => {
  const letters = Array.from(name)
  return letters.length > most
    ? `${letters
        .slice(0, most - 1)
        .join('')
        .trimEnd()}…`
    : name
}

/**
 * In the call: mic, deafen and noise suppression in one group, then Share screen (the action
 * button), then Leave. `compact` is the phone's row: icons only, noise suppression as a filled well.
 *
 * Off is a crossed icon in the warning red, the way every call app says it: muted crosses the mic,
 * deafened crosses the headphones and the mic with them, since deafen closes the mic too. Pressing
 * the crossed mic opens it again, and ends deafen if that is what closed it.
 *
 * The first stream on the stage is a page turn from the action button (`arrival`, useArrival.ts).
 * My own: the page leans in towards Share screen while the browser's picker is open, and its ring
 * opens onto the picture. Someone else's: the button takes their name, goes by itself, and is
 * Share screen again once their picture is there.
 */
export function CallControls({ compact = false, arrival }: { compact?: boolean; arrival: Stage['arrival'] }) {
  const { muted, deafened, noiseSuppression, screen, held } = useVoice()
  const theme = useTheme()
  // Icon-only items are 40 px squares: one touch target, and the phone row fits 358 px.
  const square = 'w-10 !px-0'
  // A manager's mute or time-out closes the mic until they lift it: it shows crossed, and rests.
  const micOff = muted || deafened || !!held
  const off = '!text-(--ts-danger)'
  // My stream counts once its turn has let it in: until then the button is still starting it.
  const sharing = screen && !arrival.mine
  const guest = arrival.from
  const guestLabel = guest ? short(guest, compact ? 8 : 16) : ''
  // The ring is for the stage's first stream. A second one joins the first with no turn.
  const ring = !!guest || (!sharing && arrival.first)
  const { letIn } = arrival
  const actionId = useId()
  /** The button is turning the page for the stream that is waiting. */
  const guestTurn = useRef(false)
  // The kit's button swells for a few seconds after a success. Someone else's stream is not my
  // success: when their turn ends the button starts afresh as Share screen, at its own size.
  const [lastGuest, setLastGuest] = useState(guest)
  const [guestTurns, setGuestTurns] = useState(0)
  if (lastGuest !== guest) {
    setLastGuest(guest)
    if (lastGuest && !guest) setGuestTurns(guestTurns + 1)
  }

  // Someone else's stream is waiting: their name is on the button, and the button presses itself.
  useEffect(() => {
    guestTurn.current = false
    if (!guest) return
    if (!canTurnPage()) return letIn()
    const id = setTimeout(() => {
      const button = document.getElementById(actionId)
      if (button?.dataset.state === 'idle') button.click()
      // Busy with a press of my own (sharing, stopping): the stream comes in without a turn.
      else if (!guestTurn.current) letIn()
    }, NAME_READ_MS)
    return () => clearTimeout(id)
  }, [guest, actionId, letIn])

  const act = async () => {
    // Their stream is ready: the turn itself is all there is to wait for.
    if (guest) {
      guestTurn.current = true
      return
    }
    await voice.setScreen(!sharing)
    // No ring to do it: let my stream in, should the stage be holding it.
    if (!ring) letIn()
  }

  return (
    <div className={`flex items-center ${compact ? 'gap-2' : 'gap-3'}`}>
      <GlassButtonGroup
        aria-label="Voice"
        material="clear"
        tint={0.08}
        className="!font-medium !text-(--ts-text) [--glass-tint:#ffffff]"
      >
        <GlassButtonGroupItem
          aria-label={
            held ? (held === 'muted' ? 'Muted by a manager' : 'Timed out') : micOff ? 'Unmute' : 'Mute'
          }
          aria-pressed={micOff}
          disabled={!!held}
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
        key={guestTurns}
        id={actionId}
        // A new start each time sharing starts or stops, and when someone's stream takes the
        // button or gives it back: the droplet splits off again.
        resetKey={guest ? `from ${guest}` : sharing}
        material="tinted"
        className={action}
        pendingLabel={guest ? guestLabel : sharing ? 'Stopping' : 'Starting'}
        successLabel={guest ? guestLabel : sharing ? 'Stopped' : 'Sharing'}
        icon={<NudgeArrow />}
        aria-label={guest ? `${guest} is sharing their screen` : sharing ? 'Stop sharing' : 'Share screen'}
        // Timed out: listen only, no share (someone else's stream still comes in with its turn).
        disabled={held === 'timed-out' && !guest}
        onAction={act}
        onActionError={(error) => {
          if (!cancelled(error))
            toast.error('Couldn’t share your screen', {
              description: error instanceof Error ? error.message : 'Try again.',
            })
        }}
        sweep={
          ring && {
            from: 'center',
            colors: theme.ring,
            change: letIn,
            tune: guest ? { gather: GUEST_LEAN_MS } : undefined,
          }
        }
      >
        {/* The phone's row is 358 px: one word, so the gaps beside the droplet keep their 8 px. */}
        {guest
          ? guestLabel
          : compact
            ? sharing
              ? 'Stop'
              : 'Share'
            : sharing
              ? 'Stop sharing'
              : 'Share screen'}
      </GlassActionButton>
      <GlassButton
        aria-label="Leave call"
        title="Leave call"
        tint={0.08}
        className="w-10 !px-0 [--glass-tint:#ffffff]"
        onClick={() => void voice.leave()}
      >
        <LeaveIcon />
      </GlassButton>
    </div>
  )
}
