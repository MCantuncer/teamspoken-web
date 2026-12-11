import { useEffect } from 'react'
import { toast } from '@/components/liquid-glass/glass-toast'
import { getSettings, updateSettings } from '@/features/settings/settingsStore'
import { occasionOn } from './calendar'
import { THEMES } from './themes'
import { useToday } from './useTheme'

/**
 * On a special day, its theme is offered once, in a toast that stays until it is answered: Use
 * theme holds it until the day is over; closing it leaves the app as it is. Each day is offered once
 * per device, and not at all while that theme is already the one in use or suggestions are off.
 */
export function useDaySuggestion(signedIn: boolean) {
  const today = useToday()
  useEffect(() => {
    if (!signedIn) return
    const [y, m, d] = today.split('-').map(Number) as [number, number, number]
    const occasion = occasionOn(new Date(y, m - 1, d, 12))
    const settings = getSettings()
    if (!occasion || !settings.themeSuggestions || settings.offered.includes(occasion.key)) return
    const inUse =
      settings.dayTheme && today <= settings.dayTheme.until ? settings.dayTheme.theme : settings.theme
    if (inUse === occasion.theme) return
    const theme = THEMES[occasion.theme]
    // Shown a moment after the app has settled, not over its first paint, and remembered as it
    // shows, so a reload or a second tab does not offer it again.
    const id = setTimeout(() => {
      const { offered } = getSettings()
      if (offered.includes(occasion.key)) return
      updateSettings({ offered: [...offered.slice(-20), occasion.key] })
      toast(occasion.short, {
        id: 'day-theme',
        description: `Try ${theme.name} for the day.`,
        duration: Number.POSITIVE_INFINITY,
        action: {
          label: 'Use theme',
          onAction: () =>
            updateSettings({ dayTheme: { key: occasion.key, theme: theme.id, until: occasion.to } }),
        },
      })
    }, 1200)
    return () => clearTimeout(id)
  }, [today, signedIn])
}
