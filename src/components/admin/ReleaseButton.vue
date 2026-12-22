<script setup>
// 005 공식 해제 버튼. 003 ReleaseButtonSlot 자리를 채운다(domain-calls.md 4장). 확인 단계를 열고, 확정 뒤 파기 상태 문구
// (data-model.md 4장)를 보여 준다. 실패 응답은 공통 요청 함수가 토스트로 알린다
import { computed, ref } from 'vue'
import { releaseAlert } from '@/api/admin'
import { useToastStore } from '@/stores/toast'
import ReleaseConfirmDialog from './ReleaseConfirmDialog.vue'

const props = defineProps({
  alert: { type: Object, required: true },
  // 묶인 경보 수를 세는 관제 경보 목록 전부
  alerts: { type: Array, default: () => [] },
})
const emit = defineEmits(['released'])

const toast = useToastStore()

const PURGE_LABEL = {
  IN_PROGRESS: '파기 진행 중',
  VERIFYING: '파기 확인 중',
  RETRY_NEEDED: '파기 재시도 필요',
  COMPLETED: '해제 완료',
}
const DOMAIN_LABEL = { ALERT: '경보', SEARCH: '수색', DENSITY: '밀집도', REPORT: '제보' }

const open = ref(false)
const busy = ref(false)
const result = ref(null)

const linkedCount = computed(() => {
  const incidentId = props.alert.incidentId
  if (incidentId == null) return 0
  return props.alerts.filter(
    (a) => a.incidentId === incidentId && Number(a.alertId) !== Number(props.alert.alertId),
  ).length
})

function purgeText(item) {
  const label = PURGE_LABEL[item.purgeStatus] ?? item.purgeStatus
  if (item.purgeStatus !== 'RETRY_NEEDED') return label
  const left = (item.steps ?? []).filter((s) => s.status !== 'DONE').map((s) => DOMAIN_LABEL[s.domain] ?? s.domain)
  return left.length ? `${label}(남은 도메인: ${left.join(', ')})` : label
}

function resultText(res) {
  const items = res?.releases ?? []
  const head = res?.alreadyReleased ? '이미 해제된 경보입니다' : `해제했습니다${items.length > 1 ? ` (묶인 경보 포함 ${items.length}건)` : ''}`
  return items.length ? `${head} · ${purgeText(items[0])}` : head
}

async function onConfirm(reason) {
  busy.value = true
  try {
    const res = await releaseAlert(Number(props.alert.alertId), reason)
    result.value = resultText(res)
    open.value = false
    toast.show(`경보 #${props.alert.alertId} ${result.value}`, 'info')
    emit('released', res)
  } catch {
    // 공통 요청 함수가 토스트를 띄운다. 확인 단계는 열어 둬 다시 시도할 수 있다
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <span class="release">
    <button type="button" class="btn" :disabled="busy" @click="open = true">공식 해제</button>
    <small v-if="result" role="status">{{ result }}</small>
    <ReleaseConfirmDialog
      :open="open"
      :alert="alert"
      :linked-count="linkedCount"
      :busy="busy"
      @close="open = false"
      @confirm="onConfirm"
    />
  </span>
</template>

<style scoped>
.release {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.btn {
  min-height: var(--tap);
  padding: 0 12px;
  border: 1px solid var(--danger);
  border-radius: 8px;
  background: var(--card);
  color: var(--danger);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
small {
  font-size: 12px;
  color: var(--mute);
}
</style>
