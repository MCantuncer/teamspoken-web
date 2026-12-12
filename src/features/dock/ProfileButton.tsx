import { Settings02Icon, ShieldUserIcon } from '@hugeicons/core-free-icons'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@ui-sdk/react/menu'
import { useNavigate } from 'react-router'
import type { Me } from '@/api/types'
import { Face } from '@/components/Face'
import { Icon } from '@/components/Icon'
import { useShell } from '@/features/shell/shellContext'
import { markFocus } from './ChannelMark'

const trigger = `mt-auto grid size-10 place-items-center rounded-full ${markFocus}`

/**
 * My portrait at the foot of the dock. It opens Settings; a site admin gets a menu instead, with
 * Settings and the Admin page. Nobody else sees that the Admin page exists.
 */
export function ProfileButton({ me }: { me: Me }) {
  const shell = useShell()
  const navigate = useNavigate()
  const face = <Face userId={me.id} name={me.nickname} size={32} />
  if (!me.account?.siteAdmin) {
    return (
      <button
        type="button"
        aria-label={`${me.nickname}, profile and settings`}
        title="Profile and settings"
        onClick={shell.openSettings}
        className={trigger}
      >
        {face}
      </button>
    )
  }
  const item =
    'flex h-10 cursor-pointer items-center gap-2 rounded-lg px-3 text-(--ts-text) outline-none select-none data-[highlighted]:bg-white/[0.07] [&_svg]:text-(--ts-text-2)'
  return (
    <Menu>
      <MenuTrigger aria-label={`${me.nickname}, profile menu`} title="Profile" className={trigger}>
        {face}
      </MenuTrigger>
      <MenuContent
        side="right"
        align="end"
        sideOffset={8}
        className="ts-menu z-50 flex min-w-48 flex-col rounded-[12px] p-1 text-[13px] text-(--ts-text) outline-none"
      >
        <MenuItem data-row onSelect={shell.openSettings} className={item}>
          <Icon icon={Settings02Icon} />
          Settings
        </MenuItem>
        <MenuItem data-row onSelect={() => navigate('/admin')} className={item}>
          <Icon icon={ShieldUserIcon} />
          Admin
        </MenuItem>
      </MenuContent>
    </Menu>
  )
}
