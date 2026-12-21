<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import { getAlerts } from '@/api/alerts'
import { useAlertFreshness } from '@/composables/useAlertFreshness'
import { useSearchStore } from '@/stores/search'
import { useUserStore } from '@/stores/user'
import { personLabel, timeAgo } from '@/utils/format'
import KakaoMap from '@/components/common/KakaoMap.vue'
import SearchJoinAction from '@/components/search/SearchJoinAction.vue'
import AppTag from '@/components/common/AppTag.vue'

const route = useRoute()
const search = useSearchStore()
const user = useUserStore()
const { withoutEnded, markEnded } = useAlertFreshness()

const alerts = ref([])
const selectedId = ref(null)
const loading = ref(true)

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

async function loadAlerts() {
  loading.value = true
  try {
    // 상세나 수색에서 종료를 확인한 경보는 늦은 목록 응답에 섞여 와도 뺀다 (001 US3)
    alerts.value = withoutEnded((await getAlerts({})) ?? [])
    // 로그인 복귀로 돌아왔으면 로그인 전에 고른 경보를 먼저 고른다 (1회 복귀)
    const requested = Number(
      route.query.alertId || search.lastFinishedSummary?.alertId || user.pendingStartAlertId,
    )
    if (requested && alerts.value.some((a) => a.alertId === requested)) {
      selectedId.value = requested
    } else if (alerts.value.length) {
      selectedId.value = alerts.value[0].alertId
    } else {
      selectedId.value = null
    }
    // 고른 경보가 이미 목록에 없으면 남은 복귀 대상을 버려 나중에 엉뚱하게 시작하지 않게 한다
    const pendingId = user.pendingStartAlertId
    if (pendingId != null && !alerts.value.some((a) => a.alertId === Number(pendingId))) {
      user.pendingStartAlertId = null
    }
  } catch {
    alerts.value = []
  } finally {
    loading.value = false
  }
}

// 수색 참여 중 해제를 알게 되면 종료 목록에 남기고 목록을 다시 받는다
function onSearchFoundReleased(alertId) {
  markEnded(alertId)
  loadAlerts()
}

onMounted(loadAlerts)
onBeforeUnmount(() => {
  search.lastFinishedSummary = null
})
</script>

<template>
  <div class="bar">
    <b>수색 현황</b>
    <span class="sub">공개 합산 지도</span>
  </div>

  <section v-if="search.lastFinishedSummary" class="done-banner" role="status">
    <b>수색이 저장되었습니다</b>
    <p class="sub">
      이동 거리 {{ formatDistance(search.lastFinishedSummary.distanceM) }} · 참여 시간
      {{ formatDuration(search.lastFinishedSummary.durationSeconds) }}
    </p>
  </section>

  <p v-if="loading" class="sub">불러오는 중…</p>
  <div v-else-if="!alerts.length" class="card empty">
    <p class="ttl" style="font-size: 16px">현재 진행 중인 경보가 없습니다</p>
    <p class="sub">진행 중인 실종경보가 뜨면 이곳에서 합산 수색 현황을 볼 수 있어요.</p>
  </div>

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
        <p class="sub mt">{{ selectedAlert.lastSeenAddr }} · 합산 발길 밀집도는 다음 단계에서 연결됩니다.</p>
      </div>

      <SearchJoinAction :alert-id="selectedAlert.alertId" :initial-alert="selectedAlert" @alert-released="onSearchFoundReleased" />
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
