import { api } from '@/api/endpoints'
import { toast } from '@/components/liquid-glass/glass-toast'

const absolute = (url: string) => new URL(url, location.origin).toString()

/** Creates an invite to a channel and copies its link; without a clipboard, shows the link. */
export async function inviteToChannel(
  channelId: string,
  channelName: string,
  options: { maxUses: number; expiresInHours: number } = { maxUses: 1, expiresInHours: 24 * 7 },
) {
  try {
    const created = await api.createInvite(channelId, options)
    const link = absolute(created.url || `/invite/${created.code}`)
    try {
      await navigator.clipboard.writeText(link)
      toast.success('Invite link copied', {
        description: `It lets ${people(options.maxUses)} join ${channelName} for ${period(options.expiresInHours)}.`,
      })
    } catch {
      // No clipboard (an insecure origin, or permission denied): show the link to copy by hand.
      toast.info('Your invite link', { description: link, duration: Number.POSITIVE_INFINITY })
    }
  } catch (error) {
    toast.error('Couldn’t create an invite', {
      description: error instanceof Error ? error.message : 'Try again in a moment.',
    })
  }
}

const people = (n: number) => (n === 1 ? 'one person' : `${n} people`)

/** 1 → "an hour", 24 → "a day", 168 → "a week", 720 → "30 days". */
function period(hours: number) {
  if (hours === 1) return 'an hour'
  if (hours < 24) return `${hours} hours`
  if (hours === 24) return 'a day'
  if (hours === 24 * 7) return 'a week'
  return `${Math.round(hours / 24)} days`
}
