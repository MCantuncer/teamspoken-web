import { useEffect } from 'react'
import { useUnreadRooms } from '@/realtime/unread'
import { watchCall } from './alerts'
import { tabTitle } from './rules'

/**
 * Mounted with the app shell: the call's own sounds, and the number of unread rooms in the tab's
 * title, so a tab in the background says there is something to read.
 */
export function useAlerts() {
  useEffect(() => {
    const stop = watchCall()
    return () => void stop()
  }, [])
  const unread = useUnreadRooms().size
  useEffect(() => {
    document.title = tabTitle(unread)
    return () => {
      document.title = tabTitle(0)
    }
  }, [unread])
}
