<script setup>
import { ref, shallowRef, markRaw, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { getAlerts } from '@/api/alerts'
import { getAdminMetrics, getAdminAlertReports } from '@/api/admin'
import { getAlertDensity, injectSyntheticTracks, deleteSyntheticTracks } from '@/api/density'
import { useRealtime } from '@/composables/useRealtime'
import { useToastStore } from '@/stores/toast'
import { personLabel } from '@/utils/format'
import KakaoMap from '@/components/common/KakaoMap.vue'
import DensityLayer from '@/components/search/DensityLayer.vue'
import AdminReportFeed from '@/components/admin/AdminReportFeed.vue'

const router = useRouter()
const toast = useToastStore()

const alerts = ref([])
const selectedAlertId = ref(null)
const metrics = ref({ activeSearchers: 0, unhandledReports: 0 })
const reports = ref([])
const reportsLoading = ref(false)
const densityCells = ref([])
const selectedReportId = ref(null)

const syntheticCount = ref(50)
const syntheticPoints = ref(20)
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

const mapMarkers = computed(() => {
  const list = []
  if (selectedAlert.value?.lastSeenLat != null && selectedAlert.value?.lastSeenLng != null) {
    list.push({
      lat: selectedAlert.value.lastSeenLat,
      lng: selectedAlert.value.lastSeenLng,
      type: 'alert',
    })
  }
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
    const res = await getAdminMetrics(alertId, { suppressToast: true })
    if (res) {
      metrics.value = {
        activeSearchers: res.activeSearchers ?? 0,
        unhandledReports: res.unhandledReports ?? 0,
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

async function loadDensity(alertId) {
  if (alertId == null) {
    densityCells.value = []
    return
  }
  try {
    const res = await getAlertDensity(alertId, { suppressToast: true })
    if (Number(alertId) !== Number(selectedAlertId.value)) return
    densityCells.value = Array.isArray(res?.cells) ? res.cells : []
  } catch {
    if (Number(alertId) === Number(selectedAlertId.value)) {
      densityCells.value = []
    }
  }
}

async function loadAlerts() {
  try {
    const list = (await getAlerts({})) ?? []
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
  }
}

async function resyncAll() {
  const prevId = selectedAlertId.value
  await loadAlerts()
  if (selectedAlertId.value !== prevId) {
    // watch(selectedAlertId)가 지표, 제보, 밀집도 재조회를 1회 수행하므로 중복 요청을 피한다
    return
  }
  await Promise.all([
    loadMetrics(selectedAlertId.value),
    loadAlertReports(selectedAlertId.value),
    loadDensity(selectedAlertId.value),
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
    if (msg.type === 'DENSITY_UPDATED' && Number(msg.alertId) === Number(selectedAlertId.value)) {
      densityCells.value = Array.isArray(msg.cells) ? msg.cells : []
    }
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
        densityCells.value = []
        selectedReportId.value = null
      }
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

async function onInjectSynthetic() {
  if (!isSelectedTest.value || syntheticBusy.value) return
  const count = Math.min(500, Math.max(1, Number(syntheticCount.value) || 50))
  const points = Math.min(200, Math.max(2, Number(syntheticPoints.value) || 20))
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
    await loadDensity(selectedAlertId.value)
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
    await loadDensity(selectedAlertId.value)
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
    loadDensity(nextId)
  } else {
    reports.value = []
    densityCells.value = []
  }
})

onMounted(async () => {
  await resyncAll()
  startRealtime()
})

onBeforeUnmount(() => {
  stopRealtime()
})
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
            #{{ a.alertId }} {{ personLabel(a.missingPerson) }} ({{ a.source }})
          </option>
        </select>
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

      <RouterLink :to="newAlertRoute" class="new">+ 모의 경보 보내기</RouterLink>
    </div>

    <div class="kpi">
      <div class="kpi-card">
        <b>{{ alerts.length }}</b>
        <span>진행 중 경보</span>
      </div>
      <div class="kpi-card">
        <b>{{ metrics.activeSearchers }}</b>
        <span>현재 수색 참여자</span>
      </div>
      <div class="kpi-card">
        <b>{{ metrics.unhandledReports }}</b>
        <span>미처리 제보</span>
      </div>
      <div class="kpi-card">
        <b>{{ densityCells.length }}</b>
        <span>발길 셀 수</span>
      </div>
    </div>

    <div class="main-grid">
      <section class="map-col">
        <KakaoMap
          :center="mapCenter"
          :level="5"
          :height="360"
          :markers="mapMarkers"
          :label="selectedAlert?.lastSeenAddr || '관제 지도'"
          @ready="onMapReady"
          @select-marker="onSelectMarker"
        >
          <template #layers>
            <DensityLayer
              :map="mapCtx.map"
              :kakao="mapCtx.kakao"
              :cells="densityCells"
              :show-legend="true"
            />
          </template>
          <p class="map-fallback">지도를 불러오지 못했어요. 우측 피드에서 제보를 확인할 수 있습니다.</p>
        </KakaoMap>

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
        <AdminReportFeed
          :alert-id="selectedAlertId != null ? Number(selectedAlertId) : null"
          :reports="reports"
          :loading="reportsLoading"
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
  min-height: 36px;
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
  min-height: 36px;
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
.kpi {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}
.kpi-card {
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 10px 12px;
}
.kpi-card b {
  display: block;
  font-size: 22px;
}
.kpi-card span {
  font-size: 12px;
  color: var(--mute);
}
.main-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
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
  min-height: 36px;
  padding: 0 8px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  color: var(--ink);
}
.syn-btn {
  min-height: 36px;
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
@media (max-width: 900px) {
  .main-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 600px) {
  .kpi {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
