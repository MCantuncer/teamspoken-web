import { HeadphonesIcon, Mic01Icon, VolumeHighIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { type CSSProperties, useEffect, useId, useRef, useState } from 'react'
import { Face } from '@/components/Face'
import { Icon, LeaveIcon, NudgeArrow } from '@/components/Icon'
import { GlassActionButton } from '@/components/liquid-glass'
import { useTheme } from '@/features/theme/useTheme'
import type { Wash } from '@/lib/wash'
import game from './game.mp4'
import poster from './game.webp'
import './login-scene.css'

/**
 * Beside the login form: a glimpse of what waits inside. One room, Game night, plays a quiet
 * evening on a loop: friends talk (the ring follows whoever speaks), someone joins, messages
 * arrive, then a cursor goes to the call's Share screen and presses it. The button is the app's
 * own glass action button: while it starts, the stage leans in towards it, and a ring in the
 * theme's colours opens out of it onto the shared game, inside the room's frame only (the page
 * around it, the form included, never moves). Friends chat over the game at 1080p60, Maya circles
 * the lighthouse with her pen, the stream ends and the room settles where it began.
 *
 * Made-up people, drawn with the app's own parts (portraits, ring, live dot, wash, call bar);
 * nothing here talks to the server. Under reduced motion it holds one still frame: the stream live.
 */

type Name = 'Maya' | 'Sam' | 'Leo' | 'Priya'

const PEOPLE: Name[] = ['Sam', 'Maya', 'Leo', 'Priya']

/** The room's chat, in the order it is posted; it wraps around, so the loop never jumps. */
const CHAT: [Name, string][] = [
  ['Sam', 'one more round?'],
  ['Maya', 'in, give me a sec'],
  ['Leo', 'watch this, new map'],
  ['Priya', 'so crisp, 60 fps here'],
  ['Maya', 'lighthouse, on your right'],
  ['Leo', 'good game, all'],
]

type Beat = {
  /** Who is in the call. */
  in: Name[]
  speaking: Name | null
  typing?: Name
  /** This beat posts the next chat line. */
  post?: boolean
  pen?: boolean
  /**
   * The cursor's part: `aim` comes in and goes to Share screen, `press` presses it (the stream
   * starts when the button lands), `stop` ends the stream.
   */
  act?: 'aim' | 'press' | 'stop'
  ms: number
}

const ALL: Name[] = ['Sam', 'Maya', 'Leo', 'Priya']
const THREE: Name[] = ['Sam', 'Maya', 'Leo']

const BEATS: Beat[] = [
  { in: ['Sam', 'Maya'], speaking: 'Sam', post: true, ms: 2600 },
  { in: ['Sam', 'Maya'], speaking: 'Maya', typing: 'Maya', ms: 1700 },
  { in: ['Sam', 'Maya'], speaking: null, post: true, ms: 2000 },
  { in: THREE, speaking: null, ms: 1800 },
  { in: THREE, speaking: 'Leo', typing: 'Leo', ms: 1500 },
  { in: THREE, speaking: 'Leo', post: true, ms: 1500 },
  { in: THREE, speaking: null, act: 'aim', ms: 1300 },
  { in: THREE, speaking: null, act: 'press', ms: 4200 },
  { in: ALL, speaking: null, typing: 'Priya', ms: 1700 },
  { in: ALL, speaking: 'Leo', post: true, ms: 2300 },
  { in: ALL, speaking: 'Maya', typing: 'Maya', ms: 1500 },
  { in: ALL, speaking: 'Maya', post: true, pen: true, ms: 3400 },
  { in: ALL, speaking: 'Priya', ms: 2200 },
  { in: ALL, speaking: 'Leo', typing: 'Leo', act: 'stop', ms: 1700 },
  { in: ALL, speaking: null, post: true, ms: 2400 },
  { in: ['Sam', 'Maya'], speaking: null, ms: 2400 },
]

/** Under reduced motion: the stream live, Maya's pen on it. */
const STILL = 11

/** How many lines BEATS has posted by the end of beat `index` (the loop starts from 0). */
const postedBy = (index: number) => BEATS.slice(0, index + 1).filter((beat) => beat.post).length

/** The canvas's light: the people's own, then the game's (the sunset left, the evening sky right). */
const LIT_PEOPLE: Wash = { left: 'rgb(79 227 193 / 0.05)', right: 'rgb(150 120 255 / 0.05)' }
const LIT_STREAM: Wash = { left: 'rgb(255 168 100 / 0.11)', right: 'rgb(56 140 170 / 0.12)' }

/** Who typed last by beat `index`: the line keeps their name while it fades out. */
const lastTyper = (index: number): Name => {
  for (let i = index; i >= 0; i--) {
    const typing = BEATS[i]?.typing
    if (typing) return typing
  }
  return 'Leo'
}

/** How long the browser's screen picker would take: the button's work, which the page leans in for. */
const PICK_MS = 900

/**
 * Leo's game: a looping clip of a dusk sea (our own 3D render; its source is with the design
 * files). It is fetched only once the cursor goes for Share screen, plays while the stream is
 * live and rests otherwise. Under reduced motion it is the clip's first frame.
 */
function GameVideo({ live, warm, still }: { live: boolean; warm: boolean; still: boolean }) {
  const video = useRef<HTMLVideoElement>(null)
  const [wanted, setWanted] = useState(false)
  if ((warm || live) && !wanted && !still) setWanted(true)
  useEffect(() => {
    const el = video.current
    if (!el) return
    if (live) void el.play().catch(() => {})
    else el.pause()
  }, [live])
  if (still || !wanted) return <img src={poster} alt="" decoding="async" />
  return <video ref={video} src={game} poster={poster} muted loop playsInline preload="auto" />
}

const reduced = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** The beat on screen and how many lines have been posted, which only grows. */
function usePlayback() {
  const [still] = useState(reduced)
  const [state, setState] = useState(() =>
    still ? { beat: STILL, posted: postedBy(STILL) } : { beat: 0, posted: 1 },
  )
  useEffect(() => {
    if (still) return
    let timer = 0
    const next = () => {
      // A hidden tab does not play to nobody; it picks up where it stopped.
      if (document.hidden) {
        timer = window.setTimeout(next, 1000)
        return
      }
      setState(({ beat, posted }) => {
        const following = (beat + 1) % BEATS.length
        return { beat: following, posted: posted + (BEATS[following]?.post ? 1 : 0) }
      })
    }
    const beat = BEATS[state.beat]
    timer = window.setTimeout(next, beat?.ms ?? 2000)
    return () => window.clearTimeout(timer)
  }, [state.beat, still])
  return { ...state, still }
}

export function LoginScene({ onLight }: { onLight: (wash: Wash) => void }) {
  const { beat: index, posted, still } = usePlayback()
  const beat = BEATS[index] ?? (BEATS[0] as Beat)
  const theme = useTheme()
  const [live, setLive] = useState(still)
  // Each stream that ends gives the button back as Share screen, at its own size.
  const [round, setRound] = useState(0)
  const win = useRef<HTMLDivElement>(null)
  const buttonId = useId()
  const [cursor, setCursor] = useState({ x: 0, y: 0, shown: false, glide: false, clicked: false })
  const [pressing, setPressing] = useState(false)
  /** The stage leans in towards the button while the stream starts. */
  const [leaning, setLeaning] = useState(false)

  useEffect(() => {
    onLight(live ? LIT_STREAM : LIT_PEOPLE)
  }, [live, onLight])

  // The cursor's part, beat by beat.
  useEffect(() => {
    if (still) return
    const box = win.current
    const button = document.getElementById(buttonId)
    if (!box || !button) return
    if (beat.act === 'aim') {
      const outer = box.getBoundingClientRect()
      const target = button.getBoundingClientRect()
      // It comes in from the stage's right, then glides to the button's middle.
      setCursor({ x: outer.width * 0.82, y: outer.height * 0.3, shown: true, glide: false, clicked: false })
      const timer = window.setTimeout(
        () =>
          setCursor({
            x: target.left - outer.left + target.width * 0.42,
            y: target.top - outer.top + target.height * 0.55,
            shown: true,
            glide: true,
            clicked: false,
          }),
        80,
      )
      return () => window.clearTimeout(timer)
    }
    if (beat.act === 'press') {
      setPressing(true)
      setCursor((at) => ({ ...at, clicked: true }))
      const click = window.setTimeout(() => button.click(), 140)
      const up = window.setTimeout(() => setPressing(false), 260)
      const away = window.setTimeout(() => setCursor((at) => ({ ...at, shown: false })), 900)
      return () => {
        window.clearTimeout(click)
        window.clearTimeout(up)
        window.clearTimeout(away)
      }
    }
    if (beat.act === 'stop') {
      setLive(false)
      setRound((n) => n + 1)
    }
  }, [beat.act, buttonId, still])

  const share = () => {
    setLeaning(true)
    return new Promise<void>((done) => window.setTimeout(done, PICK_MS)).then(() => {
      setLeaning(false)
      setLive(true)
    })
  }
  const [deep, vivid, light, pale] = theme.ring

  // The last lines posted, oldest first; each keeps its number as its key, so only a new line
  // arrives and the others move up.
  const lines = [3, 2, 1, 0]
    .map((back) => posted - 1 - back)
    .filter((n) => n >= 0)
    .map((n) => ({ n, line: CHAT[n % CHAT.length] as [Name, string] }))
  const count = beat.in.length
  // The phone's call row is narrow: one word on the button, as in the app.
  const compact = typeof matchMedia === 'function' && matchMedia('(max-width: 959px)').matches

  return (
    <figure className="ls" aria-label="A room in Speik: friends talk, chat and share a game in Full HD">
      {/* Inert: it plays by itself, and nothing in it can be pressed or reached by Tab. */}
      <div ref={win} className="ls-win" aria-hidden inert>
        <div className="ls-head">
          <HugeiconsIcon icon={VolumeHighIcon} size={16} strokeWidth={1.5} />
          <b>Game night</b>
          <span className="ls-state">
            <span className={live ? 'ls-live ls-on' : 'ls-live'}>
              <i className="ts-live" />
              Live
            </span>
            <span className={live ? 'ls-count' : 'ls-count ls-on'}>{count} in voice</span>
          </span>
        </div>

        <div
          className={`ls-stage${live ? ' ls-streaming' : ''}${leaning ? ' ls-lean' : ''}`}
          style={
            {
              '--ls-deep': deep,
              '--ls-vivid': vivid,
              '--ls-light': light,
              '--ls-pale': pale,
            } as CSSProperties
          }
        >
          <div className="ls-people">
            {PEOPLE.map((name) => (
              <span key={name} className={beat.in.includes(name) ? 'ls-person ls-in' : 'ls-person'}>
                <span className="ls-person-in">
                  <Face
                    userId={`login-scene-${name}`}
                    name={name}
                    size={56}
                    speaking={beat.speaking === name}
                  />
                  <span className="ls-name">{name}</span>
                </span>
              </span>
            ))}
          </div>
          <div className="ls-screen">
            <GameVideo live={live} warm={beat.act === 'aim' || beat.act === 'press'} still={still} />
            <svg
              aria-hidden
              className={beat.pen ? 'ls-pen ls-on' : 'ls-pen'}
              viewBox="0 0 400 225"
              preserveAspectRatio="none"
            >
              <path
                d="M301 73 C 313 79, 313 97, 298 101 C 284 105, 273 96, 275 85 C 277 74, 289 69, 301 72 C 306 73, 309 76, 311 80"
                pathLength={1}
              />
            </svg>
            <span className="ls-chip ls-chip-who">
              <i className="ts-live" />
              Leo
            </span>
            <span className="ls-chip ls-chip-q">1080p60</span>
            <span className="ls-faces">
              {beat.in.map((name) => (
                <Face
                  key={name}
                  userId={`login-scene-${name}`}
                  name={name}
                  size={22}
                  speaking={beat.speaking === name}
                />
              ))}
            </span>
          </div>
          <span className="ls-wave" />
        </div>

        <div className="ls-bar">
          <span className="ls-ctl">
            <Icon icon={Mic01Icon} size={16} />
            <Icon icon={HeadphonesIcon} size={16} />
          </span>
          <GlassActionButton
            key={round}
            id={buttonId}
            size="sm"
            material="tinted"
            className="bg-(--ts-accent) !text-[12px] !font-medium text-[#0B0B0C]"
            tabIndex={-1}
            pendingLabel="Starting"
            successLabel="Sharing"
            icon={<NudgeArrow />}
            onAction={share}
          >
            {compact ? 'Share' : 'Share screen'}
          </GlassActionButton>
          <span className="ls-ctl ls-leave">
            <LeaveIcon />
          </span>
        </div>

        <ol className="ls-chat">
          {lines.map(({ n, line: [name, text] }) => (
            <li key={n} className="ls-line">
              <span className="ls-line-in">
                <Face userId={`login-scene-${name}`} name={name} size={20} />
                <b>{name}</b>
                <span>{text}</span>
              </span>
            </li>
          ))}
        </ol>
        {/* Leo's pointer, as a shared cursor is drawn: the arrow, his name beside it, a ripple on
            the click. X and Y glide on different curves, so it travels in an arc as a hand does. */}
        <span
          className={`ls-cursor${cursor.shown ? ' ls-on' : ''}${cursor.glide ? ' ls-glide' : ''}${pressing ? ' ls-press' : ''}${cursor.clicked ? ' ls-clicked' : ''}`}
          style={{ transform: `translateX(${cursor.x}px)` }}
        >
          <span className="ls-cursor-y" style={{ transform: `translateY(${cursor.y}px)` }}>
            <span className="ls-click" />
            <svg aria-hidden className="ls-arrow" viewBox="0 0 18 22">
              <path className="ls-arrow-shape" d="M1 1v16.5l4.2-3.8 2.7 6.1 2.6-1.1-2.6-6h5.8z" />
            </svg>
            <span className="ls-tag">Leo</span>
          </span>
        </span>
        <p className={beat.typing ? 'ls-typing ls-on' : 'ls-typing'}>
          {lastTyper(index)} is typing
          <span className="ts-typing-dots">
            <span>.</span>
            <span>.</span>
            <span>.</span>
          </span>
        </p>
      </div>
      <figcaption className="ls-caption">Voice, chat and Full HD screen share, in one room.</figcaption>
    </figure>
  )
}
