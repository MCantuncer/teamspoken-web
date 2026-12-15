import {
  ArrowExpand01Icon,
  ArrowRight01Icon,
  ArrowTurnBackwardIcon,
  Briefcase01Icon,
  FavouriteIcon,
  Flag01Icon,
  GameController03Icon,
  HashtagIcon,
  HeadphonesIcon,
  HourglassIcon,
  Logout02Icon,
  Mic01Icon,
  PictureInPictureOnIcon,
  PlayIcon,
  PlusSignIcon,
  SentIcon,
  Shield01Icon,
  ThumbsUpIcon,
  UserGroupIcon,
  VoiceIdIcon,
  VolumeHighIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react'
import { Link } from 'react-router'
import { initialOf, portrait } from '@/lib/portrait/portrait'
import stream from './stream.webp'
import { clean, noisy } from './wave'
import './landing.css'

/**
 * speik.app for people who are not logged in: what Speik is, and the way in. Logged-in people get
 * the app at the same address (RequireAuth decides). Speik for friends only for now: the switch
 * above the headline shows For teams as coming soon, since Calendar and Tasks are not built yet.
 *
 * The call pictured is a still, drawn from the real app's parts (hallway, stage, call bar, chat)
 * with made-up people; nothing on this page talks to the server.
 */
export function LandingPage() {
  return (
    <div className="ld">
      <div className="ld-wrap">
        <nav className="ld-nav" aria-label="Speik">
          <Wordmark />
          <span className="ld-nav-r">
            <Link to="/login" className="ld-navlink">
              Log in
            </Link>
            <Link to="/sign-up" className="ld-soft">
              Create account
            </Link>
          </span>
        </nav>

        <header className="ld-hero">
          <div className="ld-glow" aria-hidden />
          <ModeSwitch />
          <h1>
            Full HD screen share.
            <br />
            <span>Voice that stays clear.</span>
          </h1>
          <p className="ld-lede">
            Rooms for your group with chat, voice and screen share at 1080p and 60 frames a second. Right in
            the browser, nothing to install.
          </p>
          <Ctas />
          <p className="ld-fine">Free to start. No download, no card.</p>
          <CallShot />
          <PhoneShot />
        </header>

        <section className="ld-edges" aria-label="Why it feels better">
          {EDGES.map(([figure, title, text]) => (
            <div key={title} className="ld-edge">
              <span className="ld-figure">{figure}</span>
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
          ))}
        </section>

        <section className="ld-sec" aria-labelledby="ld-what">
          <p className="ld-kicker">What it does well</p>
          <h2 id="ld-what">
            Three things, done properly. <span>From the first call.</span>
          </h2>
          <div className="ld-trio">
            <Feature
              title="Full HD screen share"
              text="Games and slides arrive sharp and smooth at 1080p and 60 fps, for everyone watching."
            >
              <div className="ld-vis ld-v1">
                <img src={stream} alt="" loading="lazy" decoding="async" />
                <span className="ld-chip ld-chip-tr ld-mono">1080p60</span>
                <span className="ld-chip ld-chip-bl">
                  <i className="ld-livedot" />
                  Smooth
                </span>
              </div>
            </Feature>
            <Feature
              title="Noise stays in your room"
              text="A noise filter runs on your own device and keeps fans, keyboards and knocks out of the call. Only your voice goes through."
            >
              <div className="ld-vis ld-v2">
                <Wave label="Your room" note="fan, keys, a knock" values={noisy} tone="noisy" />
                <Wave label="What friends hear" note="your voice" values={clean} tone="clean" />
              </div>
            </Feature>
            <Feature
              title="Point at what you mean"
              text="Draw on a friend's shared screen to show the way. Everyone in the room sees the mark, and it fades on its own."
            >
              <div className="ld-vis">
                <img src={stream} alt="" loading="lazy" decoding="async" />
                <Pen />
              </div>
            </Feature>
          </div>
        </section>

        <Bento />

        <section className="ld-sec" aria-labelledby="ld-how">
          <p className="ld-kicker">How it starts</p>
          <h2 id="ld-how">From link to voice in a minute.</h2>
          <ol className="ld-steps">
            {STEPS.map(([title, text], i) => (
              <li key={title} className={i === STEPS.length - 1 ? 'ld-step ld-lit' : 'ld-step'}>
                <div className="ld-step-vis">{STEP_PICTURES[i]}</div>
                <span className="ld-n ld-mono">0{i + 1}</span>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="ld-sec" aria-labelledby="ld-private">
          <p className="ld-kicker">Yours, not ours</p>
          <h2 id="ld-private">Private by default.</h2>
          <div className="ld-promise">
            {PROMISES.map(([icon, title, text]) => (
              <div key={title} className="ld-pr">
                <HugeiconsIcon icon={icon} size={20} strokeWidth={1.5} aria-hidden />
                <div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="ld-final" aria-labelledby="ld-ready">
          <div className="ld-glow" aria-hidden />
          <h2 id="ld-ready">Your room is ready.</h2>
          <p className="ld-lede">Make a channel, send one link, and the light comes on.</p>
          <div className="ld-ctas">
            <Link to="/sign-up" className="ld-drop">
              Create account
            </Link>
          </div>
          <p className="ld-fine">Free to start.</p>
        </section>
      </div>
      <footer className="ld-footer">
        <div className="ld-wrap ld-foot">
          <Wordmark />
          <Link to="/login" className="ld-navlink">
            Log in
          </Link>
          <span>© {new Date().getFullYear()} Speik</span>
        </div>
      </footer>
    </div>
  )
}

/** The three edges, each true of the app as it ships (see noiseFilter.ts, the build's size check, connectionPath.ts). */
const EDGES = [
  [
    'On-device AI',
    'Noise suppression on every call',
    'A neural noise filter cleans your mic on your own device. Fans, keys and knocks stay in your room, and your voice is never sent away to be cleaned.',
  ],
  [
    '350 KB',
    'Light enough for any laptop',
    'Speik opens from a 350 KB first download, smaller than one phone photo, so it starts fast on any connection. Click a room and you are in the call.',
  ],
  [
    'Direct or relay',
    'Calls that find a way through',
    'Speik connects you directly when it can and through its own relay when a school or office network blocks calls. A struggling computer drops to 30 fps instead of freezing.',
  ],
] as const

const STEPS = [
  ['Make a channel', 'A home for your group, with rooms for game night, study or just hanging out.'],
  ['Send the invite link', "Friends open it in their browser, make an account in seconds, and they're in."],
  ['Press Join voice', 'The room lights up when someone is in it. Share your screen with one more press.'],
] as const

/** One small picture per step: the new channel, its invite link, the lit room. */
const STEP_PICTURES = [
  <span key="channel" className="ld-s-chan">
    <span className="ld-s-mark">FC</span>
    <span>
      <b>Friday crew</b>
      <span>Game night · Lounge · clips</span>
    </span>
  </span>,
  <span key="link" className="ld-s-link">
    <span className="ld-mono">speik.app/invite/k7Q2xa</span>
    <span className="ld-s-copy">Copy</span>
  </span>,
  <span key="room" className="ld-s-room">
    <span className="ld-s-row">
      <Ico icon={VolumeHighIcon} />
      <b>Game night</b>
      <Stack names={['Maya', 'Leo', 'Sam']} />
    </span>
    <span className="ld-s-join">Join voice</span>
  </span>,
]

const PROMISES: [IconSvgElement, string, string][] = [
  [Shield01Icon, 'No one reads your chats', 'Only messages someone reports are ever reviewed.'],
  [
    UserGroupIcon,
    'No public server list',
    'Channels are joined by invite, never found by strangers browsing.',
  ],
  [
    Flag01Icon,
    'Report and block',
    'On every message and member. A report about a child holds the account at once.',
  ],
]

function Wordmark() {
  return (
    <span className="ld-word">
      Speik<i>.</i>
    </span>
  )
}

function Ctas() {
  return (
    <div className="ld-ctas">
      <Link to="/sign-up" className="ld-drop">
        Create account
      </Link>
      <Link to="/login" className="ld-ghost">
        Log in
      </Link>
    </div>
  )
}

/** For friends is the page; For teams is on its way, so it shows Soon and cannot be picked. */
function ModeSwitch() {
  return (
    <div className="ld-mode">
      <i className="ld-thumb" aria-hidden />
      <span className="ld-seg ld-on" aria-current="page">
        <HugeiconsIcon icon={GameController03Icon} size={17} strokeWidth={1.5} aria-hidden />
        For friends
      </span>
      <span className="ld-seg ld-soon" title="Speik for teams is on its way">
        <HugeiconsIcon icon={Briefcase01Icon} size={17} strokeWidth={1.5} aria-hidden />
        For teams
        <b className="ld-badge">Soon</b>
      </span>
    </div>
  )
}

function Feature({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="ld-feat">
      {children}
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  )
}

function Wave({
  label,
  note,
  values,
  tone,
}: {
  label: string
  note: string
  values: number[]
  tone: string
}) {
  return (
    <div>
      <div className="ld-wl">
        <span>{label}</span>
        <span className={`ld-wn-${tone}`}>{note}</span>
      </div>
      <div className={`ld-wave ld-wave-${tone}`} aria-hidden>
        {values.map((v, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed picture; the bars never move.
          <i key={i} style={{ height: `${Math.round(v * 100)}%` }} />
        ))}
      </div>
    </div>
  )
}

/** A ring drawn around the lighthouse, as a friend's pen would leave it. */
function Pen() {
  return (
    <svg className="ld-pen" viewBox="0 0 400 225" preserveAspectRatio="none" aria-hidden>
      <path
        d="M352 47 C 392 52, 396 112, 372 126 C 350 140, 322 128, 318 100 C 313 70, 330 50, 356 49 C 366 48, 372 52, 376 57"
        fill="none"
        stroke="var(--ld-acc)"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

/** A made-up person's tile: their own light (the same Aurora as the app) and initial. */
function Tile({ name, size, speaking = false }: { name: string; size: number; speaking?: boolean }) {
  return (
    <span
      className={speaking ? 'ld-tile ld-speaking' : 'ld-tile'}
      style={
        {
          '--s': `${size}px`,
          backgroundImage: `url("${portrait(`landing-${name}`).src}")`,
        } as React.CSSProperties
      }
    >
      <b>{initialOf(name)}</b>
    </span>
  )
}

function Stack({ names }: { names: string[] }) {
  return (
    <span className="ld-stack">
      {names.map((name) => (
        <Tile key={name} name={name} size={20} />
      ))}
    </span>
  )
}

function Ico({ icon, size = 16 }: { icon: IconSvgElement; size?: number }) {
  return <HugeiconsIcon icon={icon} size={size} strokeWidth={1.5} aria-hidden />
}

/** The call bar as the app draws it: glass controls, the Share screen capsule, its arrow, Leave. */
function CallBar({ noise = true }: { noise?: boolean }) {
  return (
    <div className="ld-bar" aria-hidden>
      <div className="ld-glass">
        <span className="ld-cb">
          <Ico icon={Mic01Icon} size={17} />
        </span>
        <span className="ld-cb">
          <Ico icon={HeadphonesIcon} size={17} />
        </span>
        {noise && (
          <>
            <i className="ld-sep" />
            <span className="ld-ns">
              <Ico icon={VoiceIdIcon} size={17} />
              <span>Noise suppression</span>
              <em>On</em>
            </span>
          </>
        )}
      </div>
      <span className="ld-share">Share screen</span>
      <span className="ld-rb ld-rb-acc">
        <Ico icon={ArrowRight01Icon} size={17} />
      </span>
      <span className="ld-rb ld-rb-leave">
        <Ico icon={Logout02Icon} size={17} />
      </span>
    </div>
  )
}

const CHAT = [
  ['Sam', '21:02', 'one more round?'],
  ['Leo', '21:14', 'sharing now, tell me if it lags'],
  ['Priya', '21:15', 'so crisp, 60 fps here'],
  ['Maya', '21:15', 'lighthouse, on your right'],
] as const

/** The desktop picture: a game night with Leo sharing and Maya pointing at the lighthouse. */
function CallShot() {
  return (
    <figure
      className="ld-shot"
      aria-label="A call in Speik: Leo shares a game in 1080p60 while friends talk and chat"
    >
      <div className="ld-win">
        <aside className="ld-hall">
          <div className="ld-marks">
            <span className="ld-mark ld-mark-on">FC</span>
            <span className="ld-mark">
              SQ
              <i className="ld-dot" />
            </span>
            <span className="ld-mark ld-mark-add">
              <Ico icon={PlusSignIcon} />
            </span>
            <span className="ld-me">
              <Tile name="Alex" size={30} />
            </span>
          </div>
          <div className="ld-rooms">
            <div className="ld-chan">Friday crew</div>
            <div className="ld-chan-sub">12 members, 6 here now</div>
            <div className="ld-room ld-here">
              <div className="ld-r1">
                <Ico icon={VolumeHighIcon} />
                <span className="ld-rn">Game night</span>
                <Stack names={['Maya', 'Leo', 'Sam', 'Alex']} />
              </div>
              <div className="ld-r2">
                <i className="ld-livedot" />
                Leo is live
              </div>
            </div>
            <div className="ld-room">
              <div className="ld-r1">
                <Ico icon={VolumeHighIcon} />
                <span className="ld-rn">Lounge</span>
                <Stack names={['Priya', 'Jon']} />
              </div>
              <div className="ld-r2">Priya is speaking</div>
            </div>
            <div className="ld-room">
              <div className="ld-r1">
                <Ico icon={VolumeHighIcon} />
                <span className="ld-rn">Study</span>
                <Stack names={['Noor']} />
              </div>
              <div className="ld-r2">Noor, quiet</div>
            </div>
            <div className="ld-room ld-unread">
              <div className="ld-r1">
                <Ico icon={HashtagIcon} />
                <span className="ld-rn">clips</span>
                <i className="ld-udot" />
              </div>
            </div>
          </div>
        </aside>
        <div className="ld-stage">
          <StreamHead />
          <div className="ld-screen">
            <img src={stream} alt="" decoding="async" />
            <Pen />
            <span className="ld-who">
              <Tile name="Maya" size={16} />
              Maya
            </span>
          </div>
          <div className="ld-faces">
            <span className="ld-f">
              <Tile name="Maya" size={26} speaking />
              Maya
            </span>
            <span className="ld-f">
              <Tile name="Leo" size={26} />
              Leo <i className="ld-livedot" />
            </span>
            <span className="ld-f">
              <Tile name="Sam" size={26} />
              Sam
            </span>
            <span className="ld-f">
              <Tile name="Alex" size={26} />
              You
            </span>
          </div>
          <CallBar />
        </div>
        <aside className="ld-chat">
          <div className="ld-ch">Chat</div>
          <div className="ld-msgs">
            {CHAT.map(([who, at, text]) => (
              <div key={text} className="ld-m">
                <Tile name={who} size={26} />
                <div>
                  <b>{who}</b>
                  <span className="ld-mono ld-t">{at}</span>
                  <p>{text}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="ld-composer">
            Message Game night <Ico icon={SentIcon} />
          </div>
        </aside>
      </div>
    </figure>
  )
}

function StreamHead() {
  return (
    <div className="ld-sh">
      <span className="ld-sh-l">
        <Tile name="Leo" size={22} />
        <b>Leo's screen</b>
        <span className="ld-livetag">
          <i className="ld-livedot" />
          Live
        </span>
      </span>
      <span className="ld-mono ld-q">1080p60</span>
    </div>
  )
}

/** The phone picture: the same call, as a phone shows it. */
function PhoneShot() {
  return (
    <figure className="ld-pshot" aria-label="A call in Speik on a phone">
      <StreamHead />
      <div className="ld-screen">
        <img src={stream} alt="" decoding="async" />
      </div>
      <div className="ld-faces">
        {['Maya', 'Leo', 'Sam', 'Alex'].map((name, i) => (
          <span key={name} className="ld-f">
            <Tile name={name} size={34} speaking={i === 0} />
            {name === 'Alex' ? 'You' : name}
          </span>
        ))}
      </div>
      <CallBar noise={false} />
    </figure>
  )
}

/** Everything else a group gets today, each with a small picture of it as the app draws it. */
function Bento() {
  return (
    <section className="ld-sec" aria-labelledby="ld-more">
      <p className="ld-kicker">Already in Speik</p>
      <h2 id="ld-more">
        The details that make a night. <span>All of them free to start.</span>
      </h2>
      <div className="ld-bento">
        <Tilecard
          title="Two screens at once"
          text="Two friends can share together. Switch between them from the stream's title."
        >
          <div className="ld-b-two">
            <span className="ld-b-thumb">
              <img src={stream} alt="" loading="lazy" decoding="async" />
              <span className="ld-b-tag">
                <Tile name="Leo" size={14} />
                Leo
              </span>
            </span>
            <span className="ld-b-thumb ld-b-dim">
              <span className="ld-b-code" />
              <span className="ld-b-tag">
                <Tile name="Sam" size={14} />
                Sam
              </span>
            </span>
          </div>
        </Tilecard>
        <Tilecard
          title="Smooth or Crisp"
          text="Smooth for games at 1080p60. Crisp for code and slides at 1440p, where every letter counts."
        >
          <div className="ld-b-modes">
            <span className="ld-b-mode ld-b-mode-on">
              <b>Smooth</b>
              <span className="ld-mono">1080p60</span>
            </span>
            <span className="ld-b-mode">
              <b>Crisp</b>
              <span className="ld-mono">1440p</span>
            </span>
          </div>
        </Tilecard>
        <Tilecard
          title="Everyone at your volume"
          text="Turn one friend or one stream down for you alone. The rest of the room is unchanged."
        >
          <div className="ld-b-vol">
            {[
              ['Maya', 100],
              ['Leo', 55],
              ['Sam', 80],
            ].map(([name, level]) => (
              <span key={name} className="ld-b-slider">
                <span className="ld-b-track">
                  <i style={{ height: `${level}%` }} />
                  <b style={{ bottom: `calc(${level}% - 6px)` }} />
                </span>
                <Tile name={String(name)} size={24} />
                <span className="ld-mono">{level}%</span>
              </span>
            ))}
          </div>
        </Tilecard>
        <Tilecard
          title="Full screen, still in control"
          text="The stream fills the screen with its own slim bar: sound, quality and the pen stay one tap away."
        >
          <div className="ld-b-full">
            <img src={stream} alt="" loading="lazy" decoding="async" />
            <span className="ld-b-fbar">
              <Tile name="Leo" size={14} />
              Leo's screen
              <i className="ld-livedot" />
              <span className="ld-b-fsp" />
              <Ico icon={VolumeHighIcon} size={14} />
              <Ico icon={ArrowExpand01Icon} size={14} />
            </span>
          </div>
        </Tilecard>
        <Tilecard
          title="Replies, reactions, mentions"
          text="Answer one message, react without a word, and an @ makes sure the right friend sees it."
        >
          <div className="ld-b-msg">
            <span className="ld-b-quote">
              <Ico icon={ArrowTurnBackwardIcon} size={12} />
              Leo: sharing now, tell me if it lags
            </span>
            <span className="ld-b-line">
              <Tile name="Priya" size={22} />
              <span>
                <b className="ld-b-at">@Leo</b> so crisp, 60 fps here
              </span>
            </span>
            <span className="ld-b-reacts">
              <span className="ld-b-react ld-b-react-on">
                <Ico icon={FavouriteIcon} size={13} />3
              </span>
              <span className="ld-b-react">
                <Ico icon={ThumbsUpIcon} size={13} />2
              </span>
            </span>
          </div>
        </Tilecard>
        <Tilecard
          title="Pictures and voice messages"
          text="Drop a screenshot into the chat, or send a voice message when typing takes too long."
        >
          <div className="ld-b-voice">
            <span className="ld-b-play">
              <Ico icon={PlayIcon} size={14} />
            </span>
            <span className="ld-b-vwave" aria-hidden>
              {VOICE.map(([key, v], i) => (
                <i
                  key={key}
                  className={i < 12 ? 'ld-b-played' : ''}
                  style={{ height: `${Math.max(14, v * 100)}%` }}
                />
              ))}
            </span>
            <span className="ld-mono">0:12</span>
          </div>
        </Tilecard>
        <Tilecard
          title="Chat in its own window"
          text="Sharing a game in full screen? Pop the chat out and keep it beside the game."
        >
          <div className="ld-b-pop">
            <span className="ld-b-popmain" />
            <span className="ld-b-popwin">
              <span className="ld-b-popbar">
                <Ico icon={PictureInPictureOnIcon} size={12} />
                Game night
              </span>
              <i />
              <i />
              <i className="ld-b-short" />
            </span>
          </div>
        </Tilecard>
        <Tilecard
          title="Made for the keyboard"
          text="Mute, full screen, the pen and a jump to any room, each one key away. Change any of them."
        >
          <div className="ld-b-keys">
            {KEYS.map(([keys, label]) => (
              <span key={label} className="ld-b-key">
                <span className="ld-b-caps">
                  {keys.map((key) => (
                    <kbd key={key}>{key}</kbd>
                  ))}
                </span>
                {label}
              </span>
            ))}
          </div>
        </Tilecard>
        <Tilecard
          title="Your channel, your rules"
          text="Owners, admins and members. Slow mode, removed messages and bans when a room needs calm."
        >
          <div className="ld-b-roles">
            <span className="ld-b-role">
              <Tile name="Maya" size={22} />
              Maya<em className="ld-b-badge">Owner</em>
            </span>
            <span className="ld-b-role">
              <Tile name="Leo" size={22} />
              Leo<em className="ld-b-badge ld-b-badge-q">Admin</em>
            </span>
            <span className="ld-b-slow">
              <Ico icon={HourglassIcon} size={13} />
              Slow mode · 10 s
            </span>
          </div>
        </Tilecard>
      </div>
    </section>
  )
}

/** The voice message's bars: a slice of the clean waveform, keyed by place. */
const VOICE = clean.slice(6, 40).map((v, i) => [`v${i}`, v] as const)

const KEYS: [string[], string][] = [
  [['Ctrl', 'D'], 'Mute'],
  [['F'], 'Full screen'],
  [['P'], 'Pen'],
  [['Ctrl', 'K'], 'Go to a room'],
]

function Tilecard({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="ld-card">
      <div className="ld-card-vis">{children}</div>
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  )
}
