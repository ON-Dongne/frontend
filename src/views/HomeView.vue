<script setup>
// S-01 홈 (001 US1, FR-012~014). 로그인 없이 연다.
// 1) 위치 없이 먼저 불러 진행 중 경보 전체를 최근 발령순으로 보여 준다.
// 2) 위치가 확인되면 반경을 넣어 다시 불러 반경 안의 경보만 거리순으로 바꾼다.
// 거부·실패면 1)의 목록을 그대로 둔다. useGeolocation의 FALLBACK 좌표는 지도 중심으로만 쓴다(research 2-1).
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { getAlerts } from '@/api/alerts'
import { useUserStore } from '@/stores/user'
import { useAlertFreshness } from '@/composables/useAlertFreshness'
import { useGeolocation } from '@/composables/useGeolocation'
import { levelForRadius } from '@/utils/kakaoMap'
import { personLabel } from '@/utils/format'
import KakaoMap from '@/components/common/KakaoMap.vue'
import AppButton from '@/components/common/AppButton.vue'
import AlertCard from '@/components/alert/AlertCard.vue'

// 반경 선택은 마이페이지(F22, 001 범위 밖). 고르기 전에는 스토어 기본값 2km를 쓴다.
const router = useRouter()
const user = useUserStore()
const { coords, denied, locate } = useGeolocation()

const { begin, isLatest, withoutEnded } = useAlertFreshness()

// 서버 응답을 그대로 그리지 않고, 종료를 확인한 경보를 뺀 alerts만 그린다 (US3)
const received = ref([])
const alerts = computed(() => withoutEnded(received.value))
const loading = ref(true)
const failed = ref(false)
const located = ref(false)

// 늦게 도착한 앞 요청의 응답이 뒤 요청의 결과를 덮지 않게 마지막 요청만 반영한다
async function load(params) {
  const seq = begin()
  try {
    const data = await getAlerts(params)
    if (!isLatest(seq)) return
    received.value = data ?? []
    failed.value = false
  } catch {
    if (isLatest(seq)) failed.value = true
  } finally {
    if (isLatest(seq)) loading.value = false
  }
}

const radiusKm = computed(() => user.radiusKm)
const loadNearby = () => load({ ...coords.value, radiusKm: radiusKm.value })
const reload = () => (located.value ? loadNearby() : load({}))

const nearestKm = computed(() => (located.value ? alerts.value[0]?.distanceKm : null))
const markers = computed(() => [
  ...(located.value ? [{ ...coords.value, type: 'me' }] : []),
  ...alerts.value.map((a) => ({
    lat: a.lastSeenLat,
    lng: a.lastSeenLng,
    type: 'alert',
    alertId: a.alertId,
    label: `${personLabel(a.missingPerson)} 상세 보기`,
  })),
])
const openDetail = (alertId) => router.push({ name: 'alert-detail', params: { id: alertId } })

onMounted(async () => {
  const first = load({})
  await locate()
  if (!denied.value) {
    located.value = true
    await loadNearby()
  }
  await first
})
</script>

<template>
  <div class="bar">
    <b>내 주변 실종경보</b>
    <span class="sub">{{ located ? `반경 ${radiusKm}km` : '위치 확인 전 · 전체' }}</span>
  </div>

  <div v-if="alerts.length" class="banner">
    <span class="dot"></span>진행 중인 실종경보 {{ alerts.length }}건
    <template v-if="nearestKm != null"> · 가장 가까운 곳 {{ nearestKm }}km</template>
  </div>

  <KakaoMap
    class="mt"
    :center="coords"
    :level="levelForRadius(radiusKm)"
    :circle-km="located ? radiusKm : 0"
    :markers="markers"
    :height="220"
    :label="located ? `반경 ${radiusKm}km` : '위치를 확인하지 못해 전체 경보를 보여 줘요'"
    @select-marker="openDetail"
  />

  <p v-if="!located && !loading" class="sub mt">
    위치를 확인하지 못해 최근 발령순으로 보여 줘요. 거리는 표시하지 않아요.
  </p>

  <p v-if="loading" class="sub mt">불러오는 중…</p>
  <div v-else-if="failed" class="mt">
    <p class="sub">경보를 불러오지 못했어요.</p>
    <AppButton variant="ghost" class="mt" @click="reload">다시 시도</AppButton>
  </div>
  <div v-else-if="!alerts.length" class="empty mt">
    <p>현재 진행 중인 경보가 없습니다</p>
    <p v-if="located" class="sub">현재 반경 {{ radiusKm }}km</p>
  </div>
  <AlertCard v-for="a in alerts" :key="a.alertId" :alert="a" />
</template>

<style scoped>
.bar {
  flex-wrap: wrap;
  gap: 4px 8px;
}
.bar b {
  min-width: 0;
}
.banner {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 8px;
  align-items: center;
  padding: 12px 14px;
  border-radius: var(--radius);
  background: var(--onbg);
  color: var(--on);
  font-size: 14px;
  font-weight: 700;
  overflow-wrap: anywhere;
}
.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--on);
  animation: blink 1.4s infinite;
}
@keyframes blink {
  50% {
    opacity: 0.25;
  }
}
.empty {
  padding: 18px 14px;
  border: 1px dashed var(--line);
  border-radius: var(--radius-lg);
  text-align: center;
}
.empty p {
  margin: 0;
}
.empty .sub {
  margin-top: 4px;
}
</style>
