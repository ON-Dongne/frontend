<script setup>
// 005 공식 해제 버튼. 003 ReleaseButtonSlot 자리를 채운다(domain-calls.md 4장). 확인 단계를 열고, 확정 뒤 파기 상태 문구
// (data-model.md 4장)를 보여 준다. 실패 응답은 공통 요청 함수가 토스트로 알린다
import { computed, ref } from 'vue'
import { releaseAlert } from '@/api/admin'
import { useToastStore } from '@/stores/toast'
import ReleaseConfirmDialog from './ReleaseConfirmDialog.vue'
import { purgeText } from './releaseLabels'

const props = defineProps({
  alert: { type: Object, required: true },
  // 묶인 경보 수를 세는 관제 경보 목록 전부
  alerts: { type: Array, default: () => [] },
  // @released 듣는 함수. emit 대신 prop으로 받는다: 해제 통지가 응답보다 먼저 오면 관제 화면이 목록을 다시 불러
  // 이 버튼이 응답 전에 사라지는데, 사라진 컴포넌트의 emit은 버려져 결과 표시가 뜨지 않는다
  onReleased: { type: Function, default: null },
  // 관제 현황의 큰 버튼. 결과는 삭제 영수증이 보여 주므로 토스트와 옆 글자를 내지 않는다
  main: { type: Boolean, default: false },
})

const toast = useToastStore()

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

function resultText(res) {
  const items = res?.releases ?? []
  const head = res?.alreadyReleased ? '이미 해제된 경보입니다' : `해제했습니다${items.length > 1 ? ` (묶인 경보 포함 ${items.length}건)` : ''}`
  return items.length ? `${head} · ${purgeText(items[0])}` : head
}

async function onConfirm(reason) {
  busy.value = true
  try {
    const res = await releaseAlert(Number(props.alert.alertId), reason)
    open.value = false
    if (!props.main) {
      result.value = resultText(res)
      toast.show(`경보 #${props.alert.alertId} ${result.value}`, 'info')
    }
    props.onReleased?.(res)
  } catch {
    // 공통 요청 함수가 토스트를 띄운다. 확인 단계는 열어 둬 다시 시도할 수 있다
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <span class="release">
    <button type="button" class="btn" :class="{ main }" :disabled="busy" @click="open = true">
      경보 해제하고 기록 지우기
    </button>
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
.btn.main {
  min-height: 52px;
  padding: 0 28px;
  border-color: var(--on);
  border-radius: 12px;
  background: var(--on);
  color: var(--on-fg);
  font-size: 17px;
}
.btn:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: 2px;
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
