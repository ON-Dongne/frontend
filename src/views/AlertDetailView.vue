<script setup>
// S-02 경보 상세 (001 US2, FR-015~017 + 004 밀집도 미니 지도 및 제보/112 연결). 로그인 없이 연다.
import { ref, shallowRef, markRaw, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getAlert } from '@/api/alerts'
import { getAlertDensity } from '@/api/density'
import { useAlertFreshness } from '@/composables/useAlertFreshness'
import { useRealtime } from '@/composables/useRealtime'
import { useSearchStore } from '@/stores/search'
import { nameText, genderText, ageText, missingAtText, timeAgo } from '@/utils/format'
import { goBack, goRoot } from '@/utils/navigation'
import { PRECISION_TEXT, precisionBadge } from '@/utils/coordPrecision'
import DetailSkeleton from '@/components/skeleton/DetailSkeleton.vue'
import AppButton from '@/components/common/AppButton.vue'
import KakaoMap from '@/components/common/KakaoMap.vue'
import TestBadge from '@/components/alert/TestBadge.vue'
import SourceBadge from '@/components/alert/SourceBadge.vue'
import Figure3D from '@/components/alert/Figure3D.vue'
import ReportButton from '@/components/alert/ReportButton.vue'
import Call112Button from '@/components/alert/Call112Button.vue'
import DensityLayer from '@/components/search/DensityLayer.vue'
import DensityLegend from '@/components/search/DensityLegend.vue'
import ApproxAreaLayer from '@/components/alert/ApproxAreaLayer.vue'
import SearchJoinAction from '@/components/search/SearchJoinAction.vue'

const route = useRoute()
const router = useRouter()
const search = useSearchStore()
const { begin, isLatest, isEnded, markEnded } = useAlertFreshness()
// 해제(404·ALERT_RELEASED)를 확인하면 화면 종료와 함께 이 경보로 하던 수색의 위치 수집도 바로 멈춘다
function endReleased(id) {
  markEnded(id)
  search.handleAlertReleased(id)
}
// 수색 화면에서 먼저 해제를 받은 경보는 늦게 온 응답이 있어도 다시 그리지 않는다
const releasedInSearch = (id) => search.releasedAlertIds.has(Number(id))
const alert = ref(null)
const loading = ref(true)
const failed = ref(false)
// 해제를 확인한 경보만 해제됐다고 말한다. 처음부터 없는 번호는 해제인지 알 수 없다
const releasedHere = ref(false)
const densityCells = ref([])
// 실시간으로 받은 발길 횟수. 먼저 보낸 조회가 늦게 끝나 새 발길을 덮지 않게 한다
let densityPushes = 0
const mapCtx = shallowRef({ map: null, kakao: null })

function onMapReady(ctx) {
  mapCtx.value = {
    map: ctx?.map ? markRaw(ctx.map) : null,
    kakao: ctx?.kakao ? markRaw(ctx.kakao) : null,
  }
}

async function loadDensity(id, seq) {
  const pushesBefore = densityPushes
  try {
    const res = await getAlertDensity(id, { suppressToast: true })
    if (!res) {
      endReleased(id)
      if (isLatest(seq)) {
        alert.value = null
        densityCells.value = []
      }
      return
    }
    if (!isLatest(seq) || isEnded(id) || releasedInSearch(id)) return
    if (densityPushes !== pushesBefore) return
    densityCells.value = Array.isArray(res.cells) ? res.cells : []
  } catch (err) {
    if (err?.status === 404 || err?.code === 'ALERT_NOT_FOUND') {
      endReleased(id)
      if (isLatest(seq)) {
        alert.value = null
        densityCells.value = []
      }
      return
    }
    if (isLatest(seq) && densityPushes === pushesBefore) densityCells.value = []
  }
}

const realtime = useRealtime({
  mode: 'public',
  alertId: () => alert.value?.alertId ?? null,
  onEvent(msg) {
    if (!msg) return
    if (msg.type === 'DENSITY_UPDATED' && Number(msg.alertId) === Number(alert.value?.alertId)) {
      densityPushes += 1
      densityCells.value = Array.isArray(msg.cells) ? msg.cells : []
    }
    if (msg.type === 'ALERT_RELEASED' && Number(msg.alertId) === Number(alert.value?.alertId)) {
      endReleased(msg.alertId)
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
        // 404는 해제라 수색도 멈추고, 그 밖의 종료(만료 등)는 화면만 닫는다
        if (!latest) endReleased(currentId)
        else markEnded(currentId)
        alert.value = null
        densityCells.value = []
        realtime.stop()
        return
      }
      const pushesBefore = densityPushes
      const res = await getAlertDensity(currentId, { suppressToast: true })
      if (
        res &&
        Number(alert.value?.alertId) === Number(currentId) &&
        densityPushes === pushesBefore
      ) {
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
  releasedHere.value = search.releasedAlertIds.has(Number(id))
  try {
    const data = await getAlert(id)
    if (!data) endReleased(id) // 늦게 온 404라도 종료된 사실은 남긴다
    if (!isLatest(seq) || isEnded(id) || releasedInSearch(id)) return
    alert.value = data
    releasedHere.value = true // 보던 경보가 뒤에 사라지면 해제된 것이다
    search.alertId = data.alertId
    // 발길을 기다리는 동안에도 해제를 바로 받도록 로딩을 끝내고 실시간 연결부터 연다
    loading.value = false
    realtime.start()
    await loadDensity(data.alertId, seq)
  } catch {
    if (isLatest(seq)) failed.value = true
  } finally {
    if (isLatest(seq)) loading.value = false
  }
}
watch(() => route.params.id, load, { immediate: true })

// 이전 요청의 늦은 404나 수색 참여 중 확인한 해제도 현재 표시 중인 경보에 반영한다.
watch(
  () =>
    alert.value != null &&
    (isEnded(alert.value.alertId) || releasedInSearch(alert.value.alertId)),
  (ended) => {
    if (ended) {
      alert.value = null
      densityCells.value = []
      realtime.stop()
    }
  },
)

const person = computed(() => alert.value?.missingPerson)
const extractFailed = computed(() => alert.value?.appearance?.extractStatus === 'FAILED')
const rawTitle = computed(() =>
  alert.value?.source === 'SAFE182' ? '안전Dream 등록 내용' : '경보 문자 원문',
)
// 원문에서 옷차림으로 읽은 말에 밑줄을 긋는다. 원문 글자는 바꾸지 않는다
const rawParts = computed(() => {
  const raw = alert.value?.rawMessage ?? ''
  const a = alert.value?.appearance
  const words = [a?.top?.text, a?.bottom?.text, a?.shoes?.text].filter(Boolean)
  const parts = []
  let rest = raw
  while (rest) {
    const hit = words
      .map((w) => ({ w, at: rest.indexOf(w) }))
      .filter((h) => h.at >= 0)
      .toSorted((x, y) => x.at - y.at || y.w.length - x.w.length)[0]
    if (!hit) {
      parts.push({ text: rest })
      break
    }
    if (hit.at) parts.push({ text: rest.slice(0, hit.at) })
    parts.push({ text: hit.w, mark: true })
    rest = rest.slice(hit.at + hit.w.length)
  }
  return parts
})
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
    ? [{ lat: alert.value.lastSeenLat, lng: alert.value.lastSeenLng, type: 'alert', caption: '마지막 목격' }]
    : [],
)
</script>

<template>
  <div class="bar">
    <button type="button" class="back" aria-label="뒤로" @click="goBack(router, { name: 'home' })">
      ←
    </button>
    <h1 class="title">
      <template v-if="alert">
        {{ nameText(person) }} ({{ genderText(person) }}, {{ ageText(person) }})
      </template>
      <template v-else>실종자 상세</template>
    </h1>
    <TestBadge v-if="alert?.isTest" />
    <SourceBadge v-else-if="alert" :sources="alert.sources" />
  </div>

  <DetailSkeleton v-if="loading && !alert" />
  <template v-else-if="failed">
    <p class="sub">경보를 불러오지 못했어요.</p>
    <AppButton variant="ghost" @click="load">다시 시도</AppButton>
  </template>
  <section v-else-if="!alert" class="ended">
    <h2 class="ttl">{{ releasedHere ? '경보가 해제됐어요' : '종료되었거나 없는 경보예요' }}</h2>
    <p v-if="releasedHere">
      이 경보의 사진과 옷차림은 더 볼 수 없어요.<br />
      이동 기록도 지워요.
    </p>
    <AppButton variant="on" @click="goRoot(router, { name: 'home' })">다른 경보 보기</AppButton>
  </section>

  <div v-else class="detail">
    <Figure3D
      :key="alert.alertId"
      :appearance="alert.appearance"
      :age="person?.age ?? null"
      :photo-url="person?.photoUrl"
    />

    <dl class="last-seen">
      <dt>마지막 목격</dt>
      <dd>
        <b>{{ alert.lastSeenAddr || '장소 미상' }}</b>
        <span v-if="precisionBadge(precision)" class="sub">{{ precisionBadge(precision) }}</span>
        <span class="sub">
          {{ person?.missingAt ? missingAtText(person) : '시각은 등록되지 않았어요' }}
        </span>
      </dd>
    </dl>

    <!-- 원문은 접지 않는다. 추출이 실패하면 테두리로 강조한다 (FR-010) -->
    <section class="message" :class="{ strong: extractFailed }">
      <h2>{{ rawTitle }}</h2>
      <!-- prettier-ignore -->
      <p><template v-for="(part, i) in rawParts" :key="i"><u v-if="part.mark">{{ part.text }}</u><template v-else>{{ part.text }}</template></template></p>
    </section>

    <div class="report">
      <span>비슷한 사람을 보셨나요?</span>
      <ReportButton class="report-btn" :alert-id="alert.alertId" aria-label="비슷한 사람 제보하기">
        제보하기
      </ReportButton>
    </div>

    <section v-if="hasCoords" class="mini-map">
      <h2>이웃들이 지나간 길</h2>
      <KakaoMap
        :center="miniMapCenter"
        :level="precision === 'REGION' ? 8 : 3"
        :height="190"
        :markers="miniMapMarkers"
        :label="precision === 'REGION' ? PRECISION_TEXT.REGION : ''"
        @ready="onMapReady"
      >
        <template #layers>
          <ApproxAreaLayer :map="mapCtx.map" :kakao="mapCtx.kakao" :center="approxCenter" />
          <DensityLayer
            :map="mapCtx.map"
            :kakao="mapCtx.kakao"
            :cells="densityCells"
            :show-legend="false"
            :auto-fit="precision !== 'REGION'"
            :fit-key="alert.alertId"
          />
        </template>
      </KakaoMap>
      <DensityLegend />
      <RouterLink
        :to="{ name: 'status', query: { alertId: String(alert.alertId) } }"
        class="more-link"
      >
        지도 크게 보기 →
      </RouterLink>
    </section>
    <section v-else class="no-coords" role="note">
      <h2>위치 정보 없음</h2>
      <p class="sub">
        경보 문자에서 목격 장소를 지도 좌표로 찾지 못해 지도와 거리 표시를 하지 않아요. 원문의 장소 설명을 참고해 주세요.
      </p>
    </section>

    <p class="sub">
      수색에 참여하려면 로그인과 위치 허용이 필요해요.<br />
      언제든 그만둘 수 있어요.
    </p>
    <p class="sub">
      출처: {{ alert.sourceLabel }} · {{ timeAgo(alert.issuedAt) }} 발령
      <span v-if="fromPolice" class="credit">자료 출처: 경찰청</span>
    </p>

    <!-- 002 수색 시작, 004 112 버튼 (FR-017). 숨긴 수집 경보의 새 참여 불가 안내는 SearchJoinAction이 맡는다 -->
    <div class="actions" data-slot="search-report-112">
      <SearchJoinAction
        :alert-id="alert.alertId"
        :initial-alert="alert"
        @alert-released="markEnded"
      >
        <template #side>
          <Call112Button class="call" :alert="alert">112 신고</Call112Button>
        </template>
      </SearchJoinAction>
    </div>
  </div>
</template>

<style scoped>
.back {
  min-width: var(--tap);
  font-size: 22px;
}
.back:focus-visible,
.more-link:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: 2px;
  border-radius: 8px;
}
.title {
  flex: 1;
  margin: 0;
  font-size: 17px;
  overflow-wrap: anywhere;
}
.detail {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
  /* 하단 고정 버튼에 마지막 내용이 가리지 않게 비운다 */
  padding-bottom: calc(76px + env(safe-area-inset-bottom, 0px));
}
.detail h2 {
  margin: 0;
  font-size: 15px;
}
.ended {
  padding-top: 20dvh;
  text-align: center;
}
.ended p {
  margin: 0 0 20px;
}
.last-seen {
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr);
  gap: 12px;
  margin: 0;
  padding-top: 14px;
  border-top: 1px solid var(--line);
  overflow-wrap: anywhere;
}
.last-seen dt {
  color: var(--mute);
  font-size: 13px;
  line-height: 24px;
}
.last-seen dd {
  display: grid;
  margin: 0;
}
.message {
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--bg);
  font-size: 14px;
}
.message.strong {
  border-color: var(--on);
}
.message p {
  margin: 4px 0 0;
  white-space: pre-line;
  overflow-wrap: anywhere;
}
.message u {
  font-weight: 700;
  text-underline-offset: 3px;
}
.report {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.report-btn {
  flex: none;
  width: auto;
  min-height: var(--tap);
  margin-top: 0;
  padding: 0 18px;
}
.mini-map {
  display: grid;
  gap: 8px;
}
.more-link {
  justify-self: center;
  display: inline-flex;
  align-items: center;
  min-height: var(--tap);
  color: var(--brand);
  font-size: 14px;
  font-weight: 700;
  text-decoration: none;
}
.no-coords {
  display: grid;
  gap: 6px;
  padding: 12px;
  border: 1px dashed var(--line);
  border-radius: 12px;
}
.credit {
  display: block;
}
.actions {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: var(--z-tabbar);
  max-width: 480px;
  margin: 0 auto;
  padding: 10px 18px calc(10px + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid var(--line);
  background: var(--card);
}
.call {
  flex: none;
  width: 104px;
}
</style>
