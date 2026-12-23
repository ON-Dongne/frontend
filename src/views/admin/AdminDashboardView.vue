<script setup>
// 관제 현황. 경보 하나를 고르면 지도, 지금 단계, 찾는 이웃, 제보를 한 화면에서 본다. 해제하면 오른쪽이 삭제 영수증으로
// 바뀐다. 그 밖의 관리 기능은 운영 도구(AdminToolsView)에 있다
import { ref, shallowRef, markRaw, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import {
  getAdminAlertReports,
  getAdminAlertList,
  getAdminDashboard,
  getAdminMetricsOrMock,
} from '@/api/admin'
import { useRealtime } from '@/composables/useRealtime'
import { useRoadFootprints } from '@/composables/useRoadFootprints'
import { useSearchStore } from '@/stores/search'
import { useToastStore } from '@/stores/toast'
import { personLabel } from '@/utils/format'
import DensityLayer from '@/components/search/DensityLayer.vue'
import DensityLegend from '@/components/search/DensityLegend.vue'
import MapAttribution from '@/components/search/MapAttribution.vue'
import RoadFootprintLayer from '@/components/search/RoadFootprintLayer.vue'
import AdminReportFeed from '@/components/admin/AdminReportFeed.vue'
import KpiRow from '@/components/admin/KpiRow.vue'
import PushCounts from '@/components/admin/PushCounts.vue'
import SkeletonBar from '@/components/skeleton/SkeletonBar.vue'
import TestBadge from '@/components/alert/TestBadge.vue'
import AdminAlertMap from '@/components/admin/AdminAlertMap.vue'
import ControlStages from '@/components/admin/ControlStages.vue'
import ReleaseButton from '@/components/admin/ReleaseButton.vue'
import ReleaseReceipt from '@/components/admin/ReleaseReceipt.vue'

// 003 S-08: KPI·동기화 상태·경보 목록을 30초마다 다시 불러온다(research 7절). 제보·밀집도 실시간은 004 연결이 맡는다
const REFRESH_MS = 30000
const START = { lat: 37.5006, lng: 127.0364 }

const route = useRoute()
const search = useSearchStore()
const toast = useToastStore()

const alerts = ref([])
const selectedAlertId = ref(route.query.alert ? Number(route.query.alert) : null)
// 005 방금 해제한 경보 { alertId, isTest, releases, cleared }. 있는 동안에는 다른 경보로 저절로 넘어가지 않는다
const receipt = ref(null)
const metrics = ref({ activeSearchers: 0, unhandledReports: 0, isMock: false })
const dashboard = ref(null)
let refreshTimer = null
const reports = ref([])
const reportsLoading = ref(false)
// 처음 불러오는 동안 '없습니다'나 '불러오지 못했습니다'를 먼저 보이지 않게 한다
const alertsLoaded = ref(false)
// 목록을 못 불러온 것과 경보가 없는 것을 나눈다. 실패하면 보던 목록을 그대로 둔다 (003 FR-021a)
const alertsFailed = ref(false)
const dashboardLoaded = ref(false)
const selectedReportId = ref(null)

const mapCtx = shallowRef({ map: null, kakao: null })
const realtimeAuthBlocked = ref(false)

const selectedAlert = computed(
  () => alerts.value.find((a) => Number(a.alertId) === Number(selectedAlertId.value)) ?? null,
)

// 008: 고른 경보의 길만 그린다
const footprints = useRoadFootprints({ alert: selectedAlert })
const { mode, roadStatus, cells, lines, offRoadCells, pieces, attribution } = footprints
const NEAR_M = 200
const near = computed(() => {
  const a = selectedAlert.value
  if (!a || a.coordPrecision !== 'EXACT' || a.lastSeenLat == null) return null
  return { lat: a.lastSeenLat, lng: a.lastSeenLng, radiusM: NEAR_M }
})

const isSelectedTest = computed(() =>
  Boolean(selectedAlert.value?.isTest || selectedAlert.value?.source === 'TEST'),
)

// 1 발령, 2 이웃이 찾는 중, 3 제보, 4 해제하고 삭제
const stage = computed(() => {
  if (receipt.value) return 4
  if (reports.value.length) return 3
  const walked = lines.value.length + cells.value.length + offRoadCells.value.length > 0
  return metrics.value.activeSearchers > 0 || walked ? 2 : 1
})

// 창 높이에 맞춰 지도와 범례가 한 화면에 들어오게 한다
const mapHeight =
  window.innerWidth < 1000 ? 360 : Math.min(620, Math.max(420, window.innerHeight - 380))

const mapCenter = computed(() => {
  const pickedReport = reports.value.find(
    (r) => Number(r.reportId) === Number(selectedReportId.value),
  )
  if (pickedReport?.lat != null && pickedReport?.lng != null) {
    return { lat: pickedReport.lat, lng: pickedReport.lng }
  }
  if (selectedAlert.value?.lastSeenLat != null && selectedAlert.value?.lastSeenLng != null) {
    return { lat: selectedAlert.value.lastSeenLat, lng: selectedAlert.value.lastSeenLng }
  }
  return START
})

// 경보 핀은 AdminAlertMap이 그리고, 여기서는 선택 경보의 제보 핀만 넘긴다
const mapMarkers = computed(() => {
  const list = []
  for (const r of reports.value) {
    if (r.lat == null || r.lng == null) continue
    const fresh = r.status === 'UNHANDLED'
    list.push({
      lat: r.lat,
      lng: r.lng,
      type: 'seen',
      alertId: r.reportId,
      label: `${fresh ? '새 제보' : '제보'} #${r.reportId}`,
      ...(fresh && { caption: '새 제보' }),
    })
  }
  return list
})

function onMapReady(ctx) {
  mapCtx.value = {
    map: ctx?.map ? markRaw(ctx.map) : null,
    kakao: ctx?.kakao ? markRaw(ctx.kakao) : null,
  }
}

async function loadMetrics(alertId = selectedAlertId.value) {
  try {
    const res = await getAdminMetricsOrMock(alertId)
    if (res) {
      metrics.value = {
        activeSearchers: res.activeSearchers ?? 0,
        unhandledReports: res.unhandledReports ?? 0,
        isMock: Boolean(res.isMock),
      }
    }
  } catch {
    // 기존 수치 유지
  }
}

async function loadAlertReports(alertId) {
  if (alertId == null) {
    reports.value = []
    return
  }
  reportsLoading.value = true
  try {
    const res = await getAdminAlertReports(alertId, { suppressToast: true })
    if (Number(alertId) !== Number(selectedAlertId.value)) return
    reports.value = Array.isArray(res?.reports) ? res.reports : []
    if (typeof res?.unhandledCount === 'number') {
      metrics.value = {
        ...metrics.value,
        unhandledReports: res.unhandledCount,
      }
    }
  } catch {
    if (Number(alertId) === Number(selectedAlertId.value)) {
      reports.value = []
    }
  } finally {
    if (Number(alertId) === Number(selectedAlertId.value)) {
      reportsLoading.value = false
    }
  }
}

async function loadDashboard() {
  try {
    dashboard.value = await getAdminDashboard({ suppressToast: true })
  } catch {
    // 기존 값 유지
  } finally {
    dashboardLoaded.value = true
  }
}

// 해제된 경보는 늦게 온 목록이나 남겨 둔 목록에 있어도 다시 보이지 않는다
const withoutReleased = (list) =>
  list.filter((a) => !search.releasedAlertIds.has(Number(a.alertId)))

async function loadAlerts() {
  try {
    const list = (await getAdminAlertList(null, { suppressToast: true })) ?? []
    alerts.value = withoutReleased(list)
    alertsFailed.value = false
  } catch {
    alertsFailed.value = true
  } finally {
    alertsLoaded.value = true
  }
  if (receipt.value) return
  // 첫 조회가 실패했으면 주소로 받은 경보를 고른 채로 다음 조회를 기다린다
  if (alertsFailed.value && !alerts.value.length) return
  if (!alerts.value.some((a) => Number(a.alertId) === Number(selectedAlertId.value))) {
    selectedAlertId.value = alerts.value[0]?.alertId ?? null
  }
}

async function resyncAll() {
  const prevId = selectedAlertId.value
  await Promise.all([loadAlerts(), loadDashboard()])
  if (selectedAlertId.value !== prevId) {
    // watch(selectedAlertId)가 지표, 제보, 밀집도 재조회를 1회 수행하므로 중복 요청을 피한다
    return
  }
  await Promise.all([
    loadMetrics(selectedAlertId.value),
    loadAlertReports(selectedAlertId.value),
    footprints.reload(),
  ])
}

const {
  connected: realtimeConnected,
  start: startRealtime,
  stop: stopRealtime,
} = useRealtime({
  mode: 'admin',
  onTerminalClose(code) {
    if (code === 4401 || code === 4403) {
      realtimeAuthBlocked.value = true
      toast.show(
        code === 4403
          ? '관리자 권한이 없어 실시간 관제 연결이 종료되었습니다.'
          : '인증이 만료되어 실시간 관제 연결이 종료되었습니다. 다시 로그인해 주세요.',
        'error',
      )
    }
  },
  onEvent(msg) {
    if (!msg) return
    if (msg.type === 'DENSITY_UPDATED') footprints.apply(msg)
    if (msg.type === 'REPORT_UPDATED') {
      if (Number(msg.alertId) === Number(selectedAlertId.value)) {
        loadAlertReports(selectedAlertId.value)
        if (typeof msg.unhandledReports === 'number') {
          metrics.value = { ...metrics.value, unhandledReports: msg.unhandledReports }
        }
      }
    }
    if (msg.type === 'KPI_UPDATED') {
      if (msg.alertId == null || Number(msg.alertId) === Number(selectedAlertId.value)) {
        metrics.value = {
          activeSearchers: msg.activeSearchers ?? metrics.value.activeSearchers,
          unhandledReports: msg.unhandledReports ?? metrics.value.unhandledReports,
        }
      }
    }
    if (msg.type === 'ALERT_RELEASED') {
      if (Number(msg.alertId) === Number(selectedAlertId.value)) {
        // 통지가 해제 응답보다 먼저 오거나 다른 관리자가 해제했을 수 있다. 지운 건수는 영수증이 해제 이력에서 찾는다
        openReceipt(selectedAlertId.value, [])
      }
      alerts.value = withoutReleased(alerts.value)
      resyncAll()
    }
  },
  onResync() {
    realtimeAuthBlocked.value = false
    return resyncAll()
  },
})

function onStatusChanged({ reportId, status, response }) {
  const target = reports.value.find((r) => Number(r.reportId) === Number(reportId))
  if (target) {
    target.status = status
    if (response) {
      target.handledBy = response.handledBy ?? null
      target.handledAt = response.handledAt ?? null
    }
  }
  if (typeof response?.unhandledReports === 'number') {
    metrics.value = { ...metrics.value, unhandledReports: response.unhandledReports }
  } else {
    loadMetrics(selectedAlertId.value)
  }
}

function onSelectReport(report) {
  selectedReportId.value = report?.reportId ?? null
}

function onSelectMarker(reportId) {
  selectedReportId.value = Number(reportId)
}

function onSelectAlert(alertId) {
  receipt.value = null
  selectedAlertId.value = Number(alertId)
}

function openReceipt(alertId, releases) {
  const id = Number(alertId)
  const same = receipt.value?.alertId === id
  receipt.value = {
    alertId: id,
    isTest: same ? receipt.value.isTest : isSelectedTest.value,
    releases,
    cleared: false,
  }
  selectedAlertId.value = null
  selectedReportId.value = null
  reports.value = []
  footprints.clear()
}

async function onReleased(res) {
  const first = res?.releases?.[0]
  if (first) openReceipt(first.alertId, res.releases)
  res?.releases?.forEach((r) => search.handleAlertReleased(r.alertId))
  alerts.value = withoutReleased(alerts.value)
  await Promise.all([loadAlerts(), loadDashboard()])
}

function closeReceipt() {
  receipt.value = null
  loadAlerts()
}

watch(selectedAlertId, (nextId) => {
  selectedReportId.value = null
  if (nextId != null) {
    loadMetrics(nextId)
    loadAlertReports(nextId)
  } else {
    reports.value = []
  }
})

// 검증 전 경보는 발길을 조회할 수 없다. 공개로 바뀌면 다시 연다
watch(
  () => [selectedAlertId.value, selectedAlert.value?.visibility],
  ([nextId]) => footprints.open(nextId),
)

onMounted(async () => {
  await resyncAll()
  startRealtime()
  refreshTimer = setInterval(() => {
    loadAlerts()
    loadDashboard()
    loadMetrics(selectedAlertId.value)
  }, REFRESH_MS)
})

onBeforeUnmount(() => {
  stopRealtime()
  clearInterval(refreshTimer)
})
</script>

<template>
  <div class="dashboard">
    <div class="top">
      <template v-if="receipt">
        <h1>경보 #{{ receipt.alertId }}</h1>
        <TestBadge v-if="receipt.isTest" />
        <span class="state">해제함</span>
      </template>
      <template v-else-if="selectedAlert">
        <select
          v-if="alerts.length > 1"
          v-model="selectedAlertId"
          class="alert-select"
          aria-label="지켜볼 경보 고르기"
        >
          <option v-for="a in alerts" :key="a.alertId" :value="a.alertId">
            {{ personLabel(a.missingPerson) }} · #{{ a.alertId
            }}{{ a.statusLabel ? ` · ${a.statusLabel}` : '' }}
          </option>
        </select>
        <h1 v-else>{{ personLabel(selectedAlert.missingPerson) }}</h1>
        <TestBadge v-if="isSelectedTest" />
        <span class="state" :class="{ live: realtimeConnected }">
          {{
            realtimeAuthBlocked
              ? '연결 끊김. 다시 로그인해 주세요'
              : realtimeConnected
                ? '실시간'
                : '15초마다 새로고침 중'
          }}
        </span>
        <PushCounts :alert-id="Number(selectedAlert.alertId)" />
        <span v-if="alertsFailed" class="state failed" role="status">
          새 목록을 불러오지 못했어요. 곧 다시 불러와요
        </span>
        <ReleaseButton
          :key="selectedAlert.alertId"
          class="release"
          main
          :alert="selectedAlert"
          :alerts="alerts"
          @released="onReleased"
        />
      </template>
      <SkeletonBar v-else-if="!alertsLoaded" :w="200" :h="28" />
      <template v-else-if="alertsFailed">
        <h1 role="alert">경보 목록을 불러오지 못했어요</h1>
        <button type="button" class="new" @click="resyncAll">다시 불러오기</button>
      </template>
      <template v-else>
        <h1>진행 중인 경보가 없어요</h1>
        <RouterLink :to="{ name: 'admin-mock' }" class="new">모의 경보 보내기</RouterLink>
      </template>
    </div>

    <div class="body">
      <ControlStages v-if="receipt || selectedAlert" :stage="stage" />

      <div class="main-grid">
        <section class="map-col">
          <AdminAlertMap
            :alerts="receipt ? [] : alerts"
            :selected-alert-id="selectedAlertId != null ? Number(selectedAlertId) : null"
            :center="mapCenter"
            :extra-markers="mapMarkers"
            :height="mapHeight"
            @ready="onMapReady"
            @select-alert="onSelectAlert"
            @select-marker="onSelectMarker"
          >
            <template #layers>
              <RoadFootprintLayer
                v-if="mode === 'ROADS'"
                :map="mapCtx.map"
                :kakao="mapCtx.kakao"
                :lines="lines"
                :off-road-cells="offRoadCells"
                :pieces="pieces"
                :near="near"
              />
              <DensityLayer v-else :map="mapCtx.map" :kakao="mapCtx.kakao" :cells="cells" />
              <MapAttribution :attribution="attribution" />
              <p v-if="receipt" class="cleared">
                {{
                  receipt.cleared
                    ? '발길과 목격 위치를 지웠어요'
                    : '발길과 목격 위치를 지우는 중이에요'
                }}
              </p>
            </template>
            <p class="map-fallback">지도를 불러오지 못했어요. 제보는 목록에서 볼 수 있어요.</p>
          </AdminAlertMap>
          <DensityLegend
            v-if="!receipt && (roadStatus || mode === 'CELLS')"
            :mode="mode"
            :road-status="roadStatus"
            :show-off-road="offRoadCells.length > 0"
          />
        </section>

        <ReleaseReceipt
          v-if="receipt"
          :alert-id="receipt.alertId"
          :releases="receipt.releases"
          @update="({ cleared }) => (receipt.cleared = cleared)"
          @close="closeReceipt"
        />
        <section v-else class="side-col">
          <KpiRow :dashboard="dashboard" :metrics="metrics" />
          <AdminReportFeed
            v-if="selectedAlert || !alertsLoaded"
            class="feed"
            :alert-id="selectedAlertId != null ? Number(selectedAlertId) : null"
            :reports="reports"
            :loading="reportsLoading || !alertsLoaded"
            :selected-report-id="selectedReportId"
            @status-changed="onStatusChanged"
            @select-report="onSelectReport"
          />
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
  min-height: 72px;
  padding: 10px var(--admin-gutter);
  border-bottom: 1px solid var(--line);
  background: var(--card);
}
h1,
.alert-select {
  margin: 0;
  font-size: 24px;
  font-weight: 700;
}
.alert-select {
  max-width: 100%;
  min-height: 48px;
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
  color: var(--ink);
  font-family: inherit;
  font-size: 20px;
}
.state {
  padding: 4px 12px;
  border-radius: 999px;
  background: var(--bg);
  color: var(--mute);
  font-size: 14px;
  font-weight: 700;
}
.state.live {
  background: var(--okbg);
  color: var(--ok);
}
.state.failed {
  background: var(--alert-red-bg);
  color: var(--danger);
}
.release {
  margin-left: auto;
}
.new {
  display: inline-flex;
  align-items: center;
  min-height: 48px;
  margin-left: auto;
  padding: 0 20px;
  border-radius: 12px;
  background: var(--on);
  color: var(--on-fg);
  font-weight: 700;
  text-decoration: none;
}
.alert-select:focus-visible,
.new:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: 2px;
}
.body {
  display: grid;
  gap: 16px;
  max-width: 1520px;
  margin: 0 auto;
  padding: 16px var(--admin-gutter) 24px;
}
.main-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(340px, 412px);
  gap: 24px;
  align-items: start;
}
.map-col,
.side-col {
  display: grid;
  gap: 12px;
  min-width: 0;
}
.side-col {
  gap: 16px;
}
.feed {
  min-height: 300px;
}
.cleared {
  position: absolute;
  top: 50%;
  left: 50%;
  z-index: var(--z-appbar);
  width: max-content;
  max-width: 90%;
  margin: 0;
  padding: 24px 40px;
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  background: var(--card);
  font-size: 19px;
  font-weight: 700;
  text-align: center;
  transform: translate(-50%, -50%);
}
.map-fallback {
  margin: 0;
  color: var(--mute);
  font-size: 13px;
  text-align: center;
}
@media (max-width: 1000px) {
  .main-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 600px) {
  .release,
  .release :deep(.btn) {
    width: 100%;
  }
  .cleared {
    padding: 16px 20px;
    font-size: 16px;
  }
}
</style>
