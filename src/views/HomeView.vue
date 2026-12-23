<script setup>
// S-01 홈 (001 US1, FR-012~014). 로그인 없이 연다.
// 1) 위치 없이 먼저 불러 진행 중 경보 전체를 최근 발령순으로 보여 준다.
// 2) 위치가 확인되면 반경을 넣어 다시 불러 반경 안의 경보만 거리순으로 바꾼다.
// 거부·실패면 1)의 목록을 지도 없이 보여 주고 위치 켜기를 권한다. 반경 안에 없으면 전국 경보로 이어 준다.
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { getAlerts } from '@/api/alerts'
import { useUserStore } from '@/stores/user'
import { useSearchStore } from '@/stores/search'
import { useAlertFreshness } from '@/composables/useAlertFreshness'
import { useGeolocation } from '@/composables/useGeolocation'
import { usePushAlerts } from '@/composables/usePushAlerts'
import { levelForRadius } from '@/utils/kakaoMap'
import { personLabel, timeAgo } from '@/utils/format'
import KakaoMap from '@/components/common/KakaoMap.vue'
import AppButton from '@/components/common/AppButton.vue'
import LoadingLabel from '@/components/common/LoadingLabel.vue'
import HomeSkeleton from '@/components/skeleton/HomeSkeleton.vue'
import AlertCard from '@/components/alert/AlertCard.vue'
import PushHomeCard from '@/components/push/PushHomeCard.vue'

// 반경 선택은 마이페이지(F22, 001 범위 밖). 고르기 전에는 스토어 기본값 2km를 쓴다.
const router = useRouter()
const user = useUserStore()
const search = useSearchStore()
const { coords, denied, locate } = useGeolocation()
const { state: pushState } = usePushAlerts()

const { begin, isLatest, withoutEnded } = useAlertFreshness()

// 서버 응답을 그대로 그리지 않고, 종료를 확인했거나 수색 중 해제를 받은 경보를 뺀 alerts만 그린다 (US3)
const visible = (list) =>
  withoutEnded(list).filter((a) => !search.releasedAlertIds.has(Number(a.alertId)))
const received = ref([])
const alerts = computed(() => visible(received.value))
const loading = ref(true)
const failed = ref(false)
const located = ref(false)
const asked = ref(false) // 위치 확인을 한 번 마쳤는지
const locating = ref(false)
const locateNote = ref('')
const nationwide = ref(false) // 위치를 켜고도 전국 목록을 보는 중
const nationalCount = ref(null)

// 반경 안에 경보가 없을 때만 전국 수를 센다. 실패하면 수를 빼고 보여 준다
async function countNational() {
  try {
    return visible((await getAlerts({})) ?? []).length
  } catch {
    return null
  }
}

// 늦게 도착한 앞 요청의 응답이 뒤 요청의 결과를 덮지 않게 마지막 요청만 반영한다
async function load(params) {
  const seq = begin()
  try {
    const data = (await getAlerts(params)) ?? []
    const national =
      params.radiusKm && !visible(data).length ? await countNational() : null
    if (!isLatest(seq)) return
    received.value = data
    nationalCount.value = national
    failed.value = false
  } catch {
    if (isLatest(seq)) failed.value = true
  } finally {
    if (isLatest(seq)) loading.value = false
  }
}

const radiusKm = computed(() => user.radiusKm)
const loadNearby = () => load({ ...coords.value, radiusKm: radiusKm.value })
// 위치를 확인한 순간 반경 목록으로 넘어간다. 주변 응답이 오기 전에 전국 목록을 대표 카드·지도에 그리지 않게 비운다
function startNearby() {
  loading.value = true
  received.value = []
  located.value = true
  return loadNearby()
}
const nearby = computed(() => located.value && !nationwide.value)
const reload = () => (nearby.value ? loadNearby() : load({}))

function showNationwide(on) {
  nationwide.value = on
  loading.value = true
  received.value = []
  reload()
}

async function turnOnLocation() {
  if (locating.value) return
  locating.value = true
  locateNote.value = ''
  await locate()
  locating.value = false
  if (denied.value) {
    locateNote.value = '위치를 확인하지 못했어요. 브라우저 설정에서 위치를 허용한 뒤 다시 눌러 주세요.'
    return
  }
  await startNearby()
}

// 반경 목록에서는 가장 가까운 경보를 크게 보여 준다
const first = computed(() => alerts.value[0] ?? null)
const others = computed(() => alerts.value.slice(1))
const latestIssuedAt = computed(() =>
  alerts.value.reduce(
    (max, a) => (max == null || new Date(a.issuedAt) > new Date(max) ? a.issuedAt : max),
    null,
  ),
)
const summary = computed(() =>
  [
    `반경 ${radiusKm.value}km`,
    latestIssuedAt.value && `최근 경보 ${timeAgo(latestIssuedAt.value)}`,
  ]
    .filter(Boolean)
    .join(' · '),
)
const markers = computed(() => [
  { ...coords.value, type: 'me' },
  ...alerts.value
    .filter((a) => a.lastSeenLat != null && a.lastSeenLng != null)
    .map((a) => ({
    lat: a.lastSeenLat,
    lng: a.lastSeenLng,
    type: 'alert',
    alertId: a.alertId,
    label: `${personLabel(a.missingPerson)} 상세 보기`,
  })),
])
// 전국 목록은 길어서 알림 안내를 앞쪽 경보 바로 뒤에 둔다
const BEFORE_PUSH_CARD = 3
const openDetail = (alertId) => router.push({ name: 'alert-detail', params: { id: alertId } })

onMounted(async () => {
  const initial = load({})
  await locate()
  asked.value = true
  if (!denied.value) await startNearby()
  await initial
})
</script>

<template>
  <HomeSkeleton v-if="loading" />

  <template v-else-if="failed">
    <h1 class="ttl">실종경보</h1>
    <p class="sub">경보를 불러오지 못했어요.</p>
    <AppButton variant="ghost" class="mt" @click="reload">다시 시도</AppButton>
  </template>

  <div v-else-if="nearby && !alerts.length" class="none">
    <h1>반경 {{ radiusKm }}km 안에는<br />경보가 없어요</h1>
    <p v-if="nationalCount">지금 전국에서 {{ nationalCount }}명을 찾고 있어요</p>
    <p v-else-if="nationalCount === 0">지금은 전국에 진행 중인 경보가 없어요</p>
    <!-- 알림 켜기가 함께 보일 때는 그쪽을 눈에 띄게 한다 -->
    <AppButton
      v-if="nationalCount !== 0"
      :variant="pushState === 'HIDDEN' || pushState === 'ON' ? 'on' : 'ghost'"
      @click="showNationwide(true)"
    >
      전국 경보 보기
    </AppButton>
    <PushHomeCard />
    <p class="guide">
      비슷한 사람을 보면 다가가지 말고<br />
      112에 알려 주세요
    </p>
  </div>

  <template v-else-if="nearby">
    <h1 class="ttl">내 주변에서 {{ alerts.length }}명을 찾고 있어요</h1>
    <p class="sub">{{ summary }}</p>

    <AlertCard :alert="first" featured />

    <KakaoMap
      class="mt"
      :center="coords"
      :level="levelForRadius(radiusKm)"
      :circle-km="radiusKm"
      :markers="markers"
      :height="180"
      :label="`반경 ${radiusKm}km`"
      @select-marker="openDetail"
    />
    <PushHomeCard />

    <section class="others">
      <div class="others-head">
        <h2>{{ others.length ? `다른 경보 ${others.length}건` : '주변에 다른 경보는 없어요' }}</h2>
        <button type="button" class="text-btn" @click="showNationwide(true)">전국 보기</button>
      </div>
      <AlertCard v-for="a in others" :key="a.alertId" :alert="a" />
    </section>
  </template>

  <template v-else>
    <h1 class="ttl">
      {{ alerts.length ? `지금 전국에서 ${alerts.length}명을 찾고 있어요` : '지금은 진행 중인 경보가 없어요' }}
    </h1>
    <p v-if="alerts.length" class="sub">최근에 올라온 순서예요</p>

    <div v-if="located" class="ask">
      <b>내 주변 경보만 볼까요?</b>
      <button type="button" @click="showNationwide(false)">주변 보기</button>
    </div>
    <div v-else-if="asked" class="ask">
      <b>내 주변 경보만 볼까요?</b>
      <button type="button" :disabled="locating" :aria-busy="locating" @click="turnOnLocation">
        <LoadingLabel :loading="locating" text="위치를 확인하는 중">위치 켜기</LoadingLabel>
      </button>
      <p v-if="locateNote" role="status">{{ locateNote }}</p>
    </div>

    <section v-if="alerts.length" class="list">
      <AlertCard v-for="a in alerts.slice(0, BEFORE_PUSH_CARD)" :key="a.alertId" :alert="a" />
      <PushHomeCard class="push" />
      <AlertCard v-for="a in alerts.slice(BEFORE_PUSH_CARD)" :key="a.alertId" :alert="a" />
    </section>
    <PushHomeCard v-else />
  </template>

  <p v-if="loading || (!failed && !(nearby && !alerts.length))" class="guide">
    비슷한 사람을 보면 다가가지 말고<br />
    112에 알려 주세요
  </p>
</template>

<style scoped>
.others {
  margin-top: 8px;
}
.others-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border-bottom: 1px solid var(--line);
}
.others h2 {
  margin: 0;
  font-size: 15px;
}
.text-btn {
  flex: none;
  min-height: var(--tap);
  padding: 0 4px;
  border: 0;
  background: transparent;
  color: var(--brand);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}
.ask {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 12px;
  padding: 10px 12px 10px 14px;
  border-radius: var(--radius);
  background: var(--gobg);
  color: var(--go-ink);
  font-size: 15px;
}
.ask button {
  min-height: var(--tap);
  padding: 0 18px;
  border: 0;
  border-radius: 12px;
  background: var(--on);
  color: var(--on-fg);
  font-weight: 700;
  cursor: pointer;
}
.ask button:disabled {
  opacity: 0.5;
  cursor: default;
}
.ask button:focus-visible,
.text-btn:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: 2px;
}
.ask p {
  flex-basis: 100%;
  margin: 0;
  font-size: 13px;
}
.list {
  margin-top: 12px;
  border-top: 1px solid var(--line);
}
.list .push {
  margin-bottom: 16px;
}
/* 상단 바와 하단 탭을 뺀 높이의 한가운데에 둔다 */
.none {
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-height: calc(100dvh - 165px - env(safe-area-inset-bottom, 0px));
  text-align: center;
}
.none h1 {
  margin: 0 0 14px;
  font-size: 24px;
  line-height: 1.35;
}
.none > p {
  margin: 0 0 16px;
  color: var(--mute);
}
.none .guide {
  margin: 20px 0 0;
}
.guide {
  margin: 16px 0 0;
  color: var(--mute);
  font-size: 14px;
  text-align: center;
}
</style>
