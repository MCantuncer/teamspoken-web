import type { WsEvent } from '@/api/types'

export type SocketStatus = 'connecting' | 'open' | 'closed'

type Options = {
  onEvent: (event: WsEvent) => void
  onStatus?: (status: SocketStatus) => void
  /** Called after a reconnect, so missed events can be refetched. */
  onReconnect?: () => void
}

const MIN_DELAY = 500
const MAX_DELAY = 15_000

function isEvent(value: unknown): value is WsEvent {
  return !!value && typeof value === 'object' && typeof (value as { type?: unknown }).type === 'string'
}

/**
 * The app's one WebSocket (`/api/ws`). Reconnects with exponential backoff and jitter,
 * immediately when the tab comes back online or visible.
 */
export function connectSocket({ onEvent, onStatus, onReconnect }: Options) {
  let socket: WebSocket | null = null
  let attempt = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let stopped = false
  let everOpened = false

  const url = () => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/ws`

  const open = () => {
    if (stopped) return
    clearTimeout(timer)
    onStatus?.('connecting')
    const ws = new WebSocket(url())
    socket = ws
    ws.onopen = () => {
      attempt = 0
      onStatus?.('open')
      if (everOpened) onReconnect?.()
      everOpened = true
    }
    ws.onmessage = (message) => {
      if (typeof message.data !== 'string') return
      try {
        const event: unknown = JSON.parse(message.data)
        if (isEvent(event)) onEvent(event)
      } catch {
        // Ignore frames that are not JSON.
      }
    }
    ws.onclose = () => {
      if (socket !== ws) return
      socket = null
      onStatus?.('closed')
      schedule()
    }
  }

  const schedule = () => {
    if (stopped) return
    const delay = Math.min(MAX_DELAY, MIN_DELAY * 2 ** attempt) * (0.75 + Math.random() * 0.5)
    attempt += 1
    timer = setTimeout(open, delay)
  }

  const retryNow = () => {
    if (!socket && !stopped && document.visibilityState === 'visible') {
      attempt = 0
      open()
    }
  }

  window.addEventListener('online', retryNow)
  document.addEventListener('visibilitychange', retryNow)
  open()

  return () => {
    stopped = true
    clearTimeout(timer)
    window.removeEventListener('online', retryNow)
    document.removeEventListener('visibilitychange', retryNow)
    const ws = socket
    socket = null
    ws?.close()
  }
}
