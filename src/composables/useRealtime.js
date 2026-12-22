import { ref, toValue, onBeforeUnmount } from 'vue'
import { useSearchStore } from '@/stores/search'

const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false'
const HEARTBEAT_MS = 25000
const POLLING_MS = 15000
const MAX_BACKOFF_MS = 30000
const BASE_BACKOFF_MS = 1000
const TERMINAL_CLOSE_CODES = new Set([4401, 4403, 4404])

/**
 * 실시간 WebSocket 연결 및 재접속/REST 폴링 폴백 composable (contracts/realtime.md).
 * mode: 'public' | 'admin'
 */
export function useRealtime({ mode, alertId, onEvent, onResync, onTerminalClose } = {}) {
  const search = useSearchStore()
  const connected = ref(false)
  const fallbackPolling = ref(false)

  let socket = null
  let heartbeatTimer = null
  let reconnectTimer = null
  let pollingTimer = null
  let backoffAttempt = 0
  let consecutiveFailures = 0
  let stopped = true

  function resolveAlertId() {
    const val = toValue(alertId)
    if (val == null || val === '') return null
    const num = Number(val)
    return Number.isFinite(num) ? num : null
  }

  function buildUrl() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    if (mode === 'admin') {
      return `${protocol}//${window.location.host}/ws/admin`
    }
    const id = resolveAlertId()
    if (id == null) return null
    return `${protocol}//${window.location.host}/ws/alerts/${id}`
  }

  function clearHeartbeat() {
    if (heartbeatTimer !== null) {
      clearInterval(heartbeatTimer)
      heartbeatTimer = null
    }
  }

  function startHeartbeat() {
    clearHeartbeat()
    heartbeatTimer = setInterval(() => {
      if (socket && socket.readyState === WebSocket.OPEN) {
        try {
          socket.send(JSON.stringify({ type: 'PING' }))
        } catch {
          // 전송 실패 시 close 이벤트에서 재접속 처리한다
        }
      }
    }, HEARTBEAT_MS)
  }

  function clearReconnect() {
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer)
      reconnectTimer = null
    }
  }

  function stopPolling() {
    if (pollingTimer !== null) {
      clearInterval(pollingTimer)
      pollingTimer = null
    }
    fallbackPolling.value = false
  }

  function startPolling() {
    if (pollingTimer !== null || stopped) return
    fallbackPolling.value = true
    pollingTimer = setInterval(() => {
      if (!stopped) {
        onResync?.()
      }
    }, POLLING_MS)
  }

  function detachAndCloseSocket() {
    if (!socket) return
    const current = socket
    socket = null
    current.onopen = null
    current.onmessage = null
    current.onerror = null
    current.onclose = null
    try {
      current.close()
    } catch {
      // 이미 닫힌 소켓 무시
    }
  }

  function scheduleReconnect() {
    if (stopped) return
    clearReconnect()
    const baseDelay = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** backoffAttempt)
    const jitter = 1 + Math.random() * 0.25
    const delay = Math.round(baseDelay * jitter)
    backoffAttempt = Math.min(backoffAttempt + 1, 10)
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null
      connect()
    }, delay)
  }

  function handleMessage(raw) {
    let msg
    try {
      msg = JSON.parse(raw)
    } catch {
      return
    }
    if (!msg || typeof msg !== 'object') return
    if (msg.type === 'PONG') return

    if (msg.type === 'AUTH_OK') {
      connected.value = true
      consecutiveFailures = 0
      backoffAttempt = 0
      stopPolling()
      startHeartbeat()
      onResync?.()
      return
    }

    if (msg.type === 'ALERT_RELEASED') {
      if (msg.alertId != null) {
        search.handleAlertReleased(msg.alertId)
      }
      onEvent?.(msg)
      return
    }

    onEvent?.(msg)
  }

  function connect() {
    if (stopped) return
    if (USE_MOCK || typeof WebSocket === 'undefined') {
      startPolling()
      return
    }
    const url = buildUrl()
    if (!url) return

    detachAndCloseSocket()
    let ws
    try {
      ws = new WebSocket(url)
    } catch {
      consecutiveFailures += 1
      if (consecutiveFailures >= 2) startPolling()
      scheduleReconnect()
      return
    }
    socket = ws

    ws.onopen = () => {
      if (stopped || socket !== ws) return
      if (mode === 'admin') {
        const token = localStorage.getItem('accessToken') || ''
        try {
          ws.send(JSON.stringify({ type: 'AUTH', token }))
        } catch {
          ws.close()
        }
        return
      }
      connected.value = true
      consecutiveFailures = 0
      backoffAttempt = 0
      stopPolling()
      startHeartbeat()
      onResync?.()
    }

    ws.onmessage = (event) => {
      if (stopped || socket !== ws) return
      handleMessage(event.data)
    }

    ws.onerror = () => {
      // 실제 종료 및 백오프는 onclose에서 일괄 처리한다
    }

    ws.onclose = (event) => {
      if (socket === ws) {
        socket = null
      }
      clearHeartbeat()
      connected.value = false
      if (stopped) return

      if (TERMINAL_CLOSE_CODES.has(event?.code)) {
        stopPolling()
        if (event?.code === 4404 && mode === 'public') {
          onResync?.()
        }
        onTerminalClose?.(event?.code)
        return
      }

      consecutiveFailures += 1
      if (consecutiveFailures >= 2) {
        startPolling()
      }
      scheduleReconnect()
    }
  }

  function stop() {
    stopped = true
    clearHeartbeat()
    clearReconnect()
    stopPolling()
    detachAndCloseSocket()
    connected.value = false
  }

  function start() {
    stop()
    stopped = false
    consecutiveFailures = 0
    backoffAttempt = 0
    connect()
  }

  onBeforeUnmount(stop)

  return {
    connected,
    fallbackPolling,
    start,
    stop,
  }
}
