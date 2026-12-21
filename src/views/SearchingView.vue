<script setup>
import { ref, shallowRef, markRaw, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getAlert } from '@/api/alerts'
import { useSearchStore } from '@/stores/search'
import { useUserStore } from '@/stores/user'
import { useSearchTracker } from '@/composables/useSearchTracker'
import { personLabel } from '@/utils/format'
import KakaoMap from '@/components/common/KakaoMap.vue'
import SearchPathLayer from '@/components/search/SearchPathLayer.vue'
import AppButton from '@/components/common/AppButton.vue'
import AppTag from '@/components/common/AppTag.vue'

const route = useRoute()
const router = useRouter()
const user = useUserStore()
const search = useSearchStore()
const tracker = useSearchTracker()

const loading = ref(true)
const syncError = ref(false)
const releasedNotice = ref(false)
const otherActiveAlertId = ref(null)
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

const mapCenter = computed(() => {
  if (search.currentCoords) return search.currentCoords
  const lastSeg = search.segments[search.segments.length - 1]
  const lastPt = lastSeg?.[lastSeg.length - 1]
  if (lastPt) return { lat: lastPt.lat, lng: lastPt.lng }
  if (search.alertSummary?.lastSeenLat && search.alertSummary?.lastSeenLng) {
    return { lat: search.alertSummary.lastSeenLat, lng: search.alertSummary.lastSeenLng }
  }
  return { lat: 37.5006, lng: 127.0364 }
})

const mapMarkers = computed(() => {
  const list = []
  if (search.alertSummary?.lastSeenLat && search.alertSummary?.lastSeenLng) {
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

async function syncSearchingView() {
  loading.value = true
  syncError.value = false
  releasedNotice.value = false
  otherActiveAlertId.value = null
  try {
    await user.restoreAuth()
    if (!user.isAuthenticated && user.authPendingOffline) {
      syncError.value = true
      return
    }

    const alert = await getAlert(targetAlertId.value)
    if (!alert || alert.status !== 'ACTIVE') {
      search.handleAlertReleased(targetAlertId.value)
      releasedNotice.value = true
      return
    }

    const active = await search.restoreActiveSession()
    if (!active) {
      await router.replace({ name: 'alert-detail', params: { id: targetAlertId.value } })
      return
    }

    if (Number(active.alertId) !== targetAlertId.value) {
      otherActiveAlertId.value = Number(active.alertId)
      return
    }

    search.applyServerSession(active, alert)
    await tracker.ensureTracking(active, alert)
  } catch {
    syncError.value = true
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
  () => search.isSearching,
  (active) => {
    if (!active && !loading.value && search.releasedAlertIds.has(targetAlertId.value)) {
      releasedNotice.value = true
    }
  },
)

onBeforeUnmount(() => {
  if (tickId !== null) clearInterval(tickId)
})
</script>

<template>
  <p v-if="loading" class="sub">수색 세션을 불러오는 중…</p>

  <section v-else-if="syncError" class="card">
    <h1 class="ttl">수색 정보를 불러오지 못했습니다</h1>
    <p class="sub">통신이 돌아오면 자동으로 다시 동기화합니다.</p>
    <AppButton variant="on" class="mt" @click="syncSearchingView">다시 시도</AppButton>
  </section>

  <section v-else-if="releasedNotice" class="card">
    <h1 class="ttl">해당 경보가 종료되었습니다</h1>
    <p class="sub">경보가 해제되어 수색과 위치 기록을 즉시 멈추고 임시 데이터를 비웠습니다.</p>
    <AppButton variant="on" class="mt" @click="router.replace({ name: 'home' })">
      홈으로 돌아가기
    </AppButton>
  </section>

  <section v-else-if="otherActiveAlertId != null" class="card">
    <h1 class="ttl">이미 다른 경보를 수색 중입니다</h1>
    <p class="sub">동시에 한 경보만 수색할 수 있습니다. 진행 중인 수색 화면으로 이동해 주세요.</p>
    <AppButton
      variant="on"
      class="mt"
      @click="router.replace({ name: 'searching', params: { id: otherActiveAlertId } })"
    >
      진행 중인 수색(#{{ otherActiveAlertId }})으로 이동
    </AppButton>
  </section>

  <template v-else-if="search.session">
    <div class="bar">
      <b>{{ search.alertSummary ? personLabel(search.alertSummary.missingPerson) : `경보 #${targetAlertId}` }} 수색 중</b>
      <AppTag v-if="search.signalIssue">{{ search.signalIssue.reason === 'DENIED' ? '위치 꺼짐' : '신호 확인 중' }}</AppTag>
      <AppTag v-else tone="ok">기록 중</AppTag>
    </div>
    <p class="sub addr">{{ search.alertSummary?.lastSeenAddr || '현장 주변 수색 진행 중' }}</p>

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
      :height="240"
      :markers="mapMarkers"
      :label="`유효 구간 ${search.segments.length}개 · 기록 ${search.session.validPointCount}점`"
      @ready="onMapReady"
    >
      <template #layers>
        <SearchPathLayer :map="mapCtx.map" :kakao="mapCtx.kakao" :segments="search.segments" />
        <div data-slot="density-layer"></div>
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
      <AppButton variant="danger" href="tel:112">112 신고 연결 (발견했어요)</AppButton>
      <AppButton @click="router.push({ name: 'report', params: { id: targetAlertId } })">
        비슷한 사람 제보하기
      </AppButton>
    </div>
    <!-- 수색 종료 버튼은 서버 종료 API(T040)와 함께 002 US3(T041)에서 붙인다 -->
  </template>
</template>

<style scoped>
.addr {
  margin-top: -8px;
}
.stats {
  display: flex;
  gap: 24px;
  margin: 6px 0 12px;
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
</style>
