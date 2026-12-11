import { ViewIcon, ViewOffSlashIcon } from '@hugeicons/core-free-icons'
import { type ComponentProps, type FocusEvent, useRef, useState } from 'react'
import { fieldClass } from '@/components/Dialog'
import { Icon } from '@/components/Icon'

export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 128

type Props = Omit<ComponentProps<'input'>, 'type' | 'className'> & {
  autoComplete: 'current-password' | 'new-password'
}

/**
 * A capsule field for a password, hidden as dots. The eye at its end shows what was typed while
 * the person checks it; it hides again as soon as focus leaves the field (against shoulder
 * surfing), and whenever the field is emptied, as after saving.
 */
export function PasswordInput(props: Props) {
  const [shown, setShown] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  if (shown && props.value === '') setShown(false)
  const hideOnLeave = (event: FocusEvent) => {
    if (!box.current?.contains(event.relatedTarget as Node | null)) setShown(false)
  }
  return (
    <div ref={box} className="relative">
      <input
        {...props}
        onBlur={(event) => {
          hideOnLeave(event)
          props.onBlur?.(event)
        }}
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
        onBlur={hideOnLeave}
        className="absolute top-1 right-1 grid size-8 place-items-center rounded-full text-(--ts-text-2) outline-none transition-[background-color,scale] duration-150 hover:bg-white/10 hover:text-(--ts-text) focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:scale-[0.94] motion-reduce:active:scale-100"
      >
        <Icon icon={shown ? ViewOffSlashIcon : ViewIcon} />
      </button>
    </div>
  )
}
