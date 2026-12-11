import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useMatch, useNavigate } from 'react-router'
import { keys } from '@/api/queries'
import type { MyChannel, Room } from '@/api/types'
import { step } from './rank'

/** Mac's ⌘, everyone else's Ctrl. */
export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

/**
 * Keys to move around, from anywhere, the message box included: Ctrl+K (⌘K) opens the switcher,
 * Alt+↑ / Alt+↓ go to the room above or below, and Alt+Shift+↑ / ↓ to the channel above or below
 * in the dock. A key something else already used (a dock mark's Alt+arrow reorders) is left alone.
 */
export function useNavigationKeys(openSwitcher: () => void) {
  const client = useQueryClient()
  const navigate = useNavigate()
  const match = useMatch('/c/:channelId/r/:roomId')?.params
  const channelId = useMatch('/c/:channelId/*')?.params.channelId

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return
      if ((isMac ? event.metaKey : event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        openSwitcher()
        return
      }
      if (!event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
      const by = event.key === 'ArrowDown' ? 1 : -1
      if (event.shiftKey) {
        const channels = client.getQueryData<MyChannel[]>(keys.channels) ?? []
        const next = step(
          channels.map((channel) => channel.id),
          channelId,
          by,
        )
        if (!next || next === channelId) return
        event.preventDefault()
        navigate(`/c/${next}`)
        return
      }
      if (!match?.channelId) return
      const rooms = client.getQueryData<Room[]>(keys.rooms(match.channelId)) ?? []
      const next = step(
        rooms.map((room) => room.id),
        match.roomId,
        by,
      )
      if (!next || next === match.roomId) return
      event.preventDefault()
      navigate(`/c/${match.channelId}/r/${next}`)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [client, navigate, match?.channelId, match?.roomId, channelId, openSwitcher])
}
