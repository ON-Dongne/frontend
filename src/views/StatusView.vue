<script setup>
import { ref, shallowRef, markRaw, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import { getAlerts, getAlert } from '@/api/alerts'
import { getAlertDensity } from '@/api/density'
import { useAlertFreshness } from '@/composables/useAlertFreshness'
import { useRealtime } from '@/composables/useRealtime'
import { useSearchStore } from '@/stores/search'
import { useUserStore } from '@/stores/user'
import { personLabel, timeAgo } from '@/utils/format'
import { decodeGeohashBounds } from '@/utils/geohash'
import KakaoMap from '@/components/common/KakaoMap.vue'
import DensityLayer from '@/components/search/DensityLayer.vue'
import SearchJoinAction from '@/components/search/SearchJoinAction.vue'
import AppTag from '@/components/common/AppTag.vue'
import AppButton from '@/components/common/AppButton.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import StatePanel from '@/components/common/StatePanel.vue'

const route = useRoute()
const search = useSearchStore()
const user = useUserStore()
const { withoutEnded, markEnded } = useAlertFreshness()

const alerts = ref([])
const selectedId = ref(null)
const densityCells = ref([])
const loading = ref(true)
const loadError = ref(false)
const mapCtx = shallowRef({ map: null, kakao: null })
let densityReqSeq = 0

function onMapReady(ctx) {
  mapCtx.value = {
    map: ctx?.map ? markRaw(ctx.map) : null,
    kakao: ctx?.kakao ? markRaw(ctx.kakao) : null,
  }
}

const DEFAULT_MAP_CENTER = { lat: 37.5006, lng: 127.0364 }

const selectedAlert = computed(
  () => alerts.value.find((a) => a.alertId === selectedId.value) ?? alerts.value[0] ?? null,
)

const selectedAddrLabel = computed(() => selectedAlert.value?.lastSeenAddr || '목격 위치 미상')

const mapCenter = computed(() => {
  if (selectedAlert.value?.lastSeenLat != null && selectedAlert.value?.lastSeenLng != null) {
    return { lat: selectedAlert.value.lastSeenLat, lng: selectedAlert.value.lastSeenLng }
  }
  for (const cell of densityCells.value) {
    const bounds = decodeGeohashBounds(cell?.cellHash)
    if (bounds) {
      return {
        lat: (bounds.sw.lat + bounds.ne.lat) / 2,
        lng: (bounds.sw.lng + bounds.ne.lng) / 2,
      }
    }
  }
  return DEFAULT_MAP_CENTER
})

const mapMarkers = computed(() =>
  selectedAlert.value?.lastSeenLat != null && selectedAlert.value?.lastSeenLng != null
    ? [{ lat: selectedAlert.value.lastSeenLat, lng: selectedAlert.value.lastSeenLng, type: 'alert' }]
    : [],
)

function formatDuration(seconds = 0) {
  const sec = Math.max(0, Number(seconds))
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return m > 0 ? `${m}분 ${s}초` : `${s}초`
}

function formatDistance(meters = 0) {
  const m = Math.max(0, Number(meters))
  return m >= 1000 ? `${(m / 1000).toFixed(2)}km` : `${m}m`
}

function syncSelectedId() {
  const requested = Number(
    route.query.alertId || search.lastFinishedSummary?.alertId || user.pendingStartAlertId,
  )
  if (requested && alerts.value.some((a) => a.alertId === requested)) {
    selectedId.value = requested
  } else if (selectedId.value != null && alerts.value.some((a) => a.alertId === selectedId.value)) {
    // keep current valid selection
  } else if (alerts.value.length) {
    selectedId.value = alerts.value[0].alertId
  } else {
    selectedId.value = null
  }
}

async function fetchDensity(alertId) {
  if (alertId == null) {
    densityCells.value = []
    return
  }
  const seq = ++densityReqSeq
  try {
    const res = await getAlertDensity(alertId, { suppressToast: true })
    if (seq !== densityReqSeq) return
    if (!res) {
      handleReleased(alertId)
      return
    }
    densityCells.value = Array.isArray(res.cells) ? res.cells : []
  } catch (err) {
    if (seq !== densityReqSeq) return
    if (err?.status === 404 || err?.code === 'ALERT_NOT_FOUND') {
      handleReleased(alertId)
      return
    }
    densityCells.value = []
  }
}

function handleReleased(alertId) {
  markEnded(alertId)
  search.handleAlertReleased(alertId)
  if (Number(selectedAlert.value?.alertId) === Number(alertId)) {
    densityCells.value = []
  }
  loadAlerts()
}

const realtime = useRealtime({
  mode: 'public',
  alertId: () => selectedAlert.value?.alertId ?? null,
  onEvent(msg) {
    if (!msg) return
    if (msg.type === 'DENSITY_UPDATED' && Number(msg.alertId) === Number(selectedAlert.value?.alertId)) {
      densityCells.value = Array.isArray(msg.cells) ? msg.cells : []
    }
    if (msg.type === 'ALERT_RELEASED') {
      handleReleased(msg.alertId)
    }
  },
  async onResync() {
    const currentId = selectedAlert.value?.alertId
    if (currentId == null) return
    try {
      const latest = await getAlert(currentId)
      if (!latest || latest.status !== 'ACTIVE') {
        handleReleased(currentId)
        return
      }
      await fetchDensity(currentId)
    } catch {
      // 일시 통신 오류는 다음 폴링에서 재시도한다
    }
  },
})

async function loadAlerts() {
  loading.value = true
  loadError.value = false
  try {
    const raw = (await getAlerts({})) ?? []
    alerts.value = withoutEnded(raw).filter((a) => !search.releasedAlertIds.has(Number(a.alertId)))
    syncSelectedId()
    const pendingId = user.pendingStartAlertId
    if (pendingId != null && !alerts.value.some((a) => a.alertId === Number(pendingId))) {
      user.pendingStartAlertId = null
    }
  } catch {
    alerts.value = []
    loadError.value = true
  } finally {
    loading.value = false
  }
}

function onSearchFoundReleased(alertId) {
  handleReleased(alertId)
}

watch(
  () => selectedAlert.value?.alertId ?? null,
  (nextId) => {
    realtime.stop()
    densityCells.value = []
    if (nextId != null) {
      fetchDensity(nextId)
      realtime.start()
    }
  },
)

watch(
  () => search.releasedAlertIds,
  (releasedSet) => {
    if (!releasedSet?.size) return
    const filtered = alerts.value.filter((a) => !releasedSet.has(Number(a.alertId)))
    if (filtered.length !== alerts.value.length) {
      alerts.value = filtered
      syncSelectedId()
    }
  },
)

onMounted(loadAlerts)
onBeforeUnmount(() => {
  realtime.stop()
  search.lastFinishedSummary = null
})
</script>

<template>
  <PageHeader title="수색 현황">
    <template #right>
      <span class="sub">공개 합산 지도</span>
    </template>
  </PageHeader>

  <section v-if="search.lastFinishedSummary" class="done-banner" role="status">
    <b>수색이 저장되었습니다</b>
    <p class="done-meta">
      이동 거리 {{ formatDistance(search.lastFinishedSummary.distanceM) }}, 참여 시간
      {{ formatDuration(search.lastFinishedSummary.durationSeconds) }}
    </p>
  </section>

  <StatePanel v-if="loading" variant="loading" title="불러오는 중…" />

  <StatePanel
    v-else-if="loadError"
    variant="error"
    title="수색 현황을 불러오지 못했어요"
    description="잠시 후 다시 시도해 주세요."
  >
    <AppButton variant="ghost" @click="loadAlerts">다시 시도</AppButton>
  </StatePanel>

  <StatePanel
    v-else-if="!alerts.length"
    variant="empty"
    title="현재 진행 중인 경보가 없습니다"
    description="진행 중인 실종경보가 뜨면 이곳에서 합산 수색 현황을 볼 수 있어요."
  />

  <template v-else>
    <div v-if="alerts.length > 1" class="chips" role="tablist" aria-label="진행 중 경보 선택">
      <button
        v-for="a in alerts"
        :key="a.alertId"
        type="button"
        class="chip"
        :class="{ active: selectedAlert?.alertId === a.alertId }"
        @click="selectedId = a.alertId"
      >
        {{ personLabel(a.missingPerson) }}
      </button>
    </div>

    <template v-if="selectedAlert">
      <KakaoMap
        class="mt"
        :center="mapCenter"
        :level="3"
        :height="260"
        :markers="mapMarkers"
        :label="selectedAddrLabel"
        @ready="onMapReady"
      >
        <template #layers>
          <DensityLayer
            :map="mapCtx.map"
            :kakao="mapCtx.kakao"
            :cells="densityCells"
            :show-legend="true"
            :auto-fit="true"
            :fit-key="selectedAlert.alertId"
          />
        </template>
        <p class="map-fallback-note">
          많이 지나간 길일수록 진하게 보여요 (안 감 / 1~2명 / 3~4명 / 5명+)
        </p>
      </KakaoMap>

      <div class="card">
        <div class="flex-between">
          <b>{{ personLabel(selectedAlert.missingPerson) }}</b>
          <AppTag>{{ timeAgo(selectedAlert.issuedAt) }} 발령</AppTag>
        </div>
        <p class="sub mt">
          {{ selectedAddrLabel }} 주변의 합산 발길 밀집도를 표시합니다. 개인 위치나 이동 경로는 공개되지 않습니다.
        </p>
      </div>

      <SearchJoinAction
        :alert-id="selectedAlert.alertId"
        :initial-alert="selectedAlert"
        @alert-released="onSearchFoundReleased"
      />
    </template>
  </template>
</template>

<style scoped>
.done-banner {
  margin-bottom: 12px;
  padding: 12px 14px;
  border-radius: var(--radius);
  background: var(--okbg);
  color: var(--ok);
}
.done-banner b {
  display: block;
  margin-bottom: 2px;
  font-size: 14px;
}
.done-meta {
  margin: 0;
  font-size: 13px;
  color: var(--ok);
}
.chips {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 4px;
}
.chip {
  min-height: var(--tap);
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 99px;
  background: var(--card);
  color: var(--ink);
  font-size: 13px;
  white-space: nowrap;
  cursor: pointer;
}
.chip.active {
  background: var(--brand);
  border-color: var(--brand);
  color: var(--on-fg);
  font-weight: 700;
}
.map-fallback-note {
  margin: 0;
  font-size: 12px;
  color: var(--mute);
  text-align: center;
}
</style>
