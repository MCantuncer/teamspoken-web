import { GavelIcon, Shield01Icon } from '@hugeicons/core-free-icons'
import type { IconSvgElement } from '@hugeicons/react'
import type { Role } from '@/api/types'
import { Icon } from '@/components/Icon'

export const roleName: Record<Role, string> = {
  owner: 'Owner',
  admin: 'Admin',
  manager: 'Manager',
  member: 'Member',
}

const RANK: Record<Role, number> = { member: 0, manager: 1, admin: 2, owner: 3 }

/** Highest role first. */
export const byRole = (a: Role, b: Role) => RANK[b] - RANK[a]

/** Only a higher role moderates or changes someone: an admin a manager, never another admin. */
export const outranks = (role: Role | undefined, other: Role) => !!role && RANK[role] > RANK[other]

/** Managers and up keep a conversation civil: mute, time out, stop a share, move, kick. */
export const canModerate = (role: Role | undefined) => !!role && RANK[role] >= RANK.manager

/**
 * The owner's crown: three sharp points on straight sides, mitred, with no base line. The kit's
 * crowns have balls on their points and read as a jester's hat at 12 px.
 */
export const OwnerCrownIcon: IconSvgElement = [
  [
    'path',
    {
      d: 'M3 18L3 7.5L8 12L12 4.5L16 12L21 7.5L21 18Z',
      stroke: 'currentColor',
      strokeLinejoin: 'miter',
      strokeWidth: '1.5',
      key: '0',
    },
  ],
]

const ROLE_ICON: Partial<Record<Role, IconSvgElement>> = {
  owner: OwnerCrownIcon,
  admin: Shield01Icon,
  manager: GavelIcon,
}

/**
 * A role's own mark, small at the top right of the name, like a superscript: a crown for the
 * owner, a shield for an admin, a gavel for a manager. Members wear none.
 */
export function RoleBadge({ role }: { role: Role }) {
  const icon = ROLE_ICON[role]
  if (!icon) return null
  return (
    <>
      <span title={roleName[role]} aria-hidden className="ts-role-badge">
        <Icon icon={icon} size={12} />
      </span>
      <span className="sr-only">, {roleName[role]}</span>
    </>
  )
}

/** A name with its role's badge at its top right. The name truncates; the badge stays. */
export function NameWithRole({
  name,
  role,
  className = '',
  children,
}: {
  name: string
  role: Role | undefined
  className?: string
  children?: React.ReactNode
}) {
  return (
    <span className={`flex min-w-0 items-start ${className}`}>
      <span className="min-w-0 truncate">
        {name}
        {children}
      </span>
      {role && <RoleBadge role={role} />}
    </span>
  )
}

/** Online or offline, as a dot on the portrait's lower right, just left of the name. */
export function StatusDot({ online }: { online: boolean }) {
  return (
    <>
      <span aria-hidden className={`ts-status ${online ? 'ts-status-on' : ''}`} />
      <span className="sr-only">{online ? ', online' : ', offline'}</span>
    </>
  )
}
