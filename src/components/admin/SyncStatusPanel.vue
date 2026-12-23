<script setup>
// 출처별 동기화 상태 (003 FR-021, SC-007). 마지막 호출·결과·마지막 성공·검증 여부·미검증 사유·연속 실패를 보여 준다.
import SkeletonList from '@/components/skeleton/SkeletonList.vue'
import { timeAgo } from '@/utils/format'

defineProps({
  sources: { type: Array, default: () => [] },
  updatedAt: { type: String, default: null },
  loading: { type: Boolean, default: false },
})

const SOURCE_NAME = { DISASTER_SMS: '긴급재난문자', SAFE182: '안전Dream' }
const RESULT_TEXT = {
  OK: '정상',
  OK_EMPTY: '정상(0건)',
  HTTP_ERROR: 'HTTP 오류',
  TIMEOUT: '시간 초과',
  PARSE_ERROR: '해석 실패',
  RATE_LIMITED: '호출 한도 초과',
  SKIPPED_NO_KEY: '키 없음',
}
const REASON_TEXT = {
  KEY_PENDING: '키 발급 대기',
  KEY_INVALID: '키 오류',
  SOURCE_DOWN: '출처 장애',
  NO_DATA_YET: '첫 변환 확인 대기',
  MAPPING_WRONG: '변환 틀림',
}
const HEALTH_TEXT = { OK: '정상', WARN: '주의', FAIL: '장애' }
const when = (iso) => (iso ? timeAgo(iso) : '없음')
</script>

<template>
  <section class="sync" aria-label="동기화 상태">
    <h3>동기화 상태</h3>
    <SkeletonList v-if="loading" :rows="2" label="동기화 상태를 불러오는 중" />
    <p v-else-if="!sources.length" class="empty">상태를 불러오지 못했습니다.</p>
    <article v-for="s in sources" :key="s.source" class="src">
      <header>
        <strong>{{ SOURCE_NAME[s.source] ?? s.source }}</strong>
        <span class="health" :class="s.health?.toLowerCase()">{{ HEALTH_TEXT[s.health] ?? s.health }}</span>
      </header>
      <dl>
        <dt>마지막 호출</dt>
        <dd>{{ when(s.lastCallAt) }} · {{ RESULT_TEXT[s.lastResult] ?? s.lastResult ?? '없음' }}</dd>
        <dt>마지막 성공</dt>
        <dd>{{ when(s.lastSuccessAt) }}</dd>
        <dt>검증</dt>
        <dd>{{ s.verified ? '검증됨' : `미검증 · ${REASON_TEXT[s.unverifiedReason] ?? s.unverifiedReason ?? ''}` }}</dd>
        <dt>연속 실패</dt>
        <dd>{{ s.consecutiveFailures }}회</dd>
      </dl>
    </article>
    <p v-if="updatedAt" class="updated">갱신 {{ when(updatedAt) }} · 30초마다 다시 불러옴</p>
  </section>
</template>

<style scoped>
.sync {
  display: grid;
  gap: 8px;
}
h3 {
  margin: 0;
  font-size: 14px;
}
.src {
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--card);
}
header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
}
.health {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
}
.health.ok {
  background: var(--okbg);
  color: var(--ok);
}
.health.warn {
  background: var(--gobg);
  color: var(--go);
}
.health.fail {
  background: var(--alert-red-bg);
  color: var(--danger);
}
dl {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 2px 10px;
  margin: 0;
  font-size: 12px;
}
dt {
  color: var(--mute);
}
dd {
  margin: 0;
}
.empty,
.updated {
  margin: 0;
  font-size: 12px;
  color: var(--mute);
}
</style>
