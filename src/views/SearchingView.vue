<script setup>
import { ref, shallowRef, markRaw, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getAlert } from '@/api/alerts'
import { useSearchStore } from '@/stores/search'
import { useUserStore } from '@/stores/user'
import { useSearchTracker } from '@/composables/useSearchTracker'
import { useRealtime } from '@/composables/useRealtime'
import { useRoadFootprints } from '@/composables/useRoadFootprints'
import { nameText, durationText, metersText } from '@/utils/format'
import { closeTo, goBack, goRoot, openScreen } from '@/utils/navigation'
import { lastSeenCaption } from '@/utils/coordPrecision'
import KakaoMap from '@/components/common/KakaoMap.vue'
import SearchPathLayer from '@/components/search/SearchPathLayer.vue'
import DensityLayer from '@/components/search/DensityLayer.vue'
import DensityLegend from '@/components/search/DensityLegend.vue'
import MapAttribution from '@/components/search/MapAttribution.vue'
import RoadFootprintLayer from '@/components/search/RoadFootprintLayer.vue'
import ReportButton from '@/components/alert/ReportButton.vue'
import Call112Button from '@/components/alert/Call112Button.vue'
import PersonPhoto from '@/components/alert/PersonPhoto.vue'
import AppButton from '@/components/common/AppButton.vue'
import ModalSheet from '@/components/common/ModalSheet.vue'
import AppTag from '@/components/common/AppTag.vue'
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
const confirmOpen = ref(false)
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

const progressLabel = computed(() => {
  const startedAt = search.session?.startedAt
  const sec = startedAt
    ? Math.max(0, Math.floor((nowMs.value - new Date(startedAt).getTime()) / 1000))
    : 0
  return `${durationText(sec)} · ${metersText(search.session?.distanceM ?? 0)}`
})

const headerTitle = computed(() =>
  search.alertSummary
    ? `${nameText(search.alertSummary.missingPerson)} 찾는 중`
    : `경보 #${targetAlertId.value} 찾는 중`,
)

// 걸으면서 바로 알아볼 수 있게 옷차림과 생김새를 두 줄로 줄인다
const outfitLine = computed(() => {
  const a = search.alertSummary?.appearance
  return [a?.top?.text, a?.bottom?.text, a?.shoes?.text].filter(Boolean).join(' · ')
})
const bodyLine = computed(() => {
  const a = search.alertSummary?.appearance
  const body = a?.bodyType?.text
  return [
    a?.heightCm && `${a.heightCm}cm`,
    body && (body.includes('체형') ? body : `${body} 체형`),
    a?.features,
  ]
    .filter(Boolean)
    .join(' · ')
})

// 버튼까지 한 화면에 들어오게 남는 높이만큼 지도를 키운다
const mapHeight = Math.min(480, Math.max(240, window.innerHeight - 430))

function moveToMe() {
  const { map, kakao } = mapCtx.value
  if (!map || !kakao || !search.currentCoords) return
  map.panTo(new kakao.maps.LatLng(search.currentCoords.lat, search.currentCoords.lng))
}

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
      caption: lastSeenCaption(search.alertSummary.coordPrecision),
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

const footprints = useRoadFootprints({
  alert: () => search.alertSummary,
  onGone: handleAlertReleasedLocally,
})
const { mode, roadStatus, cells, lines, offRoadCells, pieces, attribution } = footprints
// 걸을 때는 내 둘레의 안 간 골목만 진하게 보인다. 이 위치를 서버로 따로 보내지 않는다
const NEAR_M = 130
const near = computed(() => search.currentCoords && { ...search.currentCoords, radiusM: NEAR_M })

function handleAlertReleasedLocally(alertId) {
  search.handleAlertReleased(alertId)
  if (Number(alertId) === targetAlertId.value) {
    footprints.clear()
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
    if (msg.type === 'DENSITY_UPDATED') footprints.apply(msg)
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
      await footprints.reload()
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
    await goRoot(router, { name: 'status', query: { alertId: String(alertId) } })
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

// 확인 창에서 '마치고 저장하기'를 누른 때가 수색 종료다. 창이 떠 있는 동안은 계속 기록한다
async function handleFinish() {
  confirmOpen.value = false
  if (finishing.value || !search.session) return
  const sessionId = Number(search.session.sessionId)
  const alertId = targetAlertId.value
  const remainingPoints = tracker.drainForFinish(sessionId)
  realtime.stop()
  footprints.clear()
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
  footprints.clear()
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
      await closeTo(router, { name: 'alert-detail', params: { id: alertId } })
      return
    }

    if (Number(active.alertId) !== alertId) {
      otherActiveAlertId.value = Number(active.alertId)
      return
    }

    search.applyServerSession(active, alert)
    await tracker.ensureTracking(active, alert)
    // 길 응답이 늦어도 112, 제보, 수색 마치기와 해제 알림은 바로 쓸 수 있어야 해서 기다리지 않는다
    if (!releasedNotice.value) {
      realtime.start()
      footprints.open(alertId)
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
      footprints.clear()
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
  <StatePanel v-if="loading" variant="loading" title="수색 화면을 불러오고 있어요" />

  <section v-else-if="releasedNotice" class="released" role="status">
    <h1 class="ttl">경보가 해제됐어요</h1>
    <p>함께 찾아 주셔서 고마워요</p>
    <ul>
      <li><i aria-hidden="true">✓</i>위치 기록을 멈췄어요</li>
      <li><i aria-hidden="true">✓</i>이 휴대폰의 이동 경로를 비웠어요</li>
      <li><i aria-hidden="true">✓</i>실종자 사진과 정보는 더 보이지 않아요</li>
      <li><i aria-hidden="true">·</i>참여 시간과 거리만 마이에 남아요</li>
    </ul>
    <div class="actions">
      <AppButton variant="on" @click="goRoot(router, { name: 'my' })">마이에서 확인하기</AppButton>
      <AppButton variant="ghost" @click="goRoot(router, { name: 'home' })">홈으로</AppButton>
    </div>
  </section>

  <StatePanel
    v-else-if="endedNotice"
    variant="notice"
    heading-tag="h1"
    title="이미 종료된 수색입니다"
    description="수색 현황에서 전체 진행 상황을 확인할 수 있습니다."
  >
    <AppButton
      variant="on"
      @click="goRoot(router, { name: 'status', query: { alertId: String(targetAlertId) } })"
    >
      수색 현황으로 이동
    </AppButton>
  </StatePanel>

  <StatePanel
    v-else-if="finishing"
    variant="loading"
    heading-tag="h1"
    title="수색 기록을 저장하고 있어요"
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
    <AppButton variant="ghost" @click="goRoot(router, { name: 'status' })">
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
    <AppButton variant="ghost" @click="goRoot(router, { name: 'home' })">
      홈으로 돌아가기
    </AppButton>
  </StatePanel>

  <template v-else-if="search.session">
    <header class="top">
      <button type="button" class="back" @click="goBack(router, { name: 'home' })">← 나가기</button>
      <h1>{{ headerTitle }}</h1>
      <AppTag v-if="search.signalIssue">
        {{ search.signalIssue.reason === 'DENIED' ? '위치 꺼짐' : '신호 확인 중' }}
      </AppTag>
      <AppTag v-else tone="ok">위치 기록 중</AppTag>
    </header>

    <div v-if="search.alertSummary" class="target">
      <PersonPhoto class="photo" :url="search.alertSummary.missingPerson?.photoUrl" />
      <div>
        <b>{{ outfitLine || '경보에 옷차림이 없어요' }}</b>
        <p v-if="bodyLine">{{ bodyLine }}</p>
      </div>
      <button
        type="button"
        class="link"
        @click="openScreen(router, { name: 'alert-detail', params: { id: targetAlertId } })"
      >
        옷차림 보기
      </button>
    </div>

    <p v-if="signalNotice" class="warn" role="status">{{ signalNotice }}</p>
    <p v-else-if="search.poorAccuracy" class="warn" role="status">
      GPS 오차가 50m를 넘어 정확도 회복 전까지 경로 기록에서 제외됩니다.
    </p>

    <div class="map-area">
      <KakaoMap
        :center="mapCenter"
        :level="4"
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
            :my-road="search.myRoad"
          />
          <DensityLayer v-else :map="mapCtx.map" :kakao="mapCtx.kakao" :cells="cells" />
          <SearchPathLayer
            v-if="mode === 'CELLS' || !search.myRoad"
            :map="mapCtx.map"
            :kakao="mapCtx.kakao"
            :segments="search.segments"
          />
          <MapAttribution :attribution="attribution" />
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
      <span class="progress">{{ progressLabel }}</span>
      <button v-if="mapCtx.map && search.currentCoords" type="button" class="me" @click="moveToMe">
        내 위치
      </button>
    </div>

    <DensityLegend
      :mode="mode"
      :road-status="roadStatus"
      :show-off-road="offRoadCells.length > 0"
      show-mine
    />

    <p class="guide">비슷한 분을 봐도 다가가지 말고 알려 주세요</p>
    <div data-slot="report-112-actions">
      <Call112Button :alert="actionAlert" />
      <div class="pair">
        <ReportButton :alert-id="actionAlert.alertId" />
        <AppButton variant="outline" :disabled="finishing" @click="confirmOpen = true">
          수색 마치기
        </AppButton>
      </div>
    </div>

    <ModalSheet :open="confirmOpen" label="수색 마치기 확인" @close="confirmOpen = false">
      <div class="confirm">
        <div class="confirm-head">
          <h2>수색을 마칠까요?</h2>
          <button type="button" @click="confirmOpen = false">닫기</button>
        </div>
        <b>{{ progressLabel }}</b>
        <p>지나온 길이 이웃 지도에 더해져요.<br />누가 걸었는지는 표시하지 않아요.</p>
        <AppButton variant="on" @click="handleFinish">마치고 저장하기</AppButton>
        <AppButton variant="ghost" @click="confirmOpen = false">계속 찾기</AppButton>
      </div>
    </ModalSheet>
  </template>
</template>

<style scoped>
.top {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: -10px;
}
.top h1 {
  flex: 1;
  margin: 0;
  font-size: 17px;
  overflow-wrap: anywhere;
}
.top .back {
  flex: none;
  font-size: 14px;
  font-weight: 600;
}
.back:focus-visible,
.link:focus-visible,
.me:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: 2px;
  border-radius: 8px;
}
.target {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  padding: 8px 0;
  font-size: 14px;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.target p {
  margin: 0;
}
.photo {
  width: 44px;
  height: 44px;
}
.link {
  display: inline-flex;
  align-items: center;
  min-height: var(--tap);
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  color: var(--brand);
  font-weight: 700;
  text-decoration: none;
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
/* 지도는 화면 폭을 다 쓴다 (MobileLayout의 좌우 여백 18px) */
.map-area {
  position: relative;
  margin: 0 -18px 10px;
}
.map-area > :first-child {
  border-radius: 0;
}
.progress,
.me {
  position: absolute;
  z-index: 2;
  padding: 0 14px;
  border: 0;
  border-radius: 99px;
  background: var(--map-label-bg);
  color: var(--ink);
  font-size: 14px;
  font-weight: 700;
  box-shadow: 0 1px 4px var(--line);
}
.progress {
  left: 14px;
  top: 12px;
  line-height: 34px;
  font-variant-numeric: tabular-nums;
}
.me {
  right: 14px;
  bottom: 28px;
  min-height: var(--tap);
  cursor: pointer;
}
.guide {
  margin: 10px 0 8px;
  color: var(--mute);
  font-size: 13px;
  text-align: center;
}
.pair {
  display: grid;
  grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
  gap: 8px;
  font-size: 14px;
}
.confirm-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.confirm h2 {
  margin: 0;
  font-size: 18px;
}
.confirm-head button {
  min-width: var(--tap);
  min-height: var(--tap);
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--mute);
  font-size: 14px;
  cursor: pointer;
}
.confirm b {
  font-size: 22px;
}
.confirm p {
  margin: 6px 0 8px;
}
.released {
  display: flex;
  flex-direction: column;
  min-height: calc(100dvh - 42px);
  padding-top: 12dvh;
  text-align: center;
}
.released p {
  margin: 0;
  color: var(--mute);
}
.released .actions {
  margin-top: auto;
}
.released ul {
  display: grid;
  gap: 18px;
  margin: 28px 0 40px;
  padding: 22px 18px;
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  background: var(--bg);
  list-style: none;
  font-size: 15px;
  font-weight: 600;
  text-align: left;
}
.released li {
  display: flex;
  gap: 10px;
}
.released i {
  flex: none;
  width: 18px;
  color: var(--ok);
  font-style: normal;
  text-align: center;
}
</style>
