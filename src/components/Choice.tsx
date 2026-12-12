type Option<T extends string | number> = { value: T; label: string; 'aria-label'?: string }

type Props<T extends string | number> = {
  options: readonly Option<T>[]
  value: T
  onChange: (value: T) => void
  /** The id of the element that names the group. */
  labelledBy: string
  className?: string
}

/**
 * A few choices side by side, one picked: a 40 px capsule with the picked one lit, in the app's
 * own quiet fills (no glass: it sits in dialogs, where glass would bend what is behind them).
 */
export function Choice<T extends string | number>({
  options,
  value,
  onChange,
  labelledBy,
  className = '',
}: Props<T>) {
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      className={`flex h-10 items-center gap-1 rounded-full bg-white/[0.06] p-1 ${className}`}
    >
      {options.map((option) => {
        const checked = option.value === value
        return (
          <label
            key={String(option.value)}
            className={`grid h-8 min-w-0 flex-1 cursor-pointer place-items-center rounded-full px-3 text-[13px] leading-none font-medium whitespace-nowrap transition-colors duration-150 has-focus-visible:ring-2 has-focus-visible:ring-(--ts-accent) ${
              checked
                ? 'bg-white/[0.14] text-(--ts-text) shadow-[inset_0_1px_0_rgb(255_255_255/0.08)]'
                : 'text-(--ts-text-2) hover:text-(--ts-text)'
            }`}
          >
            <input
              type="radio"
              className="sr-only"
              checked={checked}
              onChange={() => onChange(option.value)}
              aria-label={option['aria-label']}
            />
            {option.label}
          </label>
        )
      })}
    </div>
  )
}
