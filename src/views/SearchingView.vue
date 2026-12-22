<script setup>
import { ref, shallowRef, markRaw, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getAlert } from '@/api/alerts'
import { getAlertDensity } from '@/api/density'
import { useSearchStore } from '@/stores/search'
import { useUserStore } from '@/stores/user'
import { useSearchTracker } from '@/composables/useSearchTracker'
import { useRealtime } from '@/composables/useRealtime'
import { personLabel } from '@/utils/format'
import KakaoMap from '@/components/common/KakaoMap.vue'
import SearchPathLayer from '@/components/search/SearchPathLayer.vue'
import DensityLayer from '@/components/search/DensityLayer.vue'
import AlertReport112Actions from '@/components/alert/AlertReport112Actions.vue'
import AppButton from '@/components/common/AppButton.vue'
import AppTag from '@/components/common/AppTag.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import StatePanel from '@/components/common/StatePanel.vue'

const route = useRoute()
const router = useRouter()
const user = useUserStore()
const search = useSearchStore()
const tracker = useSearchTracker()

const loading = ref(true)
const releasedNotice = ref(false)
const endedNotice = ref(false)
const syncError = ref('')
const otherActiveAlertId = ref(null)
const finishing = ref(false)
const finishError = ref('')
const densityCells = ref([])
// 카카오 지도 객체를 반응형 프록시로 감싸면 SDK 내부 쓰기가 감시를 다시 깨운다. 얕게 두고 원본으로 넘긴다
const mapCtx = shallowRef({ map: null, kakao: null })

function onMapReady(ctx) {
  mapCtx.value = {
    map: ctx?.map ? markRaw(ctx.map) : null,
    kakao: ctx?.kakao ? markRaw(ctx.kakao) : null,
  }
}

const signalNotice = computed(() => {
  if (!search.signalIssue) return ''
  if (search.signalIssue.reason === 'DENIED') {
    return '위치 권한이 꺼져 경로를 기록하지 못하고 있습니다. 브라우저 설정에서 위치를 다시 허용해 주세요.'
  }
  return 'GPS 신호를 받지 못하고 있습니다. 신호가 돌아오면 기록을 이어 갑니다.'
})

const nowMs = ref(Date.now())
let tickId = null

const targetAlertId = computed(() => Number(route.params.id))

const actionAlert = computed(() =>
  search.alertSummary
    ? search.alertSummary
    : { alertId: targetAlertId.value, isTest: true, sourceLabel: '' },
)

const matchingPendingFinish = computed(() => {
  const pf = search.pendingFinish
  if (!pf || Number(pf.alertId) !== targetAlertId.value) return null
  return pf
})

const elapsedLabel = computed(() => {
  const startedAt = search.session?.startedAt
  if (!startedAt) return '00:00'
  const sec = Math.max(0, Math.floor((nowMs.value - new Date(startedAt).getTime()) / 1000))
  const m = String(Math.floor(sec / 60)).padStart(2, '0')
  const s = String(sec % 60).padStart(2, '0')
  return `${m}:${s}`
})

const distanceValue = computed(() => {
  const m = Number(search.session?.distanceM ?? 0)
  if (m >= 1000) return { num: (m / 1000).toFixed(2), unit: 'km' }
  return { num: String(m), unit: 'm' }
})

const headerTitle = computed(() => {
  if (search.alertSummary) {
    return `${personLabel(search.alertSummary.missingPerson)} 수색 중`
  }
  return `경보 #${targetAlertId.value} 수색 중`
})

const mapCenter = computed(() => {
  if (search.currentCoords) return search.currentCoords
  const lastSeg = search.segments[search.segments.length - 1]
  const lastPt = lastSeg?.[lastSeg.length - 1]
  if (lastPt) return { lat: lastPt.lat, lng: lastPt.lng }
  if (search.alertSummary?.lastSeenLat != null && search.alertSummary?.lastSeenLng != null) {
    return { lat: search.alertSummary.lastSeenLat, lng: search.alertSummary.lastSeenLng }
  }
  return { lat: 37.5006, lng: 127.0364 }
})

const mapMarkers = computed(() => {
  const list = []
  if (search.alertSummary?.lastSeenLat != null && search.alertSummary?.lastSeenLng != null) {
    list.push({
      lat: search.alertSummary.lastSeenLat,
      lng: search.alertSummary.lastSeenLng,
      type: 'alert',
    })
  }
  if (search.currentCoords) {
    list.push({ ...search.currentCoords, type: 'me' })
  }
  return list
})

const svgSegments = computed(() => {
  const pts = search.segments.flat()
  if (!pts.length) return []
  const lats = pts.map((p) => p.lat)
  const lngs = pts.map((p) => p.lng)
  const minLat = Math.min(...lats)
  const maxLat = Math.max(...lats)
  const minLng = Math.min(...lngs)
  const maxLng = Math.max(...lngs)
  const spanLat = Math.max(maxLat - minLat, 0.0008)
  const spanLng = Math.max(maxLng - minLng, 0.0008)
  return search.segments.map((seg) =>
    seg
      .map((p) => {
        const x = 32 + ((p.lng - minLng) / spanLng) * 236
        const y = 188 - ((p.lat - minLat) / spanLat) * 156
        return `${x.toFixed(1)},${y.toFixed(1)}`
      })
      .join(' '),
  )
})

async function fetchDensity(alertId) {
  try {
    const res = await getAlertDensity(alertId, { suppressToast: true })
    if (!res) {
      handleAlertReleasedLocally(alertId)
      return
    }
    if (Number(alertId) === targetAlertId.value) {
      densityCells.value = Array.isArray(res.cells) ? res.cells : []
    }
  } catch (err) {
    if (err?.status === 404 || err?.code === 'ALERT_NOT_FOUND') {
      handleAlertReleasedLocally(alertId)
    }
  }
}

function handleAlertReleasedLocally(alertId) {
  search.handleAlertReleased(alertId)
  if (Number(alertId) === targetAlertId.value) {
    densityCells.value = []
    releasedNotice.value = true
    finishError.value = ''
    realtime.stop()
  }
}

const realtime = useRealtime({
  mode: 'public',
  alertId: targetAlertId,
  onEvent(msg) {
    if (!msg) return
    if (msg.type === 'DENSITY_UPDATED' && Number(msg.alertId) === targetAlertId.value) {
      densityCells.value = Array.isArray(msg.cells) ? msg.cells : []
    }
    if (msg.type === 'ALERT_RELEASED') {
      handleAlertReleasedLocally(msg.alertId)
    }
  },
  async onResync() {
    const alertId = targetAlertId.value
    try {
      const latest = await getAlert(alertId)
      if (!latest || latest.status !== 'ACTIVE') {
        handleAlertReleasedLocally(alertId)
        return
      }
      await fetchDensity(alertId)
    } catch {
      // 일시 통신 오류는 다음 폴링에서 재시도한다
    }
  },
})

async function runFinishRequest(sessionId, alertId, points) {
  finishing.value = true
  finishError.value = ''
  try {
    const res = await tracker.submitFinish(sessionId, points)
    if (search.releasedAlertIds.has(alertId)) {
      handleAlertReleasedLocally(alertId)
      return
    }
    realtime.stop()
    search.completeFinish(sessionId, res)
    await router.replace({ name: 'status', query: { alertId: String(alertId) } })
  } catch (err) {
    if (err?.code === 'ABORTED') {
      if (search.releasedAlertIds.has(alertId)) {
        releasedNotice.value = true
      }
      return
    }
    if (err?.code === 'ALERT_RELEASED' || err?.code === 'ALERT_NOT_FOUND') {
      handleAlertReleasedLocally(alertId)
      return
    }
    if (err?.code === 'SESSION_ENDED') {
      realtime.stop()
      search.completeFinish(sessionId, null)
      endedNotice.value = true
      return
    }
    const nextPoints = Array.isArray(err?.remainingPoints) ? err.remainingPoints : points
    search.setPendingFinish({ sessionId, alertId, points: nextPoints })
    finishError.value = err?.message || '연결 상태가 좋지 않아 기록을 저장하지 못했습니다.'
  } finally {
    finishing.value = false
  }
}

async function handleFinish() {
  if (finishing.value || !search.session) return
  const sessionId = Number(search.session.sessionId)
  const alertId = targetAlertId.value
  const remainingPoints = tracker.drainForFinish(sessionId)
  realtime.stop()
  densityCells.value = []
  search.clearLiveState()
  search.setPendingFinish({ sessionId, alertId, points: remainingPoints })
  await runFinishRequest(sessionId, alertId, remainingPoints)
}

async function handleRetryFinish() {
  if (finishing.value || !matchingPendingFinish.value) return
  const { sessionId, alertId, points } = matchingPendingFinish.value
  if (search.releasedAlertIds.has(Number(alertId))) {
    handleAlertReleasedLocally(alertId)
    return
  }
  await runFinishRequest(sessionId, alertId, points)
}

async function syncSearchingView() {
  realtime.stop()
  loading.value = true
  releasedNotice.value = false
  endedNotice.value = false
  syncError.value = ''
  otherActiveAlertId.value = null
  finishError.value = ''
  densityCells.value = []
  const alertId = targetAlertId.value
  try {
    await user.restoreAuth()
    if (search.releasedAlertIds.has(alertId)) {
      handleAlertReleasedLocally(alertId)
      return
    }

    let alert = null
    let alertFetchFailed = false
    if (!user.isAuthenticated && user.authPendingOffline) {
      alertFetchFailed = true
      syncError.value = '통신이 돌아오면 자동으로 다시 동기화합니다.'
    } else {
      try {
        alert = await getAlert(alertId)
      } catch (err) {
        alertFetchFailed = true
        syncError.value = err?.message || '경보 상태를 확인하지 못했습니다.'
      }
    }

    if (search.releasedAlertIds.has(alertId)) {
      handleAlertReleasedLocally(alertId)
      return
    }

    if (!alertFetchFailed && (!alert || alert.status !== 'ACTIVE')) {
      handleAlertReleasedLocally(alertId)
      return
    }

    const hydratedPending = await search.cleanupStalePendingFinish()
    if (search.releasedAlertIds.has(alertId)) {
      handleAlertReleasedLocally(alertId)
      return
    }
    const pendingForThis =
      hydratedPending && Number(hydratedPending.alertId) === alertId
        ? hydratedPending
        : matchingPendingFinish.value
    if (pendingForThis) {
      await tracker.stop()
      search.clearLiveState()
      search.setPendingFinish(pendingForThis)
      return
    }

    if (alertFetchFailed) {
      return
    }

    const active = await search.restoreActiveSession()
    if (search.releasedAlertIds.has(alertId)) {
      handleAlertReleasedLocally(alertId)
      return
    }
    if (!active) {
      if (matchingPendingFinish.value) {
        return
      }
      await router.replace({ name: 'alert-detail', params: { id: alertId } })
      return
    }

    if (Number(active.alertId) !== alertId) {
      otherActiveAlertId.value = Number(active.alertId)
      return
    }

    search.applyServerSession(active, alert)
    await tracker.ensureTracking(active, alert)
    await fetchDensity(alertId)
    if (!releasedNotice.value) {
      realtime.start()
    }
  } catch (err) {
    syncError.value = err?.message || '수색 정보를 불러오지 못했습니다.'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  tickId = setInterval(() => {
    nowMs.value = Date.now()
  }, 1000)
  syncSearchingView()
})

watch(() => route.params.id, syncSearchingView)
watch(
  () => user.isAuthenticated,
  (authed) => {
    if (authed && !loading.value && (!search.session || syncError.value)) {
      syncSearchingView()
    }
  },
)
watch(
  () => search.releasedAlertIds,
  (releasedSet) => {
    if (!loading.value && releasedSet?.has(targetAlertId.value)) {
      densityCells.value = []
      releasedNotice.value = true
      finishError.value = ''
      realtime.stop()
    }
  },
)
watch(
  () => search.isSearching,
  (active) => {
    if (!active && !loading.value && search.releasedAlertIds.has(targetAlertId.value)) {
      releasedNotice.value = true
      realtime.stop()
    }
  },
)

onBeforeUnmount(() => {
  if (tickId !== null) clearInterval(tickId)
  realtime.stop()
})
</script>

<template>
  <StatePanel v-if="loading" variant="loading" title="수색 세션을 불러오는 중…" />

  <StatePanel
    v-else-if="releasedNotice"
    variant="notice"
    heading-tag="h1"
    title="해당 경보가 종료되었습니다"
    description="경보가 해제되어 수색과 위치 기록을 즉시 멈추고 임시 데이터를 비웠습니다."
  >
    <AppButton variant="on" @click="router.replace({ name: 'home' })">
      홈으로 돌아가기
    </AppButton>
  </StatePanel>

  <StatePanel
    v-else-if="endedNotice"
    variant="notice"
    heading-tag="h1"
    title="이미 종료된 수색입니다"
    description="수색 현황에서 전체 진행 상황을 확인할 수 있습니다."
  >
    <AppButton variant="on" @click="router.replace({ name: 'status', query: { alertId: String(targetAlertId) } })">
      수색 현황으로 이동
    </AppButton>
  </StatePanel>

  <StatePanel
    v-else-if="finishing"
    variant="loading"
    heading-tag="h1"
    title="수색 기록을 저장하는 중…"
    description="위치 기록을 멈추고 서버에 마지막 기록을 반영하고 있습니다."
  />

  <StatePanel
    v-else-if="matchingPendingFinish"
    variant="error"
    heading-tag="h1"
    title="수색 기록을 저장하지 못했어요"
    :description="
      finishError ||
      '위치 수집은 이미 멈췄습니다. 네트워크 연결이 돌아오면 다시 저장해 주세요.'
    "
  >
    <AppButton variant="on" :disabled="finishing" @click="handleRetryFinish">
      다시 저장
    </AppButton>
    <AppButton variant="ghost" @click="router.replace({ name: 'status' })">
      수색 현황 보기
    </AppButton>
  </StatePanel>

  <StatePanel
    v-else-if="otherActiveAlertId != null"
    variant="notice"
    heading-tag="h1"
    title="이미 다른 경보를 수색 중입니다"
    description="동시에 한 경보만 수색할 수 있습니다. 진행 중인 수색 화면으로 이동해 주세요."
  >
    <AppButton
      variant="on"
      @click="router.replace({ name: 'searching', params: { id: otherActiveAlertId } })"
    >
      진행 중인 수색(#{{ otherActiveAlertId }})으로 이동
    </AppButton>
  </StatePanel>

  <StatePanel
    v-else-if="syncError"
    variant="error"
    heading-tag="h1"
    title="수색 정보를 불러오지 못했어요"
    :description="syncError"
  >
    <AppButton variant="on" @click="syncSearchingView">다시 시도</AppButton>
    <AppButton variant="ghost" @click="router.replace({ name: 'home' })">
      홈으로 돌아가기
    </AppButton>
  </StatePanel>

  <template v-else-if="search.session">
    <PageHeader
      :title="headerTitle"
      :subtitle="search.alertSummary?.lastSeenAddr || '현장 주변 수색 진행 중'"
    >
      <template #right>
        <AppTag v-if="search.signalIssue">
          {{ search.signalIssue.reason === 'DENIED' ? '위치 꺼짐' : '신호 확인 중' }}
        </AppTag>
        <AppTag v-else tone="ok">기록 중</AppTag>
      </template>
    </PageHeader>

    <div class="stats">
      <div>
        <div class="big">{{ elapsedLabel }}</div>
        <p class="sub">경과 시간</p>
      </div>
      <div>
        <div class="big">{{ distanceValue.num }}<small>{{ distanceValue.unit }}</small></div>
        <p class="sub">이동 거리</p>
      </div>
    </div>

    <p v-if="signalNotice" class="warn" role="status">{{ signalNotice }}</p>
    <p v-else-if="search.poorAccuracy" class="warn" role="status">
      GPS 오차가 50m를 넘어 정확도 회복 전까지 경로 기록에서 제외됩니다.
    </p>

    <KakaoMap
      :center="mapCenter"
      :level="4"
      :height="260"
      :markers="mapMarkers"
      :label="`유효 구간 ${search.segments.length}개, 기록 ${search.session.validPointCount}점`"
      @ready="onMapReady"
    >
      <template #layers>
        <DensityLayer
          :map="mapCtx.map"
          :kakao="mapCtx.kakao"
          :cells="densityCells"
          :show-legend="true"
        />
        <SearchPathLayer :map="mapCtx.map" :kakao="mapCtx.kakao" :segments="search.segments" />
      </template>
      <svg viewBox="0 0 300 220" aria-hidden="true">
        <polyline
          v-for="(pts, idx) in svgSegments"
          :key="idx"
          :points="pts"
          fill="none"
          stroke="var(--me)"
          stroke-width="4"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <circle cx="150" cy="110" r="6" fill="var(--me)" />
      </svg>
    </KakaoMap>

    <div data-slot="report-112-actions" class="mt">
      <AlertReport112Actions :alert="actionAlert" />
    </div>

    <AppButton variant="ghost" class="finish-btn" :disabled="finishing" @click="handleFinish">
      수색 종료
    </AppButton>
  </template>
</template>

<style scoped>
.stats {
  display: flex;
  flex-wrap: wrap;
  gap: 16px 24px;
  margin: 4px 0 12px;
}
.stats small {
  font-size: 18px;
}
.warn {
  margin: 0 0 10px;
  padding: 8px 12px;
  border-radius: var(--radius);
  background: var(--gobg);
  color: var(--go);
  font-size: 13px;
  font-weight: 600;
}
.finish-btn {
  border: 1px solid var(--line);
}
</style>
