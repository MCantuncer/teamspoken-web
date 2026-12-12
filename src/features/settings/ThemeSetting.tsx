import { Switch } from '@/components/liquid-glass/controls/Switch'
import { occasionsOf } from '@/features/theme/calendar'
import { ThemeTile } from '@/features/theme/ThemeTile'
import { THEME_IDS, THEMES } from '@/features/theme/themes'
import { pickTheme, useChannelTheme, useTheme, useToday } from '@/features/theme/useTheme'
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
  // A channel's own theme rules while in it: say so, and keep the tiles on the person's own pick.
  const ruling = useChannelTheme()
  const channel = !forDay && ruling?.theme === theme.id ? ruling : null
  const detail = forDay
    ? `For ${occasion?.name ?? 'today'}. Back to ${THEMES[picked].name} after.`
    : channel
      ? `${channel.channel}’s own theme. Yours, ${THEMES[picked].name}, shows in other channels.`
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
            <div className="grid grid-cols-4 gap-2">
              {THEME_IDS.filter((id) => THEMES[id].group === group.id).map((id) => (
                <ThemeTile
                  key={id}
                  theme={THEMES[id]}
                  checked={id === (channel ? picked : theme.id)}
                  group="theme"
                  onPick={() => pickTheme(id)}
                />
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
