import { useEffect } from 'react'
import { useSettings } from '@/features/settings/settingsStore'
import { voice } from './session'

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT')

/** Holds the mic open while the push-to-talk key is held and the tab has focus. */
export function usePushToTalk() {
  const { pushToTalk, pushToTalkKey } = useSettings()

  useEffect(() => {
    voice.refreshMic()
    if (!pushToTalk) return
    const down = (event: KeyboardEvent) => {
      if (event.code !== pushToTalkKey || event.repeat || isTyping(event.target)) return
      event.preventDefault()
      voice.setPushToTalkHeld(true)
    }
    const up = (event: KeyboardEvent) => {
      if (event.code === pushToTalkKey) voice.setPushToTalkHeld(false)
    }
    // The keyup never arrives once the tab loses focus: release then.
    const release = () => voice.setPushToTalkHeld(false)
    const onVisibility = () => document.visibilityState === 'hidden' && release()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', release)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      release()
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', release)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [pushToTalk, pushToTalkKey])
}
