<script setup>
// S-02 경보 상세 (001 US2, FR-015~017 + 004 밀집도 미니 지도 및 제보/112 연결). 로그인 없이 연다.
import { ref, shallowRef, markRaw, computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { getAlert } from '@/api/alerts'
import { getAlertDensity } from '@/api/density'
import { useAlertFreshness } from '@/composables/useAlertFreshness'
import { useRealtime } from '@/composables/useRealtime'
import { useSearchStore } from '@/stores/search'
import { nameText, genderText, ageText, missingAtText, timeAgo } from '@/utils/format'
import { PRECISION_TEXT, precisionBadge } from '@/utils/coordPrecision'
import AppTag from '@/components/common/AppTag.vue'
import AppButton from '@/components/common/AppButton.vue'
import KakaoMap from '@/components/common/KakaoMap.vue'
import TestBadge from '@/components/alert/TestBadge.vue'
import SourceBadge from '@/components/alert/SourceBadge.vue'
import Figure3D from '@/components/alert/Figure3D.vue'
import AppearanceChips from '@/components/alert/AppearanceChips.vue'
import AlertReport112Actions from '@/components/alert/AlertReport112Actions.vue'
import DensityLayer from '@/components/search/DensityLayer.vue'
import ApproxAreaLayer from '@/components/alert/ApproxAreaLayer.vue'
import SearchJoinAction from '@/components/search/SearchJoinAction.vue'

const PLACEHOLDER = '/images/person-placeholder.svg'

const route = useRoute()
const search = useSearchStore()
const { begin, isLatest, isEnded, markEnded } = useAlertFreshness()
const alert = ref(null)
const loading = ref(true)
const failed = ref(false)
const photoFailed = ref(false)
const densityCells = ref([])
const mapCtx = shallowRef({ map: null, kakao: null })

function onMapReady(ctx) {
  mapCtx.value = {
    map: ctx?.map ? markRaw(ctx.map) : null,
    kakao: ctx?.kakao ? markRaw(ctx.kakao) : null,
  }
}

async function loadDensity(id, seq) {
  try {
    const res = await getAlertDensity(id, { suppressToast: true })
    if (!res) {
      markEnded(id)
      if (isLatest(seq)) {
        alert.value = null
        densityCells.value = []
      }
      return
    }
    if (!isLatest(seq) || isEnded(id)) return
    densityCells.value = Array.isArray(res.cells) ? res.cells : []
  } catch (err) {
    if (err?.status === 404 || err?.code === 'ALERT_NOT_FOUND') {
      markEnded(id)
      if (isLatest(seq)) {
        alert.value = null
        densityCells.value = []
      }
      return
    }
    if (isLatest(seq)) densityCells.value = []
  }
}

const realtime = useRealtime({
  mode: 'public',
  alertId: () => alert.value?.alertId ?? null,
  onEvent(msg) {
    if (!msg) return
    if (msg.type === 'DENSITY_UPDATED' && Number(msg.alertId) === Number(alert.value?.alertId)) {
      densityCells.value = Array.isArray(msg.cells) ? msg.cells : []
    }
    if (msg.type === 'ALERT_RELEASED' && Number(msg.alertId) === Number(alert.value?.alertId)) {
      markEnded(msg.alertId)
      alert.value = null
      densityCells.value = []
      realtime.stop()
    }
  },
  async onResync() {
    const currentId = alert.value?.alertId
    if (currentId == null) return
    try {
      const latest = await getAlert(currentId)
      if (!latest || latest.status !== 'ACTIVE') {
        markEnded(currentId)
        alert.value = null
        densityCells.value = []
        realtime.stop()
        return
      }
      const res = await getAlertDensity(currentId, { suppressToast: true })
      if (res && Number(alert.value?.alertId) === Number(currentId)) {
        densityCells.value = Array.isArray(res.cells) ? res.cells : []
      }
    } catch {
      // 일시 통신 오류는 다음 재동기화에서 다시 확인한다
    }
  },
})

// 들어올 때마다 다시 요청하고, 응답이 오기 전에는 이전 경보를 지워 둔다 (US3)
async function load() {
  const id = route.params.id
  const seq = begin()
  realtime.stop()
  alert.value = null
  densityCells.value = []
  mapCtx.value = { map: null, kakao: null }
  loading.value = true
  failed.value = false
  photoFailed.value = false
  try {
    const data = await getAlert(id)
    if (!data) markEnded(id) // 늦게 온 404라도 종료된 사실은 남긴다
    if (!isLatest(seq) || isEnded(id)) return
    alert.value = data
    search.alertId = data.alertId
    await loadDensity(data.alertId, seq)
    if (isLatest(seq) && alert.value) {
      realtime.start()
    }
  } catch {
    if (isLatest(seq)) failed.value = true
  } finally {
    if (isLatest(seq)) loading.value = false
  }
}
watch(() => route.params.id, load, { immediate: true })

// 이전 요청의 늦은 404나 수색 참여 중 확인한 해제도 현재 표시 중인 경보에 반영한다.
watch(
  () => alert.value != null && isEnded(alert.value.alertId),
  (ended) => {
    if (ended) {
      alert.value = null
      densityCells.value = []
      realtime.stop()
    }
  },
)

const person = computed(() => alert.value?.missingPerson)
const photo = computed(() =>
  person.value?.photoUrl && !photoFailed.value ? person.value.photoUrl : PLACEHOLDER,
)
const extractFailed = computed(() => alert.value?.appearance?.extractStatus === 'FAILED')
const fromPolice = computed(() => alert.value?.sources?.includes('SAFE182'))
// 좌표 정밀도 (003 FR-014·015): REGION은 시군구 중심이라 핀 대신 점선 원, NONE은 지도 대신 안내
const precision = computed(() => alert.value?.coordPrecision ?? 'EXACT')
const hasCoords = computed(
  () =>
    precision.value !== 'NONE' && alert.value?.lastSeenLat != null && alert.value?.lastSeenLng != null,
)
const approxCenter = computed(() =>
  hasCoords.value && precision.value === 'REGION'
    ? { lat: alert.value.lastSeenLat, lng: alert.value.lastSeenLng }
    : null,
)
const miniMapCenter = computed(() =>
  hasCoords.value ? { lat: alert.value.lastSeenLat, lng: alert.value.lastSeenLng } : null,
)
const miniMapMarkers = computed(() =>
  hasCoords.value && precision.value !== 'REGION'
    ? [{ lat: alert.value.lastSeenLat, lng: alert.value.lastSeenLng, type: 'alert' }]
    : [],
)
</script>

<template>
  <div class="bar">
    <RouterLink :to="{ name: 'home' }" class="back">← 뒤로</RouterLink>
    <h1 class="title">실종자 상세</h1>
    <span class="end">
      <AppTag v-if="alert">{{ timeAgo(alert.issuedAt) }} 발령</AppTag>
    </span>
  </div>

  <p v-if="loading" class="sub">불러오는 중…</p>
  <template v-else-if="failed">
    <p class="sub">경보를 불러오지 못했어요.</p>
    <AppButton variant="ghost" @click="load">다시 시도</AppButton>
  </template>
  <p v-else-if="!alert">종료되었거나 없는 경보입니다</p>

  <div v-else class="detail">
    <section class="profile">
      <img class="photo" :src="photo" alt="실종자 사진" @error="photoFailed = true" />
      <div>
        <h2 class="name">
          {{ nameText(person) }} ({{ genderText(person) }}, {{ ageText(person) }})
          <TestBadge v-if="alert.isTest" />
          <SourceBadge v-else :sources="alert.sources" />
        </h2>
        <p class="sub">
          실종 장소: {{ alert.lastSeenAddr || '미상' }}
          <AppTag v-if="precisionBadge(precision)" class="precision">
            {{ precisionBadge(precision) }}
          </AppTag>
        </p>
        <p class="sub">실종 일시: {{ missingAtText(person) }}</p>
      </div>
    </section>

    <Figure3D :key="alert.alertId" :appearance="alert.appearance" :age="person?.age ?? null" />
    <AppearanceChips :appearance="alert.appearance" />

    <!-- 원문은 접지 않는다. 추출이 실패하면 테두리로 강조한다 (FR-010) -->
    <section class="message" :class="{ strong: extractFailed }">
      <h3>경보 문자 원문</h3>
      <p>{{ alert.rawMessage }}</p>
    </section>

    <section v-if="hasCoords" class="mini-map-sec">
      <div class="mini-map-head">
        <h3>주변 발길 밀집도</h3>
        <RouterLink :to="{ name: 'status', query: { alertId: String(alert.alertId) } }" class="more-link">
          크게 보기
        </RouterLink>
      </div>
      <KakaoMap
        :center="miniMapCenter"
        :level="precision === 'REGION' ? 8 : 3"
        :height="190"
        :markers="miniMapMarkers"
        :label="precision === 'REGION' ? PRECISION_TEXT.REGION : alert.lastSeenAddr"
        @ready="onMapReady"
      >
        <template #layers>
          <ApproxAreaLayer :map="mapCtx.map" :kakao="mapCtx.kakao" :center="approxCenter" />
          <DensityLayer
            :map="mapCtx.map"
            :kakao="mapCtx.kakao"
            :cells="densityCells"
            :show-legend="precision !== 'REGION'"
            :auto-fit="precision !== 'REGION'"
            :fit-key="alert.alertId"
          />
        </template>
        <template v-if="precision !== 'REGION'" #default>
          <p class="map-fallback-note">
            많이 지나간 길일수록 진하게 보여요 (안 감 / 1~2명 / 3~4명 / 5명+)
          </p>
        </template>
      </KakaoMap>
      <div
        v-if="precision === 'REGION'"
        class="outside-legend"
        role="note"
        aria-label="발길 밀집도 범례"
      >
        <p class="legend-title">많이 지나간 길일수록 진하게 보여요</p>
        <div class="legend-items">
          <span class="legend-item">
            <i class="swatch swatch-0" aria-hidden="true"></i>
            안 감
          </span>
          <span class="legend-item">
            <i class="swatch swatch-1" aria-hidden="true"></i>
            1~2명
          </span>
          <span class="legend-item">
            <i class="swatch swatch-2" aria-hidden="true"></i>
            3~4명
          </span>
          <span class="legend-item">
            <i class="swatch swatch-3" aria-hidden="true"></i>
            5명+
          </span>
        </div>
      </div>
    </section>
    <section v-else class="mini-map-sec no-coords" role="note">
      <h3>위치 정보 없음</h3>
      <p class="sub">
        경보 문자에서 목격 장소를 지도 좌표로 찾지 못해 지도와 거리 표시를 하지 않아요. 원문의 장소 설명을 참고해 주세요.
      </p>
    </section>

    <p class="source">
      출처: {{ alert.sourceLabel }}
      <span v-if="fromPolice" class="credit">자료 출처: 경찰청</span>
    </p>

    <!-- 002 수색 시작, 004 제보와 112 버튼 (FR-017) -->
    <div class="actions" data-slot="search-report-112">
      <!-- 숨긴 수집 경보의 새 참여 불가 안내는 SearchJoinAction이 joinable로 처리한다 (003 FR-018a) -->
      <SearchJoinAction
        :alert-id="alert.alertId"
        :initial-alert="alert"
        @alert-released="markEnded"
      />
      <AlertReport112Actions :alert="alert" />
    </div>
  </div>
</template>

<style scoped>
.bar {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
}
.back {
  min-width: var(--tap);
  min-height: var(--tap);
  white-space: nowrap;
}
.title {
  margin: 0;
  font-size: 17px;
  text-align: center;
  overflow-wrap: anywhere;
}
.end {
  justify-self: end;
  max-width: 100%;
}
.detail {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
}
.profile {
  display: grid;
  grid-template-columns: 88px minmax(0, 1fr);
  align-items: center;
  gap: 12px;
}
.photo {
  display: block;
  width: 88px;
  height: 104px;
  border-radius: var(--radius);
  object-fit: contain;
  background: var(--bg);
}
.name {
  margin: 0 0 6px;
  font-size: 18px;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.profile .sub {
  margin-top: 2px;
  overflow-wrap: anywhere;
}
.message {
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--bg);
  font-size: 14px;
}
.message.strong {
  border-color: var(--on);
}
.message h3 {
  margin: 0 0 4px;
  font-size: 13px;
}
.message p {
  margin: 0;
  line-height: 1.55;
  white-space: pre-line;
  overflow-wrap: anywhere;
}
.mini-map-sec {
  display: grid;
  gap: 6px;
}
.mini-map-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.mini-map-head h3 {
  margin: 0;
  font-size: 14px;
}
.more-link {
  font-size: 12px;
  font-weight: 600;
  color: var(--brand);
  text-decoration: none;
  min-height: var(--tap);
  display: inline-flex;
  align-items: center;
}
.precision {
  margin-left: 4px;
  vertical-align: middle;
}
.no-coords {
  padding: 12px;
  border: 1px dashed var(--line);
  border-radius: 12px;
}
.no-coords h3 {
  margin: 0;
  font-size: 14px;
}
.no-coords p {
  margin: 0;
}
.map-fallback-note {
  margin: 0;
  font-size: 12px;
  color: var(--mute);
  text-align: center;
}
.outside-legend {
  padding: 6px 10px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--card);
  color: var(--ink);
}
.legend-title {
  margin: 0 0 4px;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.3;
  overflow-wrap: anywhere;
}
.legend-items {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  font-size: 11px;
  color: var(--mute);
}
.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}
.swatch {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 3px;
  border: 1px solid var(--line);
}
.swatch-0 {
  background: var(--card);
}
.swatch-1 {
  background: var(--density-1);
  border-color: var(--density-1);
}
.swatch-2 {
  background: var(--density-2);
  border-color: var(--density-2);
}
.swatch-3 {
  background: var(--density-3);
  border-color: var(--density-3);
}
.source {
  margin: 0;
  color: var(--mute);
  font-size: 12px;
  text-align: center;
}
.credit {
  display: block;
  margin-top: 2px;
}
.actions {
  display: grid;
  gap: 8px;
}
</style>
