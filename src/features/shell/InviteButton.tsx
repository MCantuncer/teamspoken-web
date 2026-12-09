import { UserAdd01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { api } from '@/api/endpoints'
import { GlassButton } from '@/components/liquid-glass'
import { toast } from '@/components/liquid-glass/glass-toast'

const absolute = (url: string) => new URL(url, location.origin).toString()

/** Creates an invite and copies its link. The button stays pending until the copy is done. */
export function InviteButton() {
  const invite = async () => {
    try {
      const created = await api.createInvite({})
      const link = absolute(created.url || `/invite/${created.code}`)
      try {
        await navigator.clipboard.writeText(link)
        toast.success('Invite link copied', { description: 'It works once and lasts a week.' })
      } catch {
        // No clipboard (an insecure origin, or permission denied): show the link to copy by hand.
        toast.info('Here’s your invite link', { description: link, duration: Number.POSITIVE_INFINITY })
      }
    } catch (error) {
      toast.error('Couldn’t create an invite', {
        description: error instanceof Error ? error.message : 'Try again in a moment.',
      })
    }
  }

  return (
    <GlassButton
      material="tinted"
      className="w-full bg-white/[0.07] text-white"
      icon={<HugeiconsIcon icon={UserAdd01Icon} />}
      iconPosition="start"
      onClick={invite}
    >
      Invite friends
    </GlassButton>
  )
}
