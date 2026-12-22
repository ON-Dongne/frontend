<script setup>
// S-08 상단 KPI 4개 (003 FR-021·025). 경보 수와 동기화 상태는 003 대시보드, 수색 인원·새 제보는 004 지표에서 받는다.
// 004 지표가 목 값이면 "목 데이터"를 붙인다.
import { computed } from 'vue'

const props = defineProps({
  dashboard: { type: Object, default: null },
  metrics: { type: Object, default: null },
})

const HEALTH_RANK = { OK: 0, WARN: 1, FAIL: 2 }
const HEALTH_TEXT = { OK: '정상', WARN: '주의', FAIL: '장애' }

const counts = computed(() => props.dashboard?.activeAlerts ?? null)
const activeTotal = computed(() =>
  counts.value
    ? counts.value.public + counts.value.pendingReview + counts.value.hidden + counts.value.test
    : null,
)

// 두 출처 중 나쁜 쪽을 보여 준다
const worstHealth = computed(() => {
  const sources = props.dashboard?.sources ?? []
  if (!sources.length) return null
  return sources.reduce((w, s) => (HEALTH_RANK[s.health] > HEALTH_RANK[w] ? s.health : w), 'OK')
})
</script>

<template>
  <div class="kpi" role="group" aria-label="관제 지표">
    <div class="kpi-card">
      <b>{{ activeTotal ?? '–' }}</b>
      <span>진행 중 경보</span>
      <small v-if="counts">
        공개 {{ counts.public }} · 검증 대기 {{ counts.pendingReview }} · 숨김 {{ counts.hidden }} · TEST
        {{ counts.test }}
      </small>
    </div>
    <div class="kpi-card">
      <b>{{ metrics?.activeSearchers ?? '–' }}</b>
      <span>수색 중 인원</span>
      <small v-if="metrics?.isMock" class="mock">목 데이터</small>
    </div>
    <div class="kpi-card">
      <b>{{ metrics?.unhandledReports ?? '–' }}</b>
      <span>새 제보</span>
      <small v-if="metrics?.isMock" class="mock">목 데이터</small>
    </div>
    <div class="kpi-card" :class="worstHealth && `health-${worstHealth.toLowerCase()}`">
      <b>{{ worstHealth ? HEALTH_TEXT[worstHealth] : '–' }}</b>
      <span>동기화 상태</span>
    </div>
  </div>
</template>

<style scoped>
.kpi {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}
.kpi-card {
  display: grid;
  gap: 2px;
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 10px 12px;
}
.kpi-card b {
  font-size: 22px;
}
.kpi-card span {
  font-size: 12px;
  color: var(--mute);
}
.kpi-card small {
  font-size: 11px;
  color: var(--mute);
}
.kpi-card small.mock {
  color: var(--go);
  font-weight: 700;
}
.health-ok b {
  color: var(--ok);
}
.health-warn b {
  color: var(--go);
}
.health-fail b {
  color: var(--danger);
}
@media (max-width: 600px) {
  .kpi {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
