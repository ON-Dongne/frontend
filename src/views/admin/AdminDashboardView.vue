<script setup>
import { ref, shallowRef, markRaw, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import {
  getAdminAlertReports,
  getAdminAlertList,
  getAdminDashboard,
  getAdminMetricsOrMock,
} from '@/api/admin'
import { injectSyntheticTracks, deleteSyntheticTracks } from '@/api/density'
import { useRealtime } from '@/composables/useRealtime'
import { useRoadFootprints } from '@/composables/useRoadFootprints'
import { useToastStore } from '@/stores/toast'
import { personLabel } from '@/utils/format'
import DensityLayer from '@/components/search/DensityLayer.vue'
import DensityLegend from '@/components/search/DensityLegend.vue'
import MapAttribution from '@/components/search/MapAttribution.vue'
import RoadFootprintLayer from '@/components/search/RoadFootprintLayer.vue'
import AdminReportFeed from '@/components/admin/AdminReportFeed.vue'
import KpiRow from '@/components/admin/KpiRow.vue'
import SkeletonBar from '@/components/skeleton/SkeletonBar.vue'
import SkeletonList from '@/components/skeleton/SkeletonList.vue'
import SyncStatusPanel from '@/components/admin/SyncStatusPanel.vue'
import AdminAlertMap from '@/components/admin/AdminAlertMap.vue'
import PendingAlertReview from '@/components/admin/PendingAlertReview.vue'
import HiddenAlertList from '@/components/admin/HiddenAlertList.vue'
import IncidentLinkPanel from '@/components/admin/IncidentLinkPanel.vue'
import ReleaseButton from '@/components/admin/ReleaseButton.vue'
import ReleaseResult from '@/components/admin/ReleaseResult.vue'
import ReleaseHistoryPanel from '@/components/admin/ReleaseHistoryPanel.vue'

// 003 S-08: KPI·동기화 상태·경보 목록을 30초마다 다시 불러온다(research 7절). 제보·밀집도 실시간은 004 연결이 맡는다
const REFRESH_MS = 30000

const router = useRouter()
const toast = useToastStore()

const alerts = ref([])
const selectedAlertId = ref(null)
// 005 마지막 해제 결과. 해제된 경보는 목록에서 빠지므로 결과와 다시 시도 버튼은 여기 남긴다
const lastRelease = ref(null)
// 005 해제 이력 패널을 다시 불러오게 하는 값. 해제나 다시 시도 뒤 올린다
const releaseHistoryKey = ref(0)
const metrics = ref({ activeSearchers: 0, unhandledReports: 0, isMock: false })
const dashboard = ref(null)
const activeTab = ref('pending')
let refreshTimer = null
const reports = ref([])
const reportsLoading = ref(false)
// 처음 불러오는 동안 '없습니다'나 '불러오지 못했습니다'를 먼저 보이지 않게 한다
const alertsLoaded = ref(false)
const dashboardLoaded = ref(false)
const selectedReportId = ref(null)

const syntheticCount = ref(50)
const syntheticPoints = ref(60)
const syntheticBusy = ref(false)
const syntheticResult = ref(null)

const mapCtx = shallowRef({ map: null, kakao: null })
const realtimeAuthBlocked = ref(false)

const newAlertRoute = computed(() =>
  router.hasRoute('admin-mock') ? { name: 'admin-mock' } : { name: 'admin-test-alert' },
)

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

// 진행 중 경보 전부(공개 여부 상관없이). 공개 경보만이 아니라 숨긴 경보도 관제 대상이다
const pendingAlerts = computed(() => alerts.value.filter((a) => a.visibility === 'PENDING_REVIEW'))
const hiddenAlerts = computed(() => alerts.value.filter((a) => a.visibility?.startsWith('HIDDEN_')))
const collectedAlerts = computed(() => alerts.value.filter((a) => !a.isTest))

const TABS = computed(() => [
  { key: 'pending', label: '검증 대기', count: pendingAlerts.value.length },
  { key: 'hidden', label: '확인 필요', count: hiddenAlerts.value.length },
  { key: 'incident', label: '사건 연결', count: null },
  { key: 'reports', label: '제보 피드', count: metrics.value.unhandledReports },
  { key: 'releases', label: '해제 이력', count: null },
])

const isSelectedTest = computed(() =>
  Boolean(selectedAlert.value?.isTest || selectedAlert.value?.source === 'TEST'),
)

const mapCenter = computed(() => {
  const pickedReport = reports.value.find((r) => Number(r.reportId) === Number(selectedReportId.value))
  if (pickedReport?.lat != null && pickedReport?.lng != null) {
    return { lat: pickedReport.lat, lng: pickedReport.lng }
  }
  if (selectedAlert.value?.lastSeenLat != null && selectedAlert.value?.lastSeenLng != null) {
    return { lat: selectedAlert.value.lastSeenLat, lng: selectedAlert.value.lastSeenLng }
  }
  return { lat: 37.5006, lng: 127.0364 }
})

// 경보 핀은 AdminAlertMap이 그리고, 여기서는 선택 경보의 제보 핀만 넘긴다
const mapMarkers = computed(() => {
  const list = []
  for (const r of reports.value) {
    if (r.lat == null || r.lng == null) continue
    list.push({
      lat: r.lat,
      lng: r.lng,
      type: 'me',
      alertId: r.reportId,
      label: `제보 #${r.reportId}`,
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

async function loadAlerts() {
  try {
    const list = (await getAdminAlertList(null, { suppressToast: true })) ?? []
    alerts.value = list
    if (!alerts.value.length) {
      selectedAlertId.value = null
      return
    }
    if (
      selectedAlertId.value == null ||
      !alerts.value.some((a) => Number(a.alertId) === Number(selectedAlertId.value))
    ) {
      selectedAlertId.value = alerts.value[0].alertId
    }
  } catch {
    alerts.value = []
  } finally {
    alertsLoaded.value = true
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
        reports.value = []
        footprints.clear()
        selectedReportId.value = null
      }
      // 해제 통지가 해제 응답보다 먼저 오면 해제 버튼이 목록과 함께 사라져 released를 못 보낼 수 있다. 이력은 통지로도 다시 불러온다
      releaseHistoryKey.value++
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
  selectedAlertId.value = Number(alertId)
}

// 검증·연결·해제를 바꾼 뒤 경보 목록과 KPI를 바로 다시 불러온다
async function onAdminChanged() {
  await Promise.all([loadAlerts(), loadDashboard()])
}

async function onReleased(res) {
  lastRelease.value = res ?? null
  releaseHistoryKey.value++
  await onAdminChanged()
}

// 해제 이력이 자동으로 다시 조회되면 같은 해제의 결과 표시도 맞춘다
function onHistoryRefreshed(items) {
  const releases = lastRelease.value?.releases
  if (!releases) return
  const byId = new Map(items.map((item) => [item.releaseId, item]))
  lastRelease.value = { ...lastRelease.value, releases: releases.map((r) => byId.get(r.releaseId) ?? r) }
}

// 결과 표시에서 다시 시도하면 이력을, 이력에서 다시 시도하면 결과 표시의 같은 해제를 맞춘다
function onReleaseRetried(item, fromHistory = false) {
  if (fromHistory) {
    const releases = lastRelease.value?.releases
    if (releases?.some((r) => r.releaseId === item.releaseId)) {
      lastRelease.value = {
        ...lastRelease.value,
        releases: releases.map((r) => (r.releaseId === item.releaseId ? item : r)),
      }
    }
  } else {
    releaseHistoryKey.value++
  }
}

async function onInjectSynthetic() {
  if (!isSelectedTest.value || syntheticBusy.value) return
  const count = Math.min(500, Math.max(1, Number(syntheticCount.value) || 50))
  const points = Math.min(200, Math.max(2, Number(syntheticPoints.value) || 60))
  syntheticBusy.value = true
  try {
    const res = await injectSyntheticTracks(selectedAlertId.value, {
      participantCount: count,
      pointsPerParticipant: points,
      centerLat: selectedAlert.value?.lastSeenLat,
      centerLng: selectedAlert.value?.lastSeenLng,
      radiusM: 300,
    })
    syntheticResult.value = { kind: 'INJECT', ...res }
    toast.show(`합성 참여자 ${res.participantCount}명 투입 (${res.elapsedMs}ms)`, 'info')
    await footprints.reload()
  } catch (err) {
    toast.show(err?.message || '합성 경로 투입에 실패했습니다.', 'error')
  } finally {
    syntheticBusy.value = false
  }
}

async function onDeleteSynthetic() {
  if (!isSelectedTest.value || syntheticBusy.value) return
  syntheticBusy.value = true
  try {
    const res = await deleteSyntheticTracks(selectedAlertId.value)
    syntheticResult.value = { kind: 'DELETE', ...res }
    toast.show(`합성 참여자 ${res.deletedSyntheticSessions}명 삭제 완료`, 'info')
    await footprints.reload()
  } catch (err) {
    toast.show(err?.message || '합성 경로 삭제에 실패했습니다.', 'error')
  } finally {
    syntheticBusy.value = false
  }
}

watch(selectedAlertId, (nextId) => {
  selectedReportId.value = null
  syntheticResult.value = null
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
  tabsObserver?.disconnect()
})

// 360px에서는 탭 다섯 개가 한 줄에 다 들어가지 않는다. 오른쪽에 탭이 더 있으면 끝을 흐리게 해 알리고(FR-023),
// 고른 탭은 옆으로 밀어 보이게 한다
const tabsEl = ref(null)
const tabsMore = ref(false)
let tabsObserver = null

function updateTabsMore() {
  const el = tabsEl.value
  tabsMore.value = !!el && el.scrollLeft + el.clientWidth < el.scrollWidth - 1
}

onMounted(() => {
  tabsObserver = new ResizeObserver(updateTabsMore)
  tabsObserver.observe(tabsEl.value)
  updateTabsMore()
})

watch(activeTab, async () => {
  await nextTick()
  tabsEl.value?.querySelector('.tab.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
})

watch(TABS, () => nextTick(updateTabsMore))
</script>

<template>
  <div class="dashboard">
    <div class="top">
      <div class="top-left">
        <select
          v-if="alerts.length"
          v-model="selectedAlertId"
          class="alert-select"
          aria-label="관제 대상 경보 선택"
        >
          <option v-for="a in alerts" :key="a.alertId" :value="a.alertId">
            #{{ a.alertId }} {{ personLabel(a.missingPerson) }} ({{ a.source }}){{
              a.statusLabel ? ` · ${a.statusLabel}` : ''
            }}
          </option>
        </select>
        <SkeletonBar v-else-if="!alertsLoaded" :w="200" :h="20" />
        <span v-else class="sub">진행 중인 경보가 없습니다.</span>

        <span class="conn-badge" :class="realtimeConnected ? 'live' : 'poll'">
          {{
            realtimeAuthBlocked
              ? '연결 차단(권한 확인)'
              : realtimeConnected
                ? '실시간 연결'
                : '폴링 대기'
          }}
        </span>
      </div>

      <div class="top-right">
        <ReleaseButton
          v-if="selectedAlert"
          :key="selectedAlert.alertId"
          :alert="selectedAlert"
          :alerts="alerts"
          @released="onReleased"
        />
        <RouterLink :to="newAlertRoute" class="new">+ 모의 경보 보내기</RouterLink>
      </div>
    </div>

    <ReleaseResult
      v-if="lastRelease"
      :result="lastRelease"
      @close="lastRelease = null"
      @retried="onReleaseRetried"
    />

    <KpiRow :dashboard="dashboard" :metrics="metrics" />
    <div class="main-grid">
      <aside class="side-col">
        <SyncStatusPanel
          :sources="dashboard?.sources ?? []"
          :updated-at="dashboard?.updatedAt ?? null"
          :loading="!dashboardLoaded"
        />
      </aside>

      <section class="map-col">
        <AdminAlertMap
          :alerts="alerts"
          :selected-alert-id="selectedAlertId != null ? Number(selectedAlertId) : null"
          :center="mapCenter"
          :extra-markers="mapMarkers"
          :height="360"
          :label="selectedAlert?.lastSeenAddr || '관제 지도'"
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
          </template>
          <p class="map-fallback">지도를 불러오지 못했어요. 우측 피드에서 제보를 확인할 수 있습니다.</p>
        </AdminAlertMap>
        <DensityLegend
          v-if="roadStatus || mode === 'CELLS'"
          :mode="mode"
          :road-status="roadStatus"
          :show-off-road="offRoadCells.length > 0"
        />

        <section v-if="isSelectedTest" class="synthetic-box">
          <div class="syn-head">
            <h3>시연용 합성 참여자 경로 (TEST 전용)</h3>
          </div>
          <div class="syn-controls">
            <label>
              <span>참여자 수 (1~500)</span>
              <input v-model.number="syntheticCount" type="number" min="1" max="500" />
            </label>
            <label>
              <span>인당 좌표 수 (2~200)</span>
              <input v-model.number="syntheticPoints" type="number" min="2" max="200" />
            </label>
            <button type="button" class="syn-btn primary" :disabled="syntheticBusy" @click="onInjectSynthetic">
              투입
            </button>
            <button type="button" class="syn-btn" :disabled="syntheticBusy" @click="onDeleteSynthetic">
              삭제
            </button>
          </div>
          <p v-if="syntheticResult?.kind === 'INJECT'" class="syn-result" role="status">
            투입 완료: {{ syntheticResult.participantCount }}명, {{ syntheticResult.pointsInserted }}점,
            갱신 셀 {{ syntheticResult.cellsUpdated }}개, 소요 {{ syntheticResult.elapsedMs }}ms
          </p>
          <p v-else-if="syntheticResult?.kind === 'DELETE'" class="syn-result" role="status">
            삭제 완료: 세션 {{ syntheticResult.deletedSyntheticSessions }}개,
            좌표 {{ syntheticResult.deletedSyntheticPoints }}점,
            재집계 셀 {{ syntheticResult.recalculatedCells }}개
          </p>
        </section>
      </section>

      <section class="feed-col">
        <div
          ref="tabsEl"
          class="tabs"
          :class="{ more: tabsMore }"
          role="tablist"
          aria-label="관제 탭"
          @scroll.passive="updateTabsMore"
        >
          <button
            v-for="t in TABS"
            :key="t.key"
            type="button"
            role="tab"
            class="tab"
            :class="{ on: activeTab === t.key }"
            :aria-selected="activeTab === t.key"
            @click="activeTab = t.key"
          >
            {{ t.label }}<span v-if="t.count" class="count">{{ t.count }}</span>
          </button>
        </div>
        <SkeletonList
          v-if="!alertsLoaded && ['pending', 'hidden', 'incident'].includes(activeTab)"
          label="경보 목록을 불러오는 중"
        />
        <PendingAlertReview v-else-if="activeTab === 'pending'" :alerts="pendingAlerts" @changed="onAdminChanged" />
        <HiddenAlertList
          v-else-if="activeTab === 'hidden'"
          :alerts="hiddenAlerts"
          :all-alerts="alerts"
          @select-alert="onSelectAlert"
          @released="onReleased"
        />
        <IncidentLinkPanel v-else-if="activeTab === 'incident'" :alerts="collectedAlerts" @changed="onAdminChanged" />
        <ReleaseHistoryPanel
          v-else-if="activeTab === 'releases'"
          :refresh-key="releaseHistoryKey"
          @retried="(item) => onReleaseRetried(item, true)"
          @refreshed="onHistoryRefreshed"
        />
        <AdminReportFeed
          v-else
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
</template>

<style scoped>
.dashboard {
  display: grid;
  gap: 12px;
}
.top {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}
.top-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.alert-select {
  min-height: var(--tap);
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  color: var(--ink);
  font-size: 13px;
}
.conn-badge {
  display: inline-flex;
  align-items: center;
  min-height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
}
.conn-badge.live {
  background: var(--okbg);
  color: var(--ok);
}
.conn-badge.poll {
  background: var(--bg);
  color: var(--mute);
  border: 1px solid var(--line);
}
.new {
  min-height: var(--tap);
  display: inline-flex;
  align-items: center;
  padding: 0 14px;
  border-radius: 8px;
  background: var(--on);
  color: var(--on-fg);
  font-size: 13px;
  font-weight: 700;
  text-decoration: none;
}
.top-right {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.side-col {
  display: grid;
  gap: 10px;
  align-content: start;
}
.feed-col {
  display: grid;
  gap: 10px;
  align-content: start;
}
/* 좁은 화면(360px)에서 탭이 두 줄로 갈라지지 않게 한 줄로 두고 옆으로 밀어 본다 */
.tabs {
  display: flex;
  gap: 4px;
  overflow-x: auto;
  scrollbar-width: none;
  border-bottom: 1px solid var(--line);
}
/* 오른쪽에 가려진 탭이 있을 때만 끝을 흐리게 한다. 마스크는 불투명도만 쓰므로 글자색을 그대로 쓴다 */
.tabs.more {
  mask-image: linear-gradient(to right, currentColor calc(100% - 40px), transparent);
}
.tab {
  flex: none;
  min-height: var(--tap);
  padding: 0 10px;
  white-space: nowrap;
  border: 0;
  border-bottom: 2px solid transparent;
  background: none;
  color: var(--mute);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
.tab.on {
  color: var(--on-ink);
  border-bottom-color: var(--brand);
}
.count {
  margin-left: 4px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--ink);
  font-size: 11px;
}
.main-grid {
  display: grid;
  grid-template-columns: 240px minmax(0, 1.15fr) minmax(0, 1fr);
  gap: 14px;
  align-items: start;
}
.map-col {
  display: grid;
  gap: 10px;
}
.map-fallback {
  margin: 0;
  font-size: 12px;
  color: var(--mute);
  text-align: center;
}
.synthetic-box {
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--bg);
  display: grid;
  gap: 8px;
}
.syn-head h3 {
  margin: 0;
  font-size: 14px;
}
.syn-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 8px;
}
.syn-controls label {
  display: grid;
  gap: 4px;
  font-size: 12px;
  color: var(--mute);
}
.syn-controls input {
  width: 96px;
  min-height: var(--tap);
  padding: 0 8px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  color: var(--ink);
}
.syn-btn {
  min-height: var(--tap);
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  color: var(--ink);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.syn-btn.primary {
  background: var(--brand);
  border-color: var(--brand);
  color: var(--on-fg);
}
.syn-btn:disabled {
  opacity: 0.5;
  cursor: default;
}
.syn-result {
  margin: 0;
  font-size: 12px;
  color: var(--ok);
  font-weight: 600;
}
@media (max-width: 1200px) {
  .main-grid {
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  }
  .side-col {
    grid-column: 1 / -1;
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  }
}
@media (max-width: 900px) {
  .main-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

</style>
