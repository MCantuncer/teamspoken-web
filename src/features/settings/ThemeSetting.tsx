import { Switch } from '@/components/liquid-glass/controls/Switch'
import { occasionsOf } from '@/features/theme/calendar'
import { THEME_IDS, THEMES, type Theme, tintOf } from '@/features/theme/themes'
import { pickTheme, useTheme, useToday } from '@/features/theme/useTheme'
import { updateSettings, useSettings } from './settingsStore'

/**
 * The theme: a small preview of each, everyday ones and special days' apart, the one in use
 * ringed, its name and what it is for over them. A
 * special day's theme taken for the day says so, and when it ends. Below, whether special days
 * offer their theme at all.
 */
export function ThemeSetting() {
  const { theme: picked, dayTheme, themeSuggestions } = useSettings()
  const theme = useTheme()
  const today = useToday()
  const forDay = dayTheme && today <= dayTheme.until && dayTheme.theme === theme.id
  const occasion = forDay
    ? occasionsOf(Number(today.slice(0, 4))).find((o) => o.key === dayTheme.key)
    : undefined
  const detail = forDay
    ? `For ${occasion?.name ?? 'today'}. Back to ${THEMES[picked].name} after.`
    : theme.detail

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col">
        <span className="text-[15px] leading-5 text-(--ts-text)" id="theme-label">
          Theme
        </span>
        <span className="text-[13px] leading-5 text-pretty text-(--ts-text-2)">
          {theme.name}
          <span aria-hidden> · </span>
          {detail}
        </span>
      </div>
      <div role="radiogroup" aria-labelledby="theme-label" className="flex flex-col gap-3 pt-1 pb-2">
        {GROUPS.map((group) => (
          <div key={group.id} className="flex flex-col gap-1.5">
            <span className="text-[12px] leading-4 text-(--ts-text-3)">{group.name}</span>
            {/* A day's name is longer than a colour's: on a phone those tiles go two across. */}
            <div
              className={`grid gap-2 ${group.id === 'day' ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-4'}`}
            >
              {THEME_IDS.filter((id) => THEMES[id].group === group.id).map((id) => (
                <ThemeTile key={id} theme={THEMES[id]} checked={id === theme.id} />
              ))}
            </div>
          </div>
        ))}
      </div>
      {/* biome-ignore lint/a11y/noLabelWithoutControl: the kit's Switch renders a button[role=switch] inside, which this label names. */}
      <label className="flex min-h-10 cursor-pointer items-center justify-between gap-4">
        <span className="flex flex-col">
          <span className="text-[15px] leading-5 text-(--ts-text)">Special days</span>
          <span className="text-[13px] leading-5 text-pretty text-(--ts-text-2)">
            Offer a day’s own theme when it comes.
          </span>
        </span>
        <Switch
          label=""
          checked={themeSuggestions}
          onChange={(checked) => updateSettings({ themeSuggestions: checked })}
          color={theme.accent}
          theme="dark"
        />
      </label>
    </div>
  )
}

const GROUPS = [
  { id: 'everyday', name: 'Everyday' },
  { id: 'day', name: 'Special days' },
] as const

/**
 * A theme in small: its panel colour, its light from the top and its accent. An everyday theme
 * carries its name; a day theme carries the day it is for, which is what makes it special.
 */
function ThemeTile({ theme, checked }: { theme: Theme; checked: boolean }) {
  const tint = tintOf(theme)
  return (
    <label
      className={`relative flex h-12 cursor-pointer items-end overflow-hidden rounded-xl border px-2.5 pb-1.5 transition-[border-color] duration-150 has-focus-visible:ring-2 has-focus-visible:ring-(--ts-accent) ${
        checked ? 'border-(--ts-text)' : 'border-(--ts-line) hover:border-(--ts-line-lit)'
      }`}
      style={{
        background: `radial-gradient(120% 110% at 20% 0%, color-mix(in srgb, ${theme.accent} 26%, transparent) 0%, transparent 70%), ${tint([19, 19, 22], 5)}`,
      }}
    >
      <input
        type="radio"
        name="theme"
        className="sr-only"
        checked={checked}
        onChange={() => pickTheme(theme.id)}
        aria-label={`${theme.name}, ${theme.detail}`}
      />
      <span
        aria-hidden
        className="absolute top-2 right-2 size-2 rounded-full"
        style={{ background: theme.accent, boxShadow: `0 0 10px ${theme.accent}80` }}
      />
      <span aria-hidden className="truncate text-[12px] leading-4 text-(--ts-text)">
        {theme.tile ?? theme.name}
      </span>
    </label>
  )
}
