import { VolumeHighIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useEffect, useState } from 'react'
import { Face } from '@/components/Face'
import type { Wash } from '@/lib/wash'
import stream from '../landing/stream.webp'
import './login-scene.css'

/**
 * Beside the login form: a glimpse of what waits inside. One room, Game night, plays a quiet
 * evening on a loop: friends talk (the ring follows whoever speaks), someone joins, a message
 * arrives, Leo shares a game at 1080p60 and the canvas takes its light, Maya circles the
 * lighthouse with her pen, the stream ends and the room settles where it began.
 *
 * Made-up people, drawn with the app's own parts (portraits, ring, live dot, wash); nothing here
 * talks to the server. Under reduced motion it holds one still frame: the stream live.
 */

type Name = 'Maya' | 'Sam' | 'Leo' | 'Priya'

const PEOPLE: Name[] = ['Sam', 'Maya', 'Leo', 'Priya']

/** The room's chat, in the order it is posted; it wraps around, so the loop never jumps. */
const CHAT: [Name, string][] = [
  ['Sam', 'one more round?'],
  ['Maya', 'in, give me a sec'],
  ['Leo', 'sharing now, tell me if it lags'],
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
  live?: boolean
  pen?: boolean
  ms: number
}

const BEATS: Beat[] = [
  { in: ['Sam', 'Maya'], speaking: 'Sam', post: true, ms: 2600 },
  { in: ['Sam', 'Maya'], speaking: 'Maya', typing: 'Maya', ms: 1700 },
  { in: ['Sam', 'Maya'], speaking: null, post: true, ms: 2000 },
  { in: ['Sam', 'Maya', 'Leo'], speaking: null, ms: 2000 },
  { in: ['Sam', 'Maya', 'Leo'], speaking: 'Leo', typing: 'Leo', ms: 1500 },
  { in: ['Sam', 'Maya', 'Leo'], speaking: 'Leo', post: true, live: true, ms: 2800 },
  { in: ['Sam', 'Maya', 'Leo', 'Priya'], speaking: null, typing: 'Priya', live: true, ms: 1700 },
  { in: ['Sam', 'Maya', 'Leo', 'Priya'], speaking: 'Leo', post: true, live: true, ms: 2300 },
  { in: ['Sam', 'Maya', 'Leo', 'Priya'], speaking: 'Maya', typing: 'Maya', live: true, ms: 1500 },
  { in: ['Sam', 'Maya', 'Leo', 'Priya'], speaking: 'Maya', post: true, live: true, pen: true, ms: 3400 },
  { in: ['Sam', 'Maya', 'Leo', 'Priya'], speaking: 'Priya', live: true, ms: 2200 },
  { in: ['Sam', 'Maya', 'Leo', 'Priya'], speaking: 'Leo', typing: 'Leo', ms: 1700 },
  { in: ['Sam', 'Maya', 'Leo', 'Priya'], speaking: null, post: true, ms: 2400 },
  { in: ['Sam', 'Maya'], speaking: null, ms: 2400 },
]

/** Under reduced motion: the stream live, Maya's pen on it. */
const STILL = 9

/** How many lines BEATS has posted by the end of beat `index` (the loop starts from 0). */
const postedBy = (index: number) => BEATS.slice(0, index + 1).filter((beat) => beat.post).length

/** The canvas's light: the people's own, then the game's (sea blue left, sunset right). */
const LIT_PEOPLE: Wash = { left: 'rgb(79 227 193 / 0.05)', right: 'rgb(150 120 255 / 0.05)' }
const LIT_STREAM: Wash = { left: 'rgb(56 132 255 / 0.13)', right: 'rgb(255 150 90 / 0.1)' }

/** Who typed last by beat `index`: the line keeps their name while it fades out. */
const lastTyper = (index: number): Name => {
  for (let i = index; i >= 0; i--) {
    const typing = BEATS[i]?.typing
    if (typing) return typing
  }
  return 'Leo'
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
  return state
}

export function LoginScene({ onLight }: { onLight: (wash: Wash) => void }) {
  const { beat: index, posted } = usePlayback()
  const beat = BEATS[index] ?? (BEATS[0] as Beat)
  const live = Boolean(beat.live)

  useEffect(() => {
    onLight(live ? LIT_STREAM : LIT_PEOPLE)
  }, [live, onLight])

  // The last three lines posted, oldest first; each keeps its number as its key, so only a new
  // line arrives and the others move up.
  const lines = [3, 2, 1, 0]
    .map((back) => posted - 1 - back)
    .filter((n) => n >= 0)
    .map((n) => ({ n, line: CHAT[n % CHAT.length] as [Name, string] }))
  const count = beat.in.length

  return (
    <figure className="ls" aria-label="A room in Speik: friends talk, chat and share a game in Full HD">
      <div className="ls-win" aria-hidden>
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

        <div className={live ? 'ls-stage ls-streaming' : 'ls-stage'}>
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
            <img src={stream} alt="" decoding="async" />
            <svg
              aria-hidden
              className={beat.pen ? 'ls-pen ls-on' : 'ls-pen'}
              viewBox="0 0 400 225"
              preserveAspectRatio="none"
            >
              <path
                d="M352 47 C 392 52, 396 112, 372 126 C 350 140, 322 128, 318 100 C 313 70, 330 50, 356 49 C 366 48, 372 52, 376 57"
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
