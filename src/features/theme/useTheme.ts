import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { getSettings, updateSettings, useSettings } from '@/features/settings/settingsStore'
import { dayOf, type Occasion, occasionOn } from './calendar'
import { type Daylight, daylightAt } from './daylight'
import { THEMES, type Theme, type ThemeId, tintOf } from './themes'

/**
 * The theme in use: a special day's, taken from its suggestion, until that day is over; otherwise
 * the one picked in Settings. The day is checked again every minute, so a theme taken for the
 * day lets go at midnight even in a tab that stays open.
 */
export function useTheme(): Theme {
  const { theme, dayTheme } = useSettings()
  const today = useToday()
  if (dayTheme && today <= dayTheme.until) return THEMES[dayTheme.theme]
  return THEMES[theme]
}

/** Today's special day, while its own theme is the one in use. */
export function useDayOccasion(theme: Theme): Occasion | null {
  const today = useToday()
  const occasion = occasionOn(new Date(`${today}T12:00`))
  return occasion && occasion.theme === theme.id ? occasion : null
}

/** Picks a theme in Settings. It also ends a special day's theme taken for the day. */
export function pickTheme(theme: ThemeId) {
  updateSettings({ theme, dayTheme: null })
}

/** Puts the theme's accent on the page: on :root, so dialogs and menus in the top layer read it too. */
export function useApplyTheme(theme: Theme) {
  useEffect(() => {
    const root = document.documentElement.style
    root.setProperty('--ts-accent', theme.accent)
    root.setProperty('--ts-accent-glow', `color-mix(in srgb, ${theme.accent} 35%, transparent)`)
    root.setProperty('--ts-accent-soft', `color-mix(in srgb, ${theme.accent} 30%, transparent)`)
    // The panels take a little of the theme's deep colour, so the whole room sits in its light.
    // Plain colours, worked out here: the glass kit's page copy reads computed colours and knows
    // only the plain forms.
    const tint = tintOf(theme)
    const bg = tint([11, 11, 12], 3)
    root.setProperty('--ts-bg', bg)
    // The browser's own bar (a phone's top bar, an installed app's title bar) takes it too.
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg)
    root.setProperty('--ts-surface', tint([19, 19, 22], 5, 0.8))
    root.setProperty('--ts-surface-solid', tint([19, 19, 22], 5))
    root.setProperty('--ts-raised', tint([27, 27, 31], 6))
    document.documentElement.dataset.theme = theme.id
  }, [theme])
  // A day theme that has run out is dropped, so Settings shows the theme in use.
  const today = useToday()
  useEffect(() => {
    const { dayTheme } = getSettings()
    if (dayTheme && today > dayTheme.until) updateSettings({ dayTheme: null })
  }, [today])
}

/**
 * The demo build (`pnpm dev:demo`, the layout audit) can be set to any day, to see a special
 * day's suggestion and theme: `localStorage['teamspoken.today'] = '2027-10-29'`.
 */
const now = () => {
  const pinned = import.meta.env.MODE === 'demo' ? localStorage.getItem('teamspoken.today') : null
  return pinned && /^\d{4}-\d{2}-\d{2}$/.test(pinned) ? pinned : dayOf(new Date())
}

let today = now()
const listeners = new Set<() => void>()
let timer: ReturnType<typeof setInterval> | undefined

/** Today, as `YYYY-MM-DD` in the person's own time. */
export function useToday() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      timer ??= setInterval(() => {
        const next = now()
        if (next === today) return
        today = next
        for (const l of listeners) l()
      }, 60_000)
      return () => {
        listeners.delete(listener)
        if (listeners.size === 0) {
          clearInterval(timer)
          timer = undefined
        }
      }
    },
    () => today,
  )
}

/**
 * The demo build can also be set to any time of day, to see the light at that hour:
 * `localStorage['teamspoken.clock'] = '09:30'`.
 */
const hoursNow = () => {
  const pinned = import.meta.env.MODE === 'demo' ? localStorage.getItem('teamspoken.clock') : null
  const match = pinned?.match(/^(\d{1,2}):(\d{2})$/)
  if (match) return Number(match[1]) + Number(match[2]) / 60
  const date = new Date()
  // Ten-minute steps: the light moves too slowly for anything finer to show.
  return date.getHours() + Math.floor(date.getMinutes() / 10) / 6
}

let hours = hoursNow()
const hourListeners = new Set<() => void>()
let hourTimer: ReturnType<typeof setInterval> | undefined

/** Where the theme's light is at this time of day; checked every minute, moving every ten. */
export function useDaylight(): Daylight {
  const at = useSyncExternalStore(
    (listener) => {
      hourListeners.add(listener)
      hourTimer ??= setInterval(() => {
        const next = hoursNow()
        if (next === hours) return
        hours = next
        for (const l of hourListeners) l()
      }, 60_000)
      return () => {
        hourListeners.delete(listener)
        if (hourListeners.size === 0) {
          clearInterval(hourTimer)
          hourTimer = undefined
        }
      }
    },
    () => hours,
  )
  return useMemo(() => daylightAt(at), [at])
}
