<script setup>
// 관제 지표 (003 FR-021·025, SC-007). 찾는 이웃과 새 제보는 크게, 진행 중 경보 수와 출처별 경보 받는 상태는 한 줄로 둔다.
// 자세한 상태는 운영 도구에 있다. 004 지표가 목 값이면 "목 데이터"를 붙인다.
import { computed } from 'vue'
import { HEALTH_TEXT, SOURCE_NAME } from './sourceLabels'

const props = defineProps({
  dashboard: { type: Object, default: null },
  metrics: { type: Object, default: null },
})

const sources = computed(() => props.dashboard?.sources ?? [])
const counts = computed(() => props.dashboard?.activeAlerts ?? null)
const activeTotal = computed(() =>
  counts.value
    ? counts.value.public + counts.value.pendingReview + counts.value.hidden + counts.value.test
    : null,
)
// 관리자가 봐야 하는 경보: 공개 전 확인과 출처 목록에서 사라진 경보
const toCheck = computed(() =>
  counts.value ? counts.value.pendingReview + counts.value.hidden : 0,
)
</script>

<template>
  <div class="kpi" role="group" aria-label="관제 지표">
    <div class="card">
      <span>지금 찾는 이웃</span>
      <b>{{ metrics?.activeSearchers ?? '–' }}명</b>
      <small v-if="metrics?.isMock" class="mock">목 데이터</small>
    </div>
    <div class="card">
      <span>새 제보</span>
      <b>{{ metrics?.unhandledReports ?? '–' }}건</b>
      <small v-if="metrics?.isMock" class="mock">목 데이터</small>
    </div>
    <RouterLink :to="{ name: 'admin-tools' }" class="card state">
      <span>진행 중 경보 {{ activeTotal ?? '–' }}건</span>
      <span v-if="toCheck" class="check">확인할 경보 {{ toCheck }}건</span>
      <span class="sources">
        경보 받는 상태
        <template v-if="sources.length">
          <span v-for="s in sources" :key="s.source" class="src" :class="s.health?.toLowerCase()">
            <i aria-hidden="true"></i>{{ SOURCE_NAME[s.source] ?? s.source }}
            {{ HEALTH_TEXT[s.health] ?? s.health }}{{ s.verified ? '' : '(미검증)' }}
          </span>
        </template>
        <span v-else class="src">확인하지 못했어요</span>
      </span>
    </RouterLink>
  </div>
</template>

<style scoped>
.kpi {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.card {
  display: grid;
  gap: 4px;
  padding: 12px 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--card);
  color: var(--mute);
  font-size: 14px;
}
.card b {
  color: var(--ink);
  font-size: 30px;
  line-height: 1.2;
}
.mock {
  color: var(--go-ink);
  font-size: 12px;
  font-weight: 700;
}
.state {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 14px;
  min-height: var(--tap);
  padding: 8px 16px;
  font-size: 13px;
  text-decoration: none;
}
.state:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: 2px;
}
.check {
  color: var(--go-ink);
  font-weight: 700;
}
.sources {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 10px;
}
.src {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--ink);
}
.src i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--unknown);
}
.src.ok i {
  background: var(--ok);
}
.src.warn i {
  background: var(--go);
}
.src.fail i {
  background: var(--danger);
}
</style>
