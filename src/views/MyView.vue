<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { getMe, getMySearches } from '@/api/users'
import { getAlerts } from '@/api/alerts'
import { useUserStore } from '@/stores/user'
import { useSearchStore } from '@/stores/search'
import { monthDay, clockTime, personLabel, durationText, metersText } from '@/utils/format'
import { savePendingAction } from '@/utils/pendingAction'
import { goRoot } from '@/utils/navigation'
import AppTag from '@/components/common/AppTag.vue'
import AppButton from '@/components/common/AppButton.vue'
import MySkeleton from '@/components/skeleton/MySkeleton.vue'
import StatePanel from '@/components/common/StatePanel.vue'
import PushMyRow from '@/components/push/PushMyRow.vue'

const router = useRouter()
const user = useUserStore()
const search = useSearchStore()

// 카카오 로그인은 페이지를 떠났다 돌아오므로, 돌아올 곳을 마이로 남겨 둔다
function loginHere() {
  savePendingAction({ type: 'ROUTE', to: '/my' })
  user.openLoginSheet()
}

// 통신 오류로 로그인 확인이 미뤄진 때는 로그인 전으로 보지 않는다
const guest = computed(() => !user.isAuthenticated && !user.authPendingOffline)
const loading = ref(!guest.value)
const loadError = ref('')
const history = ref(null)
const activeAlertsById = ref(new Map())

const totalDistanceLabel = computed(() => metersText(history.value?.totalDistanceM ?? 0))
// 서버가 파기됐다고 알린 기록만 지운 길로 센다
const purgedCount = computed(
  () => (history.value?.items ?? []).filter((i) => i.displayStatus === 'PURGED').length,
)
const keptCount = computed(() => (history.value?.items ?? []).length - purgedCount.value)

const viewItems = computed(() => {
  const items = history.value?.items ?? []
  return items.map((item) => {
    const numericAlertId = item.alertId != null ? Number(item.alertId) : null
    const released = numericAlertId != null && search.releasedAlertIds.has(numericAlertId)
    const matchedAlert =
      numericAlertId != null && !released ? activeAlertsById.value.get(numericAlertId) ?? null : null

    if (item.displayStatus === 'ACTIVE' && numericAlertId != null && !released) {
      return {
        ...item,
        kind: 'ACTIVE',
        to: { name: 'searching', params: { id: numericAlertId } },
        title: matchedAlert ? personLabel(matchedAlert.missingPerson) : `경보 #${numericAlertId}`,
        subtitle: matchedAlert?.lastSeenAddr || '진행 중인 수색으로 이어서 이동합니다',
        tagLabel: '수색 중',
        tagTone: 'ok',
      }
    }

    if (item.displayStatus === 'COMPLETED' && matchedAlert) {
      return {
        ...item,
        kind: 'COMPLETED',
        to: { name: 'alert-detail', params: { id: numericAlertId } },
        title: personLabel(matchedAlert.missingPerson),
        subtitle: matchedAlert.lastSeenAddr || '',
        tagLabel: '종료',
        tagTone: 'on',
      }
    }

    // PURGED 또는 alertId 없음 또는 활성 경보 목록 미일치: 식별 정보 완전 차단 (FR-024)
    const purged = item.displayStatus === 'PURGED'
    return {
      ...item,
      kind: 'PURGED',
      to: null,
      title: purged || released ? '경보가 해제됐어요' : '볼 수 없는 경보예요',
      subtitle: purged
        ? '지나온 길과 실종자 정보를 지웠어요. 날짜와 거리만 남아요.'
        : '실종자 정보는 더 보이지 않아요. 날짜와 거리만 남아요.',
      // 파기가 끝났거나 해제된 기록만 "동선 파기됨". 목록에서만 빠진 기록은 위 통계처럼 아직 남아 있는 길이다
      tagLabel: purged || released ? '동선 파기됨' : '종료',
      tagTone: 'muted',
    }
  })
})

async function loadMyData() {
  loading.value = true
  loadError.value = ''
  try {
    if (!user.me) {
      const meData = await getMe()
      user.setMe(meData)
    }

    const [searchesRes, alertsRes] = await Promise.all([
      getMySearches(),
      getAlerts({}).catch(() => []),
    ])

    history.value = searchesRes ?? { totalCompletedCount: 0, totalDistanceM: 0, items: [] }

    const map = new Map()
    for (const a of alertsRes ?? []) {
      if (a?.alertId != null && !search.releasedAlertIds.has(Number(a.alertId))) {
        map.set(Number(a.alertId), a)
      }
    }
    activeAlertsById.value = map
  } catch (err) {
    history.value = null
    loadError.value = err?.message || '수색 기록을 불러오지 못했습니다.'
  } finally {
    loading.value = false
  }
}

async function logout() {
  await user.logout(router)
}

onMounted(() => {
  if (!guest.value) loadMyData()
})
// 소개 화면에서 로그인을 마치면 바로 기록을 불러온다
watch(
  () => user.isAuthenticated,
  (yes) => {
    if (yes && !loading.value) loadMyData()
  },
)
</script>

<template>
  <section v-if="guest" class="guest">
    <div class="intro">
      <h1>로그인하면 볼 수 있어요</h1>
      <ul>
        <li>참여한 수색과 거리</li>
        <li>참여한 경보가 해제됐는지</li>
        <li>내 이동 기록이 지워졌는지</li>
      </ul>
    </div>
    <AppButton variant="on" @click="loginHere">로그인하기</AppButton>
    <AppButton variant="ghost" @click="goRoot(router, { name: 'home' })">주변 경보 보기</AppButton>
    <PushMyRow />
  </section>

  <MySkeleton v-else-if="loading" />

  <StatePanel
    v-else-if="loadError"
    variant="error"
    heading-tag="h1"
    title="기록을 불러오지 못했어요"
    :description="loadError"
  >
    <AppButton variant="ghost" @click="loadMyData">다시 시도</AppButton>
    <PushMyRow />
  </StatePanel>

  <template v-else-if="history">
    <section class="promise">
      <h1>경보가 해제되면 지나온 길을 지워요</h1>
      <p>남아 있는 내 길 {{ keptCount }}건 · 지운 길 {{ purgedCount }}건</p>
    </section>

    <dl class="stats" aria-label="누적 수색 요약">
      <div>
        <dt>수색</dt>
        <dd>{{ history.totalCompletedCount ?? 0 }}회</dd>
      </div>
      <div>
        <dt>걸은 거리</dt>
        <dd>{{ totalDistanceLabel }}</dd>
      </div>
    </dl>

    <h2 class="section-title">수색 기록</h2>

    <StatePanel
      v-if="!viewItems.length"
      variant="empty"
      title="아직 수색 기록이 없습니다"
      description="수색에 참여하고 종료하면 이곳에 횟수와 거리가 기록됩니다."
    />

    <ul v-else class="history">
      <li v-for="item in viewItems" :key="item.sessionId">
        <component :is="item.to ? RouterLink : 'div'" :to="item.to ?? undefined" class="card">
          <div class="head">
            <b>{{ item.title }}</b>
            <AppTag :tone="item.tagTone">{{ item.tagLabel }}</AppTag>
          </div>
          <p v-if="item.subtitle">{{ item.subtitle }}</p>
          <p class="sub">
            {{ monthDay(item.startedAt) }} {{ clockTime(item.startedAt) }} ·
            {{ durationText(item.durationSeconds) }} · {{ metersText(item.distanceM) }}
          </p>
        </component>
      </li>
    </ul>

    <PushMyRow />
    <AppButton variant="on" @click="goRoot(router, { name: 'home' })">가까운 경보 보기</AppButton>
  </template>

  <button v-if="!guest" type="button" class="back logout" @click="logout">로그아웃</button>
</template>

<style scoped>
.guest {
  padding-top: 12dvh;
}
.intro {
  margin-bottom: 18px;
  padding: 20px 18px;
  border-radius: var(--radius-lg);
  background: var(--bg);
}
.intro h1 {
  margin: 0 0 14px;
  font-size: 20px;
}
.intro ul {
  display: grid;
  gap: 8px;
  margin: 0;
  padding-left: 18px;
}
.intro li::marker {
  color: var(--accent);
}
.promise {
  padding: 16px;
  border-radius: var(--radius-lg);
  background: var(--okbg);
}
.promise h1 {
  margin: 0 0 8px;
  font-size: 16px;
}
.promise p {
  margin: 0;
  color: var(--ok);
  font-weight: 700;
}
.stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin: 14px 0 0;
  padding: 14px 16px;
  border-radius: var(--radius-lg);
  background: var(--bg);
}
.stats dt {
  color: var(--mute);
  font-size: 13px;
}
.stats dd {
  margin: 0;
  font-size: 24px;
  font-weight: 700;
  line-height: 1.3;
}
.section-title {
  margin: 20px 0 8px;
  font-size: 16px;
}
.history {
  margin: 0;
  padding: 0;
  list-style: none;
}
.history p {
  margin: 4px 0 0;
  font-size: 14px;
  overflow-wrap: anywhere;
}
.history .sub {
  font-size: 13px;
}
.history a:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: 2px;
}
.head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  overflow-wrap: anywhere;
}
.head :deep(.muted) {
  background: var(--bg);
  color: var(--mute);
}
.logout {
  display: flex;
  justify-content: center;
  width: 100%;
  margin-top: 8px;
  color: var(--mute);
  font-size: 14px;
}
.logout:focus-visible {
  outline: 2px solid var(--on);
}
</style>
