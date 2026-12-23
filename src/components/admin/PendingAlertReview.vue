<script setup>
// 검증 대기 탭 (003 FR-010, research 4절). 미검증 출처의 첫 실데이터 변환(원문·좌표·실종자 정보·착의)을 보고
// "변환 맞음"이면 그 출처를 검증하고 대기 경보를 모두 공개한다. "변환 틀림"이면 출처를 미검증(MAPPING_WRONG)으로 둔다.
// 착의 추출이 끝나지 않은 경보는 변환이 덜 끝나 "변환 맞음"을 끈다(T062). 서버도 409 EXTRACTION_PENDING으로 막는다.
import { ref } from 'vue'
import { verifySource } from '@/api/admin'
import { useToastStore } from '@/stores/toast'
import { personLabel, timeAgo } from '@/utils/format'
import { PRECISION_TEXT } from '@/utils/coordPrecision'

defineProps({ alerts: { type: Array, default: () => [] } })
const emit = defineEmits(['changed'])

const toast = useToastStore()
const busyId = ref(null)

const SOURCE_NAME = { DISASTER_SMS: '긴급재난문자', SAFE182: '안전Dream' }
const EXTRACT_TEXT = { PENDING: '추출 중', FAILED: '추출 실패', SUCCESS: '없음' }

function isExtracting(a) {
  return (a.appearance?.extractStatus ?? a.extractStatus) === 'PENDING'
}

function garments(ap) {
  if (!ap || ap.extractStatus !== 'SUCCESS') return null
  return [ap.top?.text, ap.bottom?.text, ap.shoes?.text, ap.features].filter(Boolean).join(', ') || '없음'
}

async function verify(alert, result) {
  if (busyId.value != null) return
  busyId.value = alert.alertId
  try {
    await verifySource(alert.source, alert.alertId, result)
    toast.show(
      result === 'CORRECT'
        ? `${SOURCE_NAME[alert.source]} 출처를 검증했습니다. 대기 경보가 공개됩니다.`
        : `${SOURCE_NAME[alert.source]} 변환을 틀림으로 남겼습니다.`,
      'info',
    )
    emit('changed')
  } catch (err) {
    toast.show(err?.message || '변환 확인을 저장하지 못했습니다.', 'error')
  } finally {
    busyId.value = null
  }
}
</script>

<template>
  <section class="pending" aria-label="검증 대기 경보">
    <p v-if="!alerts.length" class="empty">공개 전에 확인할 경보가 없어요.</p>
    <article v-for="a in alerts" :key="a.alertId" class="item">
      <header>
        <strong>#{{ a.alertId }} {{ SOURCE_NAME[a.source] ?? a.source }}</strong>
        <span class="sub">{{ timeAgo(a.issuedAt) }}</span>
      </header>
      <p class="raw">{{ a.rawMessage }}</p>
      <dl>
        <dt>실종자</dt>
        <dd>{{ personLabel(a.missingPerson) }}</dd>
        <dt>위치</dt>
        <dd>
          {{ a.lastSeenAddr || a.regionName || '장소 미상' }} · {{ PRECISION_TEXT[a.coordPrecision] }}
          <template v-if="a.lastSeenLat != null">({{ a.lastSeenLat }}, {{ a.lastSeenLng }})</template>
        </dd>
        <dt>착의</dt>
        <dd>{{ garments(a.appearance) ?? EXTRACT_TEXT[a.extractStatus] ?? '없음' }}</dd>
      </dl>
      <div class="actions">
        <button
          type="button"
          class="btn primary"
          :disabled="busyId != null || isExtracting(a)"
          :aria-describedby="isExtracting(a) ? `extracting-${a.alertId}` : undefined"
          @click="verify(a, 'CORRECT')"
        >
          변환 맞음
        </button>
        <button type="button" class="btn" :disabled="busyId != null" @click="verify(a, 'WRONG')">
          변환 틀림
        </button>
      </div>
      <p v-if="isExtracting(a)" :id="`extracting-${a.alertId}`" class="hint">
        착의 추출이 끝나면 변환을 확인할 수 있습니다.
      </p>
    </article>
  </section>
</template>

<style scoped>
.pending {
  display: grid;
  gap: 8px;
}
.item {
  display: grid;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--card);
}
header {
  display: flex;
  justify-content: space-between;
  gap: 8px;
}
.raw {
  margin: 0;
  padding: 8px;
  border-radius: 8px;
  background: var(--bg);
  font-size: 13px;
  white-space: pre-wrap;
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
.actions {
  display: flex;
  gap: 8px;
}
.btn {
  min-height: var(--tap);
  padding: 0 14px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  color: var(--ink);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
.btn.primary {
  background: var(--brand);
  border-color: var(--brand);
  color: var(--on-fg);
}
.btn:disabled {
  opacity: 0.5;
  cursor: default;
}
.hint {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--mute);
}
.empty {
  margin: 0;
  font-size: 13px;
  color: var(--mute);
}
</style>
