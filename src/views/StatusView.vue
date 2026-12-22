<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import { getAlerts } from '@/api/alerts'
import { useAlertFreshness } from '@/composables/useAlertFreshness'
import { useSearchStore } from '@/stores/search'
import { useUserStore } from '@/stores/user'
import { personLabel, timeAgo } from '@/utils/format'
import KakaoMap from '@/components/common/KakaoMap.vue'
import SearchJoinAction from '@/components/search/SearchJoinAction.vue'
import AppTag from '@/components/common/AppTag.vue'
import AppButton from '@/components/common/AppButton.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import StatePanel from '@/components/common/StatePanel.vue'

const route = useRoute()
const search = useSearchStore()
const user = useUserStore()
const { withoutEnded, markEnded } = useAlertFreshness()

const alerts = ref([])
const selectedId = ref(null)
const loading = ref(true)
const loadError = ref(false)

const selectedAlert = computed(
  () => alerts.value.find((a) => a.alertId === selectedId.value) ?? alerts.value[0] ?? null,
)

const mapMarkers = computed(() =>
  selectedAlert.value
    ? [{ lat: selectedAlert.value.lastSeenLat, lng: selectedAlert.value.lastSeenLng, type: 'alert' }]
    : [],
)

function formatDuration(seconds = 0) {
  const sec = Math.max(0, Number(seconds))
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return m > 0 ? `${m}분 ${s}초` : `${s}초`
}

function formatDistance(meters = 0) {
  const m = Math.max(0, Number(meters))
  return m >= 1000 ? `${(m / 1000).toFixed(2)}km` : `${m}m`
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

async function loadAlerts() {
  loading.value = true
  loadError.value = false
  try {
    // 상세나 수색에서 종료를 확인한 경보는 늦은 목록 응답에 섞여 와도 뺀다 (001 US3)
    const raw = (await getAlerts({})) ?? []
    alerts.value = withoutEnded(raw).filter((a) => !search.releasedAlertIds.has(Number(a.alertId)))
    syncSelectedId()
    // 고른 경보가 이미 목록에 없으면 남은 복귀 대상을 버려 나중에 엉뚱하게 시작하지 않게 한다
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

// 수색 참여 중 해제를 알게 되면 종료 목록에 남기고 목록을 다시 받는다
function onSearchFoundReleased(alertId) {
  markEnded(alertId)
  loadAlerts()
}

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
  search.lastFinishedSummary = null
})
</script>

<template>
  <PageHeader title="수색 현황">
    <template #right>
      <span class="sub">공개 합산 지도</span>
    </template>
  </PageHeader>

  <section v-if="search.lastFinishedSummary" class="done-banner" role="status">
    <b>수색이 저장되었습니다</b>
    <p class="done-meta">
      이동 거리 {{ formatDistance(search.lastFinishedSummary.distanceM) }}, 참여 시간
      {{ formatDuration(search.lastFinishedSummary.durationSeconds) }}
    </p>
  </section>

  <StatePanel v-if="loading" variant="loading" title="불러오는 중…" />

  <StatePanel
    v-else-if="loadError"
    variant="error"
    title="수색 현황을 불러오지 못했어요"
    description="잠시 후 다시 시도해 주세요."
  >
    <AppButton variant="ghost" @click="loadAlerts">다시 시도</AppButton>
  </StatePanel>

  <StatePanel
    v-else-if="!alerts.length"
    variant="empty"
    title="현재 진행 중인 경보가 없습니다"
    description="진행 중인 실종경보가 뜨면 이곳에서 합산 수색 현황을 볼 수 있어요."
  />

  <template v-else>
    <div v-if="alerts.length > 1" class="chips" role="tablist" aria-label="진행 중 경보 선택">
      <button
        v-for="a in alerts"
        :key="a.alertId"
        type="button"
        class="chip"
        :class="{ active: selectedAlert?.alertId === a.alertId }"
        @click="selectedId = a.alertId"
      >
        {{ personLabel(a.missingPerson) }}
      </button>
    </div>

    <template v-if="selectedAlert">
      <KakaoMap
        class="mt"
        :center="{ lat: selectedAlert.lastSeenLat, lng: selectedAlert.lastSeenLng }"
        :level="5"
        :height="240"
        :markers="mapMarkers"
        :label="selectedAlert.lastSeenAddr"
      >
        <template #layers>
          <div data-slot="density-layer"></div>
        </template>
      </KakaoMap>

      <div class="card">
        <div class="flex-between">
          <b>{{ personLabel(selectedAlert.missingPerson) }}</b>
          <AppTag>{{ timeAgo(selectedAlert.issuedAt) }} 발령</AppTag>
        </div>
        <p class="sub mt">{{ selectedAlert.lastSeenAddr }} / 합산 발길 밀집도는 다음 단계에서 연결됩니다.</p>
      </div>

      <SearchJoinAction
        :alert-id="selectedAlert.alertId"
        :initial-alert="selectedAlert"
        @alert-released="onSearchFoundReleased"
      />
    </template>
  </template>
</template>

<style scoped>
.done-banner {
  margin-bottom: 12px;
  padding: 12px 14px;
  border-radius: var(--radius);
  background: var(--okbg);
  color: var(--ok);
}
.done-banner b {
  display: block;
  margin-bottom: 2px;
  font-size: 14px;
}
.done-meta {
  margin: 0;
  font-size: 13px;
  color: var(--ok);
}
.chips {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 4px;
}
.chip {
  min-height: var(--tap);
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 99px;
  background: var(--card);
  color: var(--ink);
  font-size: 13px;
  white-space: nowrap;
  cursor: pointer;
}
.chip.active {
  background: var(--brand);
  border-color: var(--brand);
  color: var(--on-fg);
  font-weight: 700;
}
</style>
