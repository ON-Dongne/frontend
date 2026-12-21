<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { getMe, getMySearches } from '@/api/users'
import { getAlerts } from '@/api/alerts'
import { useUserStore } from '@/stores/user'
import { useSearchStore } from '@/stores/search'
import { monthDay, clockTime, personLabel } from '@/utils/format'
import AppTag from '@/components/common/AppTag.vue'
import AppButton from '@/components/common/AppButton.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import StatePanel from '@/components/common/StatePanel.vue'

const router = useRouter()
const user = useUserStore()
const search = useSearchStore()

const loading = ref(true)
const loadError = ref('')
const history = ref(null)
const activeAlertsById = ref(new Map())

function formatDuration(seconds = 0) {
  const sec = Math.max(0, Number(seconds))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  if (h > 0) return `${h}시간 ${m}분`
  if (m > 0) return `${m}분 ${s}초`
  return `${s}초`
}

function formatDistance(meters = 0) {
  const m = Math.max(0, Number(meters))
  if (m >= 1000) return `${(m / 1000).toFixed(2)}km`
  return `${m}m`
}

const totalDistanceLabel = computed(() => formatDistance(history.value?.totalDistanceM ?? 0))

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
    return {
      ...item,
      kind: 'PURGED',
      to: null,
      title: '동선 파기됨',
      subtitle: '',
      tagLabel: '동선 파기됨',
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

onMounted(loadMyData)
</script>

<template>
  <PageHeader title="마이">
    <template #right>
      <span class="sub">{{ user.me?.nickname || '이웃' }}</span>
    </template>
  </PageHeader>

  <StatePanel v-if="loading" variant="loading" title="불러오는 중…" />

  <StatePanel
    v-else-if="loadError"
    variant="error"
    title="기록을 불러오지 못했어요"
    :description="loadError"
  >
    <AppButton variant="ghost" @click="loadMyData">다시 시도</AppButton>
  </StatePanel>

  <template v-else-if="history">
    <section class="card stats" aria-label="누적 수색 요약">
      <div class="stat-item">
        <div class="big">{{ history.totalCompletedCount ?? 0 }}회</div>
        <p class="sub">수색 완료</p>
      </div>
      <div class="stat-item">
        <div class="big">{{ totalDistanceLabel }}</div>
        <p class="sub">누적 이동 거리</p>
      </div>
    </section>

    <h2 class="section-title">수색 기록</h2>

    <StatePanel
      v-if="!viewItems.length"
      variant="empty"
      title="아직 수색 기록이 없습니다"
      description="수색에 참여하고 종료하면 이곳에 횟수와 거리가 기록됩니다."
    />

    <ul v-else class="history-list">
      <li v-for="item in viewItems" :key="item.sessionId" class="history-item">
        <RouterLink v-if="item.to" :to="item.to" class="history-row interactive">
          <div class="row-main">
            <span class="row-title">{{ item.title }}</span>
            <span v-if="item.subtitle" class="sub row-sub">{{ item.subtitle }}</span>
            <span class="sub row-meta">
              {{ monthDay(item.startedAt) }} {{ clockTime(item.startedAt) }},
              {{ formatDuration(item.durationSeconds) }},
              {{ formatDistance(item.distanceM) }}
            </span>
          </div>
          <AppTag :tone="item.tagTone">{{ item.tagLabel }}</AppTag>
        </RouterLink>

        <div v-else class="history-row purged">
          <div class="row-main">
            <span class="row-title muted-text">{{ item.title }}</span>
            <span class="sub row-meta">
              {{ monthDay(item.startedAt) }} {{ clockTime(item.startedAt) }},
              {{ formatDuration(item.durationSeconds) }},
              {{ formatDistance(item.distanceM) }}
            </span>
          </div>
          <span class="purged-tag">{{ item.tagLabel }}</span>
        </div>
      </li>
    </ul>
  </template>

  <AppButton variant="ghost" class="mt logout-btn" @click="logout">로그아웃</AppButton>
</template>

<style scoped>
.stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.stat-item .big {
  font-size: 26px;
  line-height: 1.2;
}
.section-title {
  font-size: 16px;
  font-weight: 700;
  margin: 18px 0 8px;
}
.history-list {
  list-style: none;
  margin: 0;
  padding: 0;
  border-top: 1px solid var(--line);
}
.history-item {
  border-bottom: 1px solid var(--line);
}
.history-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: var(--tap);
  padding: 12px 4px;
  color: inherit;
  text-decoration: none;
}
.history-row.interactive:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: -2px;
  border-radius: 8px;
}
.history-row.purged {
  cursor: default;
}
.row-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.row-title {
  font-size: 15px;
  font-weight: 700;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.muted-text {
  color: var(--mute);
}
.row-sub,
.row-meta {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.purged-tag {
  display: inline-block;
  font-size: 12px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 99px;
  background: var(--bg);
  color: var(--mute);
  white-space: nowrap;
  flex-shrink: 0;
}
.logout-btn {
  border: 1px solid var(--line);
}
</style>
