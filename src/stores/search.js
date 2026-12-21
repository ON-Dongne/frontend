import { ref, computed } from 'vue'
import { defineStore } from 'pinia'

// 현재 수색 세션, 해제 차단 목록, 추적 중단 훅 관리
export const useSearchStore = defineStore('search', () => {
  const alertId = ref(1)
  const session = ref(null)
  const alertSummary = ref(null)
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
    if (nextSession?.alertId != null) {
      alertId.value = Number(nextSession.alertId)
    }
    if (summary) {
      alertSummary.value = summary
    }
  }

  function finish() {
    stopTrackingHook?.()
    session.value = null
    alertSummary.value = null
  }

  function clearPendingTracksForSession(sessionId) {
    try {
      if (sessionId != null) {
        sessionStorage.removeItem(`ondongne.pendingTracks.${sessionId}`)
      }
      sessionStorage.removeItem('ondongne.pendingFinish')
    } catch {
      // ignore
    }
  }

  function abortActiveForAuthLoss() {
    const activeId = session.value?.sessionId ?? pendingFinish.value?.sessionId ?? null
    stopTrackingHook?.()
    clearPendingTracksForSession(activeId)
    session.value = null
    alertSummary.value = null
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
        session.value = null
        alertSummary.value = null
      }
      if (finishMatches) {
        pendingFinish.value = null
      }
    }
  }

  function reset() {
    stopTrackingHook?.()
    session.value = null
    alertSummary.value = null
    pendingFinish.value = null
    lastFinishedSummary.value = null
    releasedAlertIds.value = new Set()
  }

  return {
    alertId,
    session,
    alertSummary,
    pendingFinish,
    lastFinishedSummary,
    releasedAlertIds,
    isSearching,
    registerStopTrackingHook,
    start,
    finish,
    abortActiveForAuthLoss,
    handleAlertReleased,
    reset,
  }
})
