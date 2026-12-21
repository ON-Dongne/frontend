import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { getActiveSearch } from '@/api/searches'
import { getAlert } from '@/api/alerts'

const PENDING_TRACKS_PREFIX = 'ondongne.pendingTracks.'
const PENDING_FINISH_KEY = 'ondongne.pendingFinish'

// 현재 수색 세션, 이동 구간, 해제 차단 목록, 추적 중단 훅 관리
export const useSearchStore = defineStore('search', () => {
  const alertId = ref(1)
  const session = ref(null)
  const alertSummary = ref(null)
  const segments = ref([])
  const currentCoords = ref(null)
  const poorAccuracy = ref(false)
  const lastAccuracyM = ref(null)
  const signalIssue = ref(null)
  const pendingFinish = ref(null)
  const lastFinishedSummary = ref(null)
  const releasedAlertIds = ref(new Set())
  let stopTrackingHook = null

  const isSearching = computed(() => session.value !== null)

  function registerStopTrackingHook(fn) {
    stopTrackingHook = fn ?? null
  }

  function start(nextSession, summary = null) {
    session.value = nextSession
    segments.value = Array.isArray(nextSession?.segments) ? nextSession.segments : []
    if (nextSession?.alertId != null) {
      alertId.value = Number(nextSession.alertId)
    }
    if (summary) {
      alertSummary.value = summary
    }
  }

  function applyServerSession(nextSession, summary = null) {
    if (!nextSession) {
      session.value = null
      segments.value = []
      return
    }
    session.value = nextSession
    segments.value = Array.isArray(nextSession.segments) ? nextSession.segments : segments.value
    if (nextSession.alertId != null) {
      alertId.value = Number(nextSession.alertId)
    }
    if (summary) {
      alertSummary.value = summary
    }
  }

  function applyBatchUpdate(batchRes) {
    if (!session.value || !batchRes) return
    session.value = {
      ...session.value,
      distanceM: batchRes.distanceM ?? session.value.distanceM,
      validPointCount: batchRes.validPointCount ?? session.value.validPointCount,
      lastClientSeq: batchRes.lastClientSeq ?? session.value.lastClientSeq,
    }
    if (Array.isArray(batchRes.segments)) {
      segments.value = batchRes.segments
    }
  }

  function updateLivePosition(point) {
    if (!point) return
    currentCoords.value = { lat: point.lat, lng: point.lng }
    lastAccuracyM.value = point.accuracyM ?? null
    poorAccuracy.value = typeof point.accuracyM === 'number' && point.accuracyM > 50
    signalIssue.value = null
  }

  // 위치 감시 오류(DENIED·UNAVAILABLE 등). 새 위치가 들어오면 updateLivePosition이 비운다
  function setSignalIssue(issue) {
    signalIssue.value = issue ? { reason: issue.reason, message: issue.message } : null
  }

  // 화면에 남은 세션·경로·마지막 좌표를 비운다 (헌법 III)
  function clearLiveState() {
    session.value = null
    alertSummary.value = null
    segments.value = []
    currentCoords.value = null
    poorAccuracy.value = false
    lastAccuracyM.value = null
    signalIssue.value = null
  }

  function finish() {
    const sessionId = session.value?.sessionId ?? null
    stopTrackingHook?.()
    clearPendingTracksForSession(sessionId)
    clearLiveState()
  }

  function clearPendingTracksForSession(sessionId) {
    try {
      if (sessionId != null) {
        sessionStorage.removeItem(`${PENDING_TRACKS_PREFIX}${sessionId}`)
      }
      sessionStorage.removeItem(PENDING_FINISH_KEY)
    } catch {
      // ignore
    }
  }

  function clearAllPendingTracks(exceptSessionId = null) {
    try {
      const keepKey = exceptSessionId != null ? `${PENDING_TRACKS_PREFIX}${exceptSessionId}` : null
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const k = sessionStorage.key(i)
        if (k && k.startsWith(PENDING_TRACKS_PREFIX) && k !== keepKey) {
          sessionStorage.removeItem(k)
        }
      }
    } catch {
      // ignore
    }
  }

  async function restoreActiveSession() {
    if (!localStorage.getItem('accessToken')) {
      return null
    }
    try {
      const active = await getActiveSearch({ silentAuth: true })
      if (!active) {
        // 서버에 진행 중 수색이 없으면 단말에서 돌던 위치 감시·전송 타이머·Wake Lock도 멈춘다
        stopTrackingHook?.()
        clearLiveState()
        clearAllPendingTracks(null)
        await cleanupStalePendingFinish()
        return null
      }
      clearAllPendingTracks(active.sessionId)
      applyServerSession(active)
      if (!alertSummary.value || Number(alertSummary.value.alertId) !== Number(active.alertId)) {
        const alert = await getAlert(active.alertId).catch(() => null)
        if (alert) {
          alertSummary.value = alert
        }
      }
      return active
    } catch {
      return session.value
    }
  }

  async function cleanupStalePendingFinish() {
    try {
      const raw = sessionStorage.getItem(PENDING_FINISH_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw)
      if (!parsed?.alertId) {
        sessionStorage.removeItem(PENDING_FINISH_KEY)
        return
      }
      const alert = await getAlert(parsed.alertId).catch(() => undefined)
      if (alert === null) {
        sessionStorage.removeItem(PENDING_FINISH_KEY)
        pendingFinish.value = null
      }
    } catch {
      sessionStorage.removeItem(PENDING_FINISH_KEY)
    }
  }

  function abortActiveForAuthLoss() {
    const activeId = session.value?.sessionId ?? pendingFinish.value?.sessionId ?? null
    stopTrackingHook?.()
    clearPendingTracksForSession(activeId)
    clearAllPendingTracks(null)
    clearLiveState()
    pendingFinish.value = null
  }

  function handleAlertReleased(releasedId) {
    const numericId = Number(releasedId)
    if (!Number.isFinite(numericId)) return
    const nextReleased = new Set(releasedAlertIds.value)
    nextReleased.add(numericId)
    releasedAlertIds.value = nextReleased

    const activeMatches = Number(session.value?.alertId) === numericId
    const finishMatches = Number(pendingFinish.value?.alertId) === numericId
    if (activeMatches || finishMatches) {
      const targetSessionId = session.value?.sessionId ?? pendingFinish.value?.sessionId
      stopTrackingHook?.()
      clearPendingTracksForSession(targetSessionId)
      if (activeMatches) {
        clearLiveState()
      }
      if (finishMatches) {
        pendingFinish.value = null
      }
    }
  }

  function reset() {
    stopTrackingHook?.()
    clearLiveState()
    pendingFinish.value = null
    lastFinishedSummary.value = null
    releasedAlertIds.value = new Set()
  }

  return {
    alertId,
    session,
    alertSummary,
    segments,
    currentCoords,
    poorAccuracy,
    lastAccuracyM,
    signalIssue,
    pendingFinish,
    lastFinishedSummary,
    releasedAlertIds,
    isSearching,
    registerStopTrackingHook,
    start,
    applyServerSession,
    applyBatchUpdate,
    updateLivePosition,
    setSignalIssue,
    restoreActiveSession,
    finish,
    abortActiveForAuthLoss,
    handleAlertReleased,
    reset,
  }
})
