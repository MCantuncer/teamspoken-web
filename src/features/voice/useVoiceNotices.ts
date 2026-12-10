import { useEffect } from 'react'
import { toast } from '@/components/liquid-glass/glass-toast'
import { type VoiceNotice, voice } from './session'

/** Says, once, what the call changed on its own. Mounted with the app shell. */
export function useVoiceNotices() {
  useEffect(() => voice.onNotice(announce), [])
}

function announce(notice: VoiceNotice) {
  // The one notice there is today: the noise filter gave way to the browser's own suppression.
  const { title, description } = NOISE_FILTER[notice.reason]
  toast.info(title, { description, duration: 8000 })
}

// A title is one line of the toast: about thirty characters.
const NOISE_FILTER: Record<VoiceNotice['reason'], { title: string; description: string }> = {
  slow: {
    title: 'Noise filter switched off',
    description: 'This device can’t keep up with it, so the browser’s own is on instead.',
  },
  failed: {
    title: 'Couldn’t load the noise filter',
    description: 'The browser’s own noise suppression is on instead.',
  },
}
