import { ref, shallowRef, computed } from 'vue'
import { defineStore } from 'pinia'
import { getActiveSearch } from '@/api/searches'
import { getAlert } from '@/api/alerts'

const PENDING_TRACKS_PREFIX = 'ondongne.pendingTracks.'
const PENDING_FINISH_KEY = 'ondongne.pendingFinish'

function readPendingFinishStorage() {
  try {
    const raw = sessionStorage.getItem(PENDING_FINISH_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || parsed.sessionId == null || parsed.alertId == null) return null
    return {
      sessionId: Number(parsed.sessionId),
      alertId: Number(parsed.alertId),
      points: Array.isArray(parsed.points) ? parsed.points : [],
      savedAt: parsed.savedAt ?? new Date().toISOString(),
    }
  } catch {
    return null
  }
}

function writePendingFinishStorage(data) {
  try {
    if (!data) {
      sessionStorage.removeItem(PENDING_FINISH_KEY)
    } else {
      sessionStorage.setItem(PENDING_FINISH_KEY, JSON.stringify(data))
    }
  } catch {
    // ignore storage quota errors
  }
}

// 현재 수색 세션, 이동 구간, 종료 재시도 상태, 해제 차단 목록, 추적 중단 훅 관리
export const useSearchStore = defineStore('search', () => {
  const alertId = ref(1)
  const session = ref(null)
  const alertSummary = ref(null)
  const segments = ref([])
  // 본인 길 { lines, loose }. 서버가 길에 맞추지 못하면 null이고 화면은 segments를 그린다 (008)
  const myRoad = shallowRef(null)
  const currentCoords = ref(null)
  const poorAccuracy = ref(false)
  const lastAccuracyM = ref(null)
  const signalIssue = ref(null)
  const pendingFinish = ref(readPendingFinishStorage())
  const lastFinishedSummary = ref(null)
  const releasedAlertIds = ref(new Set())
  let stopTrackingHook = null

  const isSearching = computed(() => session.value !== null)

  function registerStopTrackingHook(fn) {
    stopTrackingHook = fn ?? null
  }

  function start(nextSession, summary = null) {
    if (!nextSession) return
    const nextAlertId = Number(nextSession.alertId)
    if (Number.isFinite(nextAlertId) && releasedAlertIds.value.has(nextAlertId)) {
      return
    }
    session.value = nextSession
    segments.value = Array.isArray(nextSession?.segments) ? nextSession.segments : []
    myRoad.value = nextSession.myRoad ?? null
    if (nextSession?.alertId != null) {
      alertId.value = nextAlertId
    }
    if (summary) {
      alertSummary.value = summary
    }
  }

  function applyServerSession(nextSession, summary = null) {
    if (!nextSession) {
      session.value = null
      segments.value = []
      myRoad.value = null
      return
    }
    const nextAlertId = Number(nextSession.alertId)
    if (Number.isFinite(nextAlertId) && releasedAlertIds.value.has(nextAlertId)) {
      return
    }
    session.value = nextSession
    segments.value = Array.isArray(nextSession.segments) ? nextSession.segments : segments.value
    myRoad.value = nextSession.myRoad ?? null
    if (nextSession.alertId != null) {
      alertId.value = nextAlertId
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
    myRoad.value = batchRes.myRoad ?? null
  }

  function updateLivePosition(point) {
    if (!point) return
    currentCoords.value = { lat: point.lat, lng: point.lng }
    lastAccuracyM.value = point.accuracyM ?? null
    poorAccuracy.value = typeof point.accuracyM === 'number' && point.accuracyM > 50
    signalIssue.value = null
  }

  // 위치 감시 오류(DENIED, UNAVAILABLE 등). 새 위치가 들어오면 updateLivePosition이 비운다
  function setSignalIssue(issue) {
    signalIssue.value = issue ? { reason: issue.reason, message: issue.message } : null
  }

  // 화면에 남은 세션, 경로, 마지막 좌표를 비운다 (헌법 III)
  function clearLiveState() {
    session.value = null
    alertSummary.value = null
    segments.value = []
    myRoad.value = null
    currentCoords.value = null
    poorAccuracy.value = false
    lastAccuracyM.value = null
    signalIssue.value = null
  }

  function setPendingFinish(data) {
    if (!data) {
      clearPendingFinish()
      return
    }
    const payload = {
      sessionId: Number(data.sessionId),
      alertId: Number(data.alertId),
      points: Array.isArray(data.points) ? data.points : [],
      savedAt: data.savedAt ?? new Date().toISOString(),
    }
    pendingFinish.value = payload
    writePendingFinishStorage(payload)
  }

  function clearPendingFinish() {
    pendingFinish.value = null
    writePendingFinishStorage(null)
  }

  function completeFinish(sessionId, summary) {
    clearPendingTracksForSession(sessionId)
    clearPendingFinish()
    clearLiveState()
    lastFinishedSummary.value = summary ?? null
  }

  function finish() {
    const sessionId = session.value?.sessionId ?? null
    stopTrackingHook?.()
    clearPendingTracksForSession(sessionId)
    clearPendingFinish()
    clearLiveState()
  }

  function clearPendingTracksForSession(sessionId) {
    try {
      if (sessionId != null) {
        sessionStorage.removeItem(`${PENDING_TRACKS_PREFIX}${sessionId}`)
        const storedFinish = readPendingFinishStorage()
        if (storedFinish && storedFinish.sessionId === Number(sessionId)) {
          sessionStorage.removeItem(PENDING_FINISH_KEY)
        }
      } else {
        sessionStorage.removeItem(PENDING_FINISH_KEY)
      }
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
        // 서버에 진행 중 수색이 없으면 단말에서 돌던 위치 감시, 전송 타이머, Wake Lock도 멈춘다
        stopTrackingHook?.()
        clearLiveState()
        clearAllPendingTracks(null)
        await cleanupStalePendingFinish()
        return null
      }
      const activeAlertId = Number(active.alertId)
      if (releasedAlertIds.value.has(activeAlertId)) {
        handleAlertReleased(activeAlertId)
        return null
      }
      const storedFinish = pendingFinish.value ?? readPendingFinishStorage()
      if (
        storedFinish &&
        (Number(storedFinish.sessionId) === Number(active.sessionId) ||
          Number(storedFinish.alertId) === activeAlertId)
      ) {
        stopTrackingHook?.()
        clearLiveState()
        await cleanupStalePendingFinish()
        return null
      }
      clearAllPendingTracks(active.sessionId)
      applyServerSession(active)
      if (!alertSummary.value || Number(alertSummary.value.alertId) !== activeAlertId) {
        let alert
        try {
          alert = await getAlert(activeAlertId)
        } catch {
          // 일시 통신 오류일 때는 세션을 유지하고 다음 요청에서 다시 확인한다
          return releasedAlertIds.value.has(activeAlertId) ? null : session.value
        }
        if (releasedAlertIds.value.has(activeAlertId)) {
          return null
        }
        if (!alert || alert.status !== 'ACTIVE') {
          handleAlertReleased(activeAlertId)
          return null
        }
        alertSummary.value = alert
      }
      return releasedAlertIds.value.has(activeAlertId) ? null : active
    } catch {
      return session.value
    }
  }

  async function cleanupStalePendingFinish() {
    const parsed = readPendingFinishStorage()
    if (!parsed) {
      pendingFinish.value = null
      return null
    }
    if (releasedAlertIds.value.has(parsed.alertId)) {
      clearPendingTracksForSession(parsed.sessionId)
      clearPendingFinish()
      return null
    }
    try {
      const alert = await getAlert(parsed.alertId)
      if (!alert || alert.status !== 'ACTIVE') {
        clearPendingTracksForSession(parsed.sessionId)
        clearPendingFinish()
        return null
      }
      pendingFinish.value = parsed
      return parsed
    } catch {
      // 통신 오류 시에는 오프라인 재저장을 위해 보관 상태를 유지한다
      pendingFinish.value = parsed
      return parsed
    }
  }

  function abortActiveForAuthLoss() {
    const storedFinish = readPendingFinishStorage()
    const activeId = session.value?.sessionId ?? pendingFinish.value?.sessionId ?? storedFinish?.sessionId ?? null
    stopTrackingHook?.()
    clearPendingTracksForSession(activeId)
    clearAllPendingTracks(null)
    clearPendingFinish()
    clearLiveState()
  }

  function handleAlertReleased(releasedId) {
    const numericId = Number(releasedId)
    if (!Number.isFinite(numericId)) return
    const nextReleased = new Set(releasedAlertIds.value)
    nextReleased.add(numericId)
    releasedAlertIds.value = nextReleased

    const storedFinish = readPendingFinishStorage()
    const activeMatches = Number(session.value?.alertId) === numericId
    const finishMatches =
      Number(pendingFinish.value?.alertId) === numericId || Number(storedFinish?.alertId) === numericId

    if (activeMatches || finishMatches) {
      const targetSessionId =
        session.value?.sessionId ?? pendingFinish.value?.sessionId ?? storedFinish?.sessionId
      stopTrackingHook?.()
      clearPendingTracksForSession(targetSessionId)
      if (activeMatches) {
        clearLiveState()
      }
      if (finishMatches) {
        clearPendingFinish()
      }
    }
  }

  function reset() {
    stopTrackingHook?.()
    clearPendingFinish()
    clearLiveState()
    lastFinishedSummary.value = null
    releasedAlertIds.value = new Set()
  }

  return {
    alertId,
    session,
    alertSummary,
    segments,
    myRoad,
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
    clearLiveState,
    setPendingFinish,
    clearPendingFinish,
    completeFinish,
    cleanupStalePendingFinish,
    restoreActiveSession,
    finish,
    abortActiveForAuthLoss,
    handleAlertReleased,
    reset,
  }
})
