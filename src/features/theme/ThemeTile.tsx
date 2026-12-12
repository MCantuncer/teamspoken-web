import { type Theme, tintOf } from './themes'

type Props = {
  /** The theme, or null for the tile that stands for none. */
  theme: Theme | null
  checked: boolean
  /** The radio group's name. */
  group: string
  onPick: () => void
  /** The tile's words when it stands for no theme. */
  none?: string
}

/** A theme in small: its panel colour, its light from the top and its accent, with its name. */
export function ThemeTile({ theme, checked, group, onPick, none = 'None' }: Props) {
  return (
    <label
      className={`relative flex h-12 cursor-pointer items-end overflow-hidden rounded-xl border px-2.5 pb-1.5 transition-[border-color] duration-150 has-focus-visible:ring-2 has-focus-visible:ring-(--ts-accent) ${
        checked ? 'border-(--ts-text)' : 'border-(--ts-line) hover:border-(--ts-line-lit)'
      }`}
      style={{
        background: theme
          ? `radial-gradient(120% 110% at 20% 0%, color-mix(in srgb, ${theme.accent} 26%, transparent) 0%, transparent 70%), ${tintOf(theme)([19, 19, 22], 5)}`
          : 'rgb(255 255 255 / 0.03)',
      }}
    >
      <input
        type="radio"
        name={group}
        className="sr-only"
        checked={checked}
        onChange={onPick}
        aria-label={theme ? `${theme.name}, ${theme.detail}` : none}
      />
      {theme && (
        <span
          aria-hidden
          className="absolute top-2 right-2 size-2 rounded-full"
          style={{ background: theme.accent, boxShadow: `0 0 10px ${theme.accent}80` }}
        />
      )}
      <span
        aria-hidden
        className={`truncate text-[12px] leading-4 ${theme ? 'text-(--ts-text)' : 'text-(--ts-text-2)'}`}
      >
        {theme ? theme.name : none}
      </span>
    </label>
  )
}
