import { Switch } from '@/components/liquid-glass/controls/Switch'
import { occasionsOf } from '@/features/theme/calendar'
import { THEME_IDS, THEMES } from '@/features/theme/themes'
import { pickTheme, useTheme, useToday } from '@/features/theme/useTheme'
import { updateSettings, useSettings } from './settingsStore'

/**
 * The theme: five swatches, the one in use ringed, its name and what it is for under them. A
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
      <div role="radiogroup" aria-labelledby="theme-label" className="-mx-1 flex h-10 items-center gap-1">
        {THEME_IDS.map((id) => {
          const option = THEMES[id]
          const checked = id === theme.id
          return (
            <label
              key={id}
              className="group grid size-10 cursor-pointer place-items-center rounded-full has-focus-visible:ring-2 has-focus-visible:ring-(--ts-accent)"
            >
              <input
                type="radio"
                name="theme"
                className="sr-only"
                checked={checked}
                onChange={() => pickTheme(id)}
                aria-label={`${option.name}, ${option.detail}`}
              />
              <span
                className={`grid size-8 place-items-center rounded-full border transition-[border-color] duration-150 ${
                  checked ? 'border-(--ts-text)' : 'border-transparent group-hover:border-(--ts-line-lit)'
                }`}
              >
                <span className="size-6 rounded-full" style={{ background: option.accent }} />
              </span>
            </label>
          )
        })}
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
