<script setup>
// 운영 도구. 시연하는 동안 볼 일이 적은 관리 기능을 모았다: 출처 상태(003 FR-022), 공개 전 확인(FR-010),
// 목록에서 사라진 경보(FR-018b), 같은 사람 경보 묶기(FR-019a), 해제 이력(005 FR-020), 시연용 이웃 발길(004 FR-027), 시연 휴대폰(007 FR-012)
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getAdminAlertList, getAdminDashboard } from '@/api/admin'
import SkeletonList from '@/components/skeleton/SkeletonList.vue'
import SyncStatusPanel from '@/components/admin/SyncStatusPanel.vue'
import SyntheticTracksPanel from '@/components/admin/SyntheticTracksPanel.vue'
import DemoDevicePanel from '@/components/admin/DemoDevicePanel.vue'
import PendingAlertReview from '@/components/admin/PendingAlertReview.vue'
import HiddenAlertList from '@/components/admin/HiddenAlertList.vue'
import IncidentLinkPanel from '@/components/admin/IncidentLinkPanel.vue'
import ReleaseResult from '@/components/admin/ReleaseResult.vue'
import ReleaseHistoryPanel from '@/components/admin/ReleaseHistoryPanel.vue'

const REFRESH_MS = 30000

const route = useRoute()
const router = useRouter()

const alerts = ref([])
const dashboard = ref(null)
const alertsLoaded = ref(false)
const dashboardLoaded = ref(false)
// 005 마지막 해제 결과. 해제된 경보는 목록에서 빠지므로 결과와 다시 시도 버튼은 여기 남긴다
const lastRelease = ref(null)
const historyKey = ref(0)
let refreshTimer = null

const pendingAlerts = computed(() => alerts.value.filter((a) => a.visibility === 'PENDING_REVIEW'))
const hiddenAlerts = computed(() => alerts.value.filter((a) => a.visibility?.startsWith('HIDDEN_')))
const collectedAlerts = computed(() => alerts.value.filter((a) => !a.isTest))
const testAlerts = computed(() => alerts.value.filter((a) => a.isTest && a.lastSeenLat != null))

const TABS = computed(() => [
  { key: 'pending', label: '공개 전 확인', count: pendingAlerts.value.length },
  { key: 'hidden', label: '목록에서 사라진 경보', count: hiddenAlerts.value.length },
  { key: 'incident', label: '같은 사람 경보 묶기' },
  { key: 'releases', label: '해제 이력' },
])
const tab = computed(() =>
  TABS.value.some((t) => t.key === route.query.tab) ? route.query.tab : 'pending',
)
const openTab = (key) => router.replace({ query: { ...route.query, tab: key } })

async function loadAlerts() {
  try {
    alerts.value = (await getAdminAlertList(null, { suppressToast: true })) ?? []
  } catch {
    // 보던 목록을 그대로 두고 다음 차례에 다시 불러온다
  } finally {
    alertsLoaded.value = true
  }
}

async function loadDashboard() {
  try {
    dashboard.value = await getAdminDashboard({ suppressToast: true })
  } catch {
    // 기존 값 유지
  } finally {
    dashboardLoaded.value = true
  }
}

const reload = () => Promise.all([loadAlerts(), loadDashboard()])

async function onReleased(res) {
  lastRelease.value = res ?? null
  historyKey.value++
  await reload()
}

// 결과 표시와 이력은 같은 해제를 보여 주므로 한쪽이 바뀌면 다른 쪽도 맞춘다
function syncResult(items) {
  const releases = lastRelease.value?.releases
  if (!releases) return
  const byId = new Map(items.map((item) => [item.releaseId, item]))
  lastRelease.value = {
    ...lastRelease.value,
    releases: releases.map((r) => byId.get(r.releaseId) ?? r),
  }
}

// 360px에서는 탭이 한 줄에 다 들어가지 않는다. 오른쪽에 더 있으면 끝을 흐리게 해 알린다(003 FR-023)
const tabsEl = ref(null)
const tabsMore = ref(false)
let tabsObserver = null

function updateTabsMore() {
  const el = tabsEl.value
  tabsMore.value = !!el && el.scrollLeft + el.clientWidth < el.scrollWidth - 1
}

watch(tab, async () => {
  await nextTick()
  tabsEl.value?.querySelector('.tab.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
})
watch(TABS, () => nextTick(updateTabsMore))

onMounted(() => {
  reload()
  refreshTimer = setInterval(reload, REFRESH_MS)
  tabsObserver = new ResizeObserver(updateTabsMore)
  tabsObserver.observe(tabsEl.value)
})
onBeforeUnmount(() => {
  clearInterval(refreshTimer)
  tabsObserver?.disconnect()
})
</script>

<template>
  <div class="tools">
    <aside>
      <div class="panel">
        <SyncStatusPanel
          :sources="dashboard?.sources ?? []"
          :updated-at="dashboard?.updatedAt ?? null"
          :loading="!dashboardLoaded"
        />
      </div>
      <div class="panel"><SyntheticTracksPanel :alerts="testAlerts" /></div>
      <DemoDevicePanel />
    </aside>

    <section class="panel main">
      <div
        ref="tabsEl"
        class="tabs"
        :class="{ more: tabsMore }"
        role="tablist"
        aria-label="운영 도구"
        @scroll.passive="updateTabsMore"
      >
        <button
          v-for="t in TABS"
          :key="t.key"
          type="button"
          role="tab"
          class="tab"
          :class="{ on: tab === t.key }"
          :aria-selected="tab === t.key"
          @click="openTab(t.key)"
        >
          {{ t.label }}<span v-if="t.count" class="count">{{ t.count }}</span>
        </button>
      </div>

      <ReleaseResult
        v-if="lastRelease"
        :result="lastRelease"
        @close="lastRelease = null"
        @retried="historyKey++"
      />
      <ReleaseHistoryPanel
        v-if="tab === 'releases'"
        :refresh-key="historyKey"
        @retried="(item) => syncResult([item])"
        @refreshed="syncResult"
      />
      <SkeletonList v-else-if="!alertsLoaded" label="경보 목록을 불러오는 중" />
      <PendingAlertReview v-else-if="tab === 'pending'" :alerts="pendingAlerts" @changed="reload" />
      <HiddenAlertList
        v-else-if="tab === 'hidden'"
        :alerts="hiddenAlerts"
        :all-alerts="alerts"
        @select-alert="(id) => router.push({ name: 'admin', query: { alert: id } })"
        @released="onReleased"
      />
      <IncidentLinkPanel v-else :alerts="collectedAlerts" @changed="reload" />
    </section>
  </div>
</template>

<style scoped>
.tools {
  display: grid;
  grid-template-columns: 360px minmax(0, 1fr);
  gap: 20px;
  align-items: start;
  max-width: 1440px;
  margin: 0 auto;
  padding: 20px var(--admin-gutter) 32px;
}
aside {
  display: grid;
  gap: 20px;
  min-width: 0;
}
.panel {
  min-width: 0;
  padding: 18px;
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  background: var(--card);
}
.main {
  display: grid;
  gap: 14px;
}
/* 좁은 화면에서는 한 줄로 두고 옆으로 밀어 본다 */
.tabs {
  display: flex;
  gap: 4px;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: none;
  border-bottom: 1px solid var(--line);
}
/* 마스크는 불투명도만 쓰므로 글자색을 그대로 쓴다 */
.tabs.more {
  mask-image: linear-gradient(to right, currentColor calc(100% - 40px), transparent);
}
.tab {
  flex: none;
  min-height: 48px;
  padding: 0 14px;
  border: 0;
  border-bottom: 3px solid transparent;
  background: none;
  color: var(--mute);
  font-size: 15px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
}
.tab.on {
  border-bottom-color: var(--brand);
  color: var(--on-ink);
}
.tab:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: -2px;
}
.count {
  margin-left: 6px;
  padding: 0 7px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--ink);
  font-size: 12px;
}
@media (max-width: 1000px) {
  .tools {
    grid-template-columns: minmax(0, 1fr);
  }
  .main {
    order: -1;
  }
}
</style>
