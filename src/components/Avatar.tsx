import type { User } from '@/api/types'

type Props = {
  user: Pick<User, 'nickname' | 'color'> | undefined
  size?: 'xs' | 'sm' | 'md' | 'xl'
  online?: boolean
  className?: string
}

const sizes = {
  xs: 'size-5 text-[10px]',
  sm: 'size-7 text-xs',
  md: 'size-9 text-sm',
  xl: 'size-20 text-2xl',
}

export function initials(nickname: string) {
  const parts = nickname.trim().split(/\s+/)
  const letters =
    parts.length > 1
      ? `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}`
      : [...nickname.trim()].slice(0, 1).join('')
  return letters.toUpperCase()
}

/** A disc of the user's colour with their initials, and an online dot when `online` is given. */
export function Avatar({ user, size = 'md', online, className = '' }: Props) {
  return (
    <span className={`relative inline-flex shrink-0 ${className}`}>
      <span
        aria-hidden
        className={`grid place-items-center rounded-full font-semibold text-white/95 ring-1 ring-white/15 ring-inset ${sizes[size]}`}
        style={{ background: user?.color ?? '#52525b' }}
      >
        {user ? initials(user.nickname) : '?'}
      </span>
      {online !== undefined && (
        <span
          aria-hidden
          className={`absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-[#0d0d16] ${
            online ? 'bg-emerald-400' : 'bg-zinc-500'
          }`}
        />
      )}
    </span>
  )
}
