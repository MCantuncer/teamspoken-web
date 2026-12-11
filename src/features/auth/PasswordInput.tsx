import { ViewIcon, ViewOffSlashIcon } from '@hugeicons/core-free-icons'
import { type ComponentProps, useState } from 'react'
import { fieldClass } from '@/components/Dialog'
import { Icon } from '@/components/Icon'

export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 128

type Props = Omit<ComponentProps<'input'>, 'type' | 'className'> & {
  autoComplete: 'current-password' | 'new-password'
}

/** A capsule field for a password, with an eye at its end that shows what was typed. */
export function PasswordInput(props: Props) {
  const [shown, setShown] = useState(false)
  return (
    <div className="relative">
      <input
        {...props}
        type={shown ? 'text' : 'password'}
        className={`${fieldClass} pr-12`}
        maxLength={PASSWORD_MAX}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
      />
      <button
        type="button"
        aria-label={shown ? 'Hide password' : 'Show password'}
        aria-pressed={shown}
        onClick={() => setShown((value) => !value)}
        className="absolute top-1 right-1 grid size-8 place-items-center rounded-full text-(--ts-text-2) outline-none transition-[background-color,scale] duration-150 hover:bg-white/10 hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:scale-[0.94] motion-reduce:active:scale-100"
      >
        <Icon icon={shown ? ViewOffSlashIcon : ViewIcon} />
      </button>
    </div>
  )
}
