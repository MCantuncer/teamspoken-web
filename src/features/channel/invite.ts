import { api } from '@/api/endpoints'
import { toast } from '@/components/liquid-glass/glass-toast'

const absolute = (url: string) => new URL(url, location.origin).toString()

/** Creates an invite to a channel and copies its link; without a clipboard, shows the link. */
export async function inviteToChannel(channelId: string, channelName: string) {
  try {
    const created = await api.createInvite(channelId)
    const link = absolute(created.url || `/invite/${created.code}`)
    try {
      await navigator.clipboard.writeText(link)
      toast.success('Invite link copied', {
        description: `It lets one person join ${channelName} for a week.`,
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
