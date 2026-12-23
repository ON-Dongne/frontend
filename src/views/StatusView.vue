<script setup>
import { ref, shallowRef, markRaw, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import { getAlerts, getAlert } from '@/api/alerts'
import { useAlertFreshness } from '@/composables/useAlertFreshness'
import { useRealtime } from '@/composables/useRealtime'
import { useRoadFootprints } from '@/composables/useRoadFootprints'
import { useSearchStore } from '@/stores/search'
import { useUserStore } from '@/stores/user'
import { personLabel, durationText, metersText } from '@/utils/format'
import { lastSeenCaption } from '@/utils/coordPrecision'
import { decodeGeohashBounds } from '@/utils/geohash'
import KakaoMap from '@/components/common/KakaoMap.vue'
import DensityLayer from '@/components/search/DensityLayer.vue'
import DensityLegend from '@/components/search/DensityLegend.vue'
import MapAttribution from '@/components/search/MapAttribution.vue'
import RoadFootprintLayer from '@/components/search/RoadFootprintLayer.vue'
import PersonPhoto from '@/components/alert/PersonPhoto.vue'
import SearchJoinAction from '@/components/search/SearchJoinAction.vue'
import ModalSheet from '@/components/common/ModalSheet.vue'
import AppButton from '@/components/common/AppButton.vue'
import StatusSkeleton from '@/components/skeleton/StatusSkeleton.vue'
import StatePanel from '@/components/common/StatePanel.vue'

const route = useRoute()
const search = useSearchStore()
const user = useUserStore()
const { withoutEnded, markEnded } = useAlertFreshness()

const alerts = ref([])
const selectedId = ref(null)
const pickerOpen = ref(false)
const loading = ref(true)
const loadError = ref(false)
const mapCtx = shallowRef({ map: null, kakao: null })

function onMapReady(ctx) {
  mapCtx.value = {
    map: ctx?.map ? markRaw(ctx.map) : null,
    kakao: ctx?.kakao ? markRaw(ctx.kakao) : null,
  }
}

// 진한 점선으로 보일 목격 지점 둘레
const NEAR_M = 200
const DEFAULT_MAP_CENTER = { lat: 37.5006, lng: 127.0364 }

const selectedAlert = computed(
  () => alerts.value.find((a) => a.alertId === selectedId.value) ?? alerts.value[0] ?? null,
)

const footprints = useRoadFootprints({ alert: selectedAlert, onGone: handleReleased })
const { mode, roadStatus, cells, lines, offRoadCells, pieces, attribution, empty } = footprints

const selectedAddrLabel = computed(() => selectedAlert.value?.lastSeenAddr || '목격 위치 미상')

const exactPlace = computed(() => {
  const a = selectedAlert.value
  if (!a || (a.coordPrecision ?? 'EXACT') !== 'EXACT' || a.lastSeenLat == null) return null
  return { lat: a.lastSeenLat, lng: a.lastSeenLng }
})
const near = computed(() => exactPlace.value && { ...exactPlace.value, radiusM: NEAR_M })

// 정확한 지점을 모르면 처음 받은 발길 가운데 가장 많이 지나간 곳을 연다. 발길이 바뀌어도 지도를 옮기지 않는다
const walkedPlace = ref(null)
watch(cells, (next) => {
  if (walkedPlace.value || exactPlace.value || !next.length) return
  const most = next.reduce((a, b) => (b.participantCount > a.participantCount ? b : a))
  const bounds = decodeGeohashBounds(most.cellHash)
  walkedPlace.value = bounds && {
    lat: (bounds.sw.lat + bounds.ne.lat) / 2,
    lng: (bounds.sw.lng + bounds.ne.lng) / 2,
  }
})

const mapCenter = computed(() => {
  const a = selectedAlert.value
  const roughPlace = a?.lastSeenLat != null ? { lat: a.lastSeenLat, lng: a.lastSeenLng } : null
  return exactPlace.value ?? walkedPlace.value ?? roughPlace ?? DEFAULT_MAP_CENTER
})

const mapMarkers = computed(() =>
  selectedAlert.value?.lastSeenLat != null && selectedAlert.value?.lastSeenLng != null
    ? [{ lat: selectedAlert.value.lastSeenLat, lng: selectedAlert.value.lastSeenLng, type: 'alert', caption: lastSeenCaption(selectedAlert.value.coordPrecision) }]
    : [],
)

// 범례와 버튼까지 한눈에 보이게 남는 높이만큼 지도를 키운다
const mapHeight = computed(() =>
  Math.min(376, Math.max(240, window.innerHeight - (search.lastFinishedSummary ? 520 : 440))),
)

function choose(alertId) {
  // 방금 마친 수색 안내는 그 경보를 볼 때만 맞는 말이다
  if (alertId !== selectedAlert.value?.alertId) search.lastFinishedSummary = null
  selectedId.value = alertId
  pickerOpen.value = false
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

function handleReleased(alertId) {
  markEnded(alertId)
  search.handleAlertReleased(alertId)
  if (Number(selectedAlert.value?.alertId) === Number(alertId)) footprints.clear()
  loadAlerts()
}

const realtime = useRealtime({
  mode: 'public',
  alertId: () => selectedAlert.value?.alertId ?? null,
  onEvent(msg) {
    if (!msg) return
    if (msg.type === 'DENSITY_UPDATED') footprints.apply(msg)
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
      // 003이 대략 위치를 정확한 위치로 바꿀 수 있다
      if (latest.coordPrecision !== selectedAlert.value?.coordPrecision) {
        alerts.value = alerts.value.map((a) => (a.alertId === currentId ? latest : a))
      }
      await footprints.reload()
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
    walkedPlace.value = null
    footprints.open(nextId)
    if (nextId != null) realtime.start()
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
  <section v-if="search.lastFinishedSummary" class="done" role="status">
    <b>
      {{
        search.lastFinishedSummary.distanceM > 0
          ? '고마워요. 지나온 길이 지도에 더해졌어요'
          : '고마워요. 수색 기록을 저장했어요'
      }}
    </b>
    <p>
      {{ metersText(search.lastFinishedSummary.distanceM) }} ·
      {{ durationText(search.lastFinishedSummary.durationSeconds) }} · 위치 기록은 꺼졌어요
    </p>
    <p>경보가 해제되면 이 기록도 지워요</p>
  </section>

  <StatusSkeleton v-if="loading" :map-height="mapHeight" />

  <StatePanel
    v-else-if="loadError"
    variant="error"
    heading-tag="h1"
    title="수색 현황을 불러오지 못했어요"
    description="잠시 후 다시 시도해 주세요."
  >
    <AppButton variant="ghost" @click="loadAlerts">다시 시도</AppButton>
  </StatePanel>

  <StatePanel
    v-else-if="!alerts.length"
    variant="empty"
    heading-tag="h1"
    title="현재 진행 중인 경보가 없습니다"
    description="진행 중인 실종경보가 뜨면 이곳에서 합산 수색 현황을 볼 수 있어요."
  />

  <template v-else>
    <template v-if="selectedAlert">
      <div class="target">
        <PersonPhoto class="photo" :url="selectedAlert.missingPerson?.photoUrl" />
        <div>
          <h1>{{ personLabel(selectedAlert.missingPerson) }}</h1>
          <p class="sub">{{ selectedAddrLabel }}</p>
        </div>
        <button v-if="alerts.length > 1" type="button" class="change" @click="pickerOpen = true">
          바꾸기
        </button>
      </div>

      <KakaoMap
        :center="mapCenter"
        :level="3"
        :height="mapHeight"
        :markers="mapMarkers"
        @ready="onMapReady"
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
          <DensityLayer
            v-else
            :map="mapCtx.map"
            :kakao="mapCtx.kakao"
            :cells="cells"
            :auto-fit="true"
            :fit-key="selectedAlert.alertId"
          />
          <MapAttribution :attribution="attribution" />
        </template>
      </KakaoMap>

      <DensityLegend
        class="legend"
        :mode="mode"
        :road-status="roadStatus"
        :show-off-road="offRoadCells.length > 0"
      />
      <b v-if="empty" class="road-note">아직 기록된 발길이 없어요. 먼저 걸어 볼까요?</b>

      <SearchJoinAction
        class="mt"
        :alert-id="selectedAlert.alertId"
        :initial-alert="selectedAlert"
        :label="search.lastFinishedSummary ? '다시 수색' : undefined"
        @alert-released="onSearchFoundReleased"
      />

      <ModalSheet :open="pickerOpen" label="경보 바꾸기" @close="pickerOpen = false">
        <div class="picker-head">
          <h2>어느 경보를 볼까요?</h2>
          <button type="button" @click="pickerOpen = false">닫기</button>
        </div>
        <ul class="picker">
          <li v-for="a in alerts" :key="a.alertId">
            <button
              type="button"
              :aria-current="selectedAlert.alertId === a.alertId || undefined"
              @click="choose(a.alertId)"
            >
              <PersonPhoto class="photo" :url="a.missingPerson?.photoUrl" />
              <span>
                <b>{{ personLabel(a.missingPerson) }}</b>
                <small>{{ a.lastSeenAddr || '목격 위치 미상' }}</small>
              </span>
              <em v-if="selectedAlert.alertId === a.alertId">보는 중</em>
              <i v-else aria-hidden="true">›</i>
            </button>
          </li>
        </ul>
      </ModalSheet>
    </template>
  </template>
</template>

<style scoped>
.done {
  margin-bottom: 12px;
  padding: 14px;
  border-radius: var(--radius);
  background: var(--okbg);
  font-size: 14px;
}
.done b {
  font-size: 15px;
}
.done p {
  margin: 2px 0 0;
}
.change {
  flex: none;
  min-width: 64px;
  min-height: var(--tap);
  margin-left: auto;
  padding: 0 14px;
  border: 0;
  border-radius: 12px;
  background: var(--bg);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}
.picker-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.picker-head h2 {
  margin: 0;
  font-size: 18px;
}
.picker-head button {
  min-width: var(--tap);
  min-height: var(--tap);
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--mute);
  font-size: 14px;
  cursor: pointer;
}
.picker {
  margin: 8px 0 0;
  padding: 0;
  border-top: 1px solid var(--line);
  list-style: none;
}
.picker button {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 10px 0;
  border: 0;
  border-bottom: 1px solid var(--line);
  background: transparent;
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;
}
.change:focus-visible,
.picker-head button:focus-visible,
.picker button:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: -2px;
}
.picker span {
  flex: 1;
}
.picker b,
.picker small {
  display: block;
}
.picker small {
  color: var(--mute);
  font-size: 13px;
}
.picker em {
  flex: none;
  color: var(--brand);
  font-size: 13px;
  font-style: normal;
  font-weight: 700;
}
.picker i {
  color: var(--mute);
  font-size: 22px;
  font-style: normal;
}
.target {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 8px 0 12px;
  overflow-wrap: anywhere;
}
.target h1 {
  margin: 0;
  font-size: 17px;
  line-height: 1.35;
}
.photo {
  width: 44px;
  height: 44px;
}
.legend {
  margin-top: 10px;
}
.road-note {
  display: block;
  margin-top: 8px;
  font-size: 14px;
}
</style>
