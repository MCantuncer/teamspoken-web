import { ViewIcon } from '@hugeicons/core-free-icons'
import { useMe } from '@/api/queries'
import { Icon } from '@/components/Icon'
import { toast } from '@/components/liquid-glass/glass-toast'
import { useActivity, useActivityMutations } from './activity'

/**
 * Follow an item: its comments and moves come to my Inbox. Lit (tinted mint) while I follow, with
 * how many people do. On a phone, the eye and the count alone.
 */
export function FollowButton({ itemId, compact }: { itemId: string; compact: boolean }) {
  const meId = useMe().data?.id
  const followers = useActivity(itemId).data?.followers
  const { follow } = useActivityMutations(itemId)
  if (!followers || !meId) return null
  const on = followers.includes(meId)
  const label = on ? 'Following' : 'Follow'
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`${label}, ${followers.length} ${followers.length === 1 ? 'person follows' : 'people follow'} it`}
      title={
        on
          ? 'Stop following: its comments and moves stop coming to your Inbox'
          : 'Follow: its comments and moves come to your Inbox'
      }
      data-follow={on ? 'on' : 'off'}
      disabled={follow.isPending}
      onClick={() =>
        follow.mutate(!on, {
          onError: (error) => toast.error('Not changed', { description: error.message }),
        })
      }
      className={`flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full border text-[13px] font-medium outline-none transition-[filter,scale,background-color] duration-150 focus-visible:ring-2 focus-visible:ring-(--ts-accent) active:scale-[0.97] disabled:cursor-default ${
        compact ? 'px-3' : 'px-4'
      } ${
        on
          ? 'border-(--ts-accent)/25 bg-linear-to-b from-(--ts-accent)/[0.2] to-(--ts-accent)/[0.12] text-[#b6f5e4] hover:brightness-115'
          : 'border-(--ts-line) text-(--ts-text-2) hover:bg-white/[0.05] hover:text-(--ts-text)'
      }`}
    >
      <span className="grid shrink-0">
        <Icon icon={ViewIcon} size={16} />
      </span>
      {!compact && <span>{label}</span>}
      <span className={`tabular-nums ${on ? 'text-[#b6f5e4]/70' : 'text-(--ts-text-3)'}`}>
        {followers.length}
      </span>
    </button>
  )
}
