import { type RefObject, useEffect, useState, useSyncExternalStore } from 'react'

/**
 * The mock's sense of time. Nothing here talks to a server: a short script plays the moments
 * that make a call feel occupied, once, after the page opens and settles.
 *
 *   2.0 s  Priya leaves Lounge and joins Game night
 *   3.2 s  "Leo is typing…"
 *   5.6 s  Leo's screenshot arrives
 *   6.8 s  two people react to it
 */
export const SCRIPT = { join: 2000, typing: 3200, message: 5600, reaction: 6800 } as const

export type Moment = { joined: boolean; typing: boolean; arrived: boolean; reacted: boolean }

export function useScript(): Moment {
  const [t, setT] = useState(0)
  useEffect(() => {
    // The clock starts once the page has settled (the glass compiles its shaders on the first
    // frames), so the moments land at their times instead of in one late burst.
    let timers: ReturnType<typeof setTimeout>[] = []
    const start = () => {
      timers = Object.values(SCRIPT).map((at) => setTimeout(() => setT(at), at))
    }
    const idle = window.requestIdleCallback?.(start, { timeout: 1500 })
    const fallback = idle === undefined ? setTimeout(start, 300) : undefined
    return () => {
      if (idle !== undefined) window.cancelIdleCallback(idle)
      clearTimeout(fallback)
      for (const timer of timers) clearTimeout(timer)
    }
  }, [])
  return {
    joined: t >= SCRIPT.join,
    typing: t >= SCRIPT.typing && t < SCRIPT.message,
    arrived: t >= SCRIPT.message,
    reacted: t >= SCRIPT.reaction,
  }
}

const reduceQuery = '(prefers-reduced-motion: reduce)'
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(reduceQuery)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    () => window.matchMedia(reduceQuery).matches,
  )
}

/**
 * A simulated voice level (0–1) written to `--r3a-level` on `root` every frame, so every
 * speaking ring under it breathes together without a React render. Speech comes in phrases of
 * 1.2–3 s with syllables every 90–170 ms, then a pause; the ring follows with ~80 ms of
 * smoothing, as it would a real meter. Off under reduced motion: the ring is then a static on.
 */
export function useVoiceLevel(root: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    const element = root.current
    if (!element || !on) {
      element?.style.setProperty('--r3a-level', '1')
      return
    }
    let frame = 0
    let last = performance.now()
    let level = 0
    let target = 0
    let phraseEnds = last + 1400
    let talking = true
    let nextSyllable = last
    const tick = (now: number) => {
      const dt = now - last
      last = now
      if (now > phraseEnds) {
        talking = !talking
        phraseEnds = now + (talking ? 1200 + Math.random() * 1800 : 380 + Math.random() * 520)
      }
      if (now > nextSyllable) {
        target = talking ? 0.45 + Math.random() * 0.55 : Math.random() * 0.06
        nextSyllable = now + 90 + Math.random() * 80
      }
      level += (target - level) * (1 - Math.exp(-dt / 80))
      element.style.setProperty('--r3a-level', level.toFixed(3))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [root, on])
}
