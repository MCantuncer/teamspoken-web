import { useEffect, useSyncExternalStore } from 'react'
import { getSettings, updateSettings, useSettings } from '@/features/settings/settingsStore'
import { dayOf, type Occasion, occasionOn } from './calendar'
import { isThemeId, THEMES, type Theme, type ThemeId, tintOf } from './themes'

/**
 * The theme in use: a special day's, taken from its suggestion, until that day is over; otherwise
 * the channel's own, if it has one; otherwise the one picked in Settings. The day is checked again every minute, so a theme taken for the
 * day lets go at midnight even in a tab that stays open.
 */
export function useTheme(): Theme {
  const { theme, dayTheme } = useSettings()
  const today = useToday()
  const channel = useChannelTheme()
  if (dayTheme && today <= dayTheme.until) return THEMES[dayTheme.theme]
  if (channel) return THEMES[channel.theme]
  return THEMES[theme]
}

/**
 * The theme of the channel on screen, set by its admins for everyone in it. It rules over the
 * person's own pick while they are in the channel; a special day's theme they took rules over it.
 * The shell reports the channel (the theme is read above the router, where no route is known).
 */
type ChannelTheme = { theme: ThemeId; channel: string }
let channelTheme: ChannelTheme | null = null
const channelListeners = new Set<() => void>()

export function setChannelTheme(next: { theme: string | null; name: string } | null | undefined) {
  const value = next && isThemeId(next.theme) ? { theme: next.theme, channel: next.name } : null
  if (value?.theme === channelTheme?.theme && value?.channel === channelTheme?.channel) return
  channelTheme = value
  for (const l of channelListeners) l()
}

export function useChannelTheme(): ChannelTheme | null {
  return useSyncExternalStore(
    (listener) => {
      channelListeners.add(listener)
      return () => channelListeners.delete(listener)
    },
    () => channelTheme,
  )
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
