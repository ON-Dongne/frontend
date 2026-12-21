import { sendTracks } from '@/api/searches'
import { startPositionWatch } from '@/composables/useGeolocation'
import { useWakeLock } from '@/composables/useWakeLock'
import { useSearchStore } from '@/stores/search'
import { useToastStore } from '@/stores/toast'

const BUFFER_PREFIX = 'ondongne.pendingTracks.'
const FLUSH_INTERVAL_MS = 10_000
const FLUSH_BATCH_SIZE = 5
const MAX_UPLOAD_CHUNK = 100

let trackedSessionId = null
let trackedAlertId = null
let nextClientSeq = 1
let stopWatchFn = null
let flushTimerId = null
let flushing = false

function storageKey(sessionId) {
  return `${BUFFER_PREFIX}${sessionId}`
}

export function readBufferedTracks(sessionId) {
  if (!sessionId) return []
  try {
    const raw = sessionStorage.getItem(storageKey(sessionId))
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeBufferedTracks(sessionId, points) {
  if (!sessionId) return
  try {
    if (!points.length) {
      sessionStorage.removeItem(storageKey(sessionId))
    } else {
      sessionStorage.setItem(storageKey(sessionId), JSON.stringify(points))
    }
  } catch {
    // ignore storage quota errors
  }
}

export function clearBufferedTracks(sessionId) {
  if (!sessionId) return
  try {
    sessionStorage.removeItem(storageKey(sessionId))
  } catch {
    // ignore
  }
}

async function stopTracker() {
  if (stopWatchFn) {
    stopWatchFn()
    stopWatchFn = null
  }
  if (flushTimerId !== null) {
    clearInterval(flushTimerId)
    flushTimerId = null
  }
  trackedSessionId = null
  trackedAlertId = null
  await useWakeLock().release()
}

async function flushBuffer() {
  const sessionId = trackedSessionId
  const alertId = trackedAlertId
  if (!sessionId || flushing) return

  const buffered = readBufferedTracks(sessionId)
  if (!buffered.length) return

  const chunk = buffered.slice(0, MAX_UPLOAD_CHUNK)
  flushing = true
  try {
    const res = await sendTracks(sessionId, chunk)
    if (trackedSessionId !== sessionId) return
    const sentSeqs = new Set(chunk.map((p) => p.clientSeq))
    const remaining = readBufferedTracks(sessionId).filter((p) => !sentSeqs.has(p.clientSeq))
    writeBufferedTracks(sessionId, remaining)
    useSearchStore().applyBatchUpdate(res)
  } catch (err) {
    if (err?.code === 'ALERT_RELEASED' || err?.code === 'ALERT_NOT_FOUND') {
      useToastStore().show('경보가 해제되어 수색을 중단합니다.', 'info')
      useSearchStore().handleAlertReleased(alertId)
    } else if (err?.code === 'SESSION_ENDED') {
      await stopTracker()
    } else if (err?.code === 'SESSION_NOT_FOUND' || err?.status === 403 || err?.status === 404) {
      clearBufferedTracks(sessionId)
      await stopTracker()
    } else if (err?.status === 400) {
      const rejectedSeqs = new Set(chunk.map((p) => p.clientSeq))
      const remaining = readBufferedTracks(sessionId).filter((p) => !rejectedSeqs.has(p.clientSeq))
      writeBufferedTracks(sessionId, remaining)
    }
  } finally {
    flushing = false
  }
}

function enqueuePoint(point) {
  if (!trackedSessionId || !point) return
  const search = useSearchStore()
  search.updateLivePosition(point)

  const buffered = readBufferedTracks(trackedSessionId)
  const sample = {
    clientSeq: nextClientSeq++,
    lat: point.lat,
    lng: point.lng,
    accuracyM: point.accuracyM ?? 0,
    recordedAt: point.recordedAt || new Date().toISOString(),
  }
  buffered.push(sample)
  writeBufferedTracks(trackedSessionId, buffered)

  if (buffered.length >= FLUSH_BATCH_SIZE) {
    flushBuffer()
  }
}

export function useSearchTracker() {
  const search = useSearchStore()
  const toast = useToastStore()

  async function startSessionTracking(sessionData, alertSummary = null, initialPoint = null) {
    search.registerStopTrackingHook(() => {
      stopTracker()
    })
    search.start(sessionData, alertSummary)

    const sessionId = Number(sessionData.sessionId)
    const alreadyTrackingSame = trackedSessionId === sessionId && stopWatchFn !== null
    if (!alreadyTrackingSame) {
      await stopTracker()
      trackedSessionId = sessionId
      trackedAlertId = Number(sessionData.alertId)

      const existingBuf = readBufferedTracks(sessionId)
      const bufMaxSeq = existingBuf.reduce((max, p) => Math.max(max, p.clientSeq || 0), 0)
      nextClientSeq = Math.max(Number(sessionData.lastClientSeq || 0), bufMaxSeq) + 1

      if (initialPoint) {
        enqueuePoint(initialPoint)
      }

      stopWatchFn = startPositionWatch(
        (point) => enqueuePoint(point),
        (err) => {
          // 수신 실패도 화면에 알린다 (FR-014). 권한 해제는 토스트로도 한 번 더 알린다
          search.setSignalIssue(err)
          if (err?.reason === 'DENIED') {
            toast.show(err.message, 'error')
          }
        },
      )
      flushTimerId = setInterval(() => {
        flushBuffer()
      }, FLUSH_INTERVAL_MS)
      await useWakeLock().acquire()
    } else if (initialPoint) {
      search.updateLivePosition(initialPoint)
    }

    flushBuffer()
  }

  async function ensureTracking(sessionData, alertSummary = null) {
    if (!sessionData) return
    await startSessionTracking(sessionData, alertSummary, null)
  }

  function drainForFinish(sessionId) {
    const remaining = readBufferedTracks(sessionId)
    stopWatchFn?.()
    stopWatchFn = null
    if (flushTimerId !== null) {
      clearInterval(flushTimerId)
      flushTimerId = null
    }
    trackedSessionId = null
    trackedAlertId = null
    useWakeLock().release()
    return remaining.slice(0, MAX_UPLOAD_CHUNK)
  }

  return {
    startSessionTracking,
    ensureTracking,
    flushNow: flushBuffer,
    drainForFinish,
    stop: stopTracker,
  }
}
