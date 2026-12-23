<script setup>
// 005 해제 결과 표시 (US2, FR-011, FR-012, FR-021). 해제된 경보는 진행 중 목록에서 빠져 해제 버튼도 사라지므로, 결과와
// 다시 시도 버튼은 관제 화면이 들고 있는 이 자리에 남긴다. 실패 응답은 공통 요청 함수가 토스트로 알린다
import { computed, ref, watch } from 'vue'
import { retryRelease } from '@/api/admin'
import { useToastStore } from '@/stores/toast'
import LoadingLabel from '@/components/common/LoadingLabel.vue'
import { purgeText } from './releaseLabels'

const props = defineProps({
  // 해제 API 응답(contracts/admin-release.md 1장)
  result: { type: Object, required: true },
})
const emit = defineEmits(['close', 'retried'])

const toast = useToastStore()
const items = ref([])
const retrying = ref(null)

watch(
  () => props.result,
  (res) => {
    items.value = res?.releases ?? []
  },
  { immediate: true },
)

const failed = computed(() => items.value.some((item) => item.purgeStatus === 'RETRY_NEEDED'))

async function onRetry(item) {
  retrying.value = item.releaseId
  try {
    const next = await retryRelease(item.releaseId)
    items.value = items.value.map((i) => (i.releaseId === next.releaseId ? next : i))
    emit('retried', next)
    toast.show(`경보 #${next.alertId} ${purgeText(next)}`, next.purgeStatus === 'RETRY_NEEDED' ? 'error' : 'info')
  } catch {
    // 공통 요청 함수가 토스트를 띄운다
  } finally {
    retrying.value = null
  }
}
</script>

<template>
  <section v-if="items.length" class="result" :class="{ failed }" aria-label="해제 결과">
    <ul>
      <li v-for="item in items" :key="item.releaseId">
        <span class="text" role="status">
          경보 #{{ item.alertId }}<span v-if="item.isTest" class="test">TEST</span> · {{ purgeText(item) }}
        </span>
        <button
          v-if="item.purgeStatus === 'RETRY_NEEDED'"
          type="button"
          class="retry"
          :disabled="retrying != null"
          :aria-busy="retrying === item.releaseId"
          @click="onRetry(item)"
        >
          <LoadingLabel :loading="retrying === item.releaseId" text="다시 시도하는 중">다시 시도</LoadingLabel>
        </button>
      </li>
    </ul>
    <button type="button" class="close" aria-label="해제 결과 닫기" @click="emit('close')">닫기</button>
  </section>
</template>

<style scoped>
.result {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
}
.result.failed {
  border-color: var(--danger);
}
ul {
  flex: 1;
  min-width: 0;
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 6px;
}
li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
}
.text {
  min-width: 0;
  font-size: 13px;
  color: var(--ink);
  overflow-wrap: anywhere;
}
.failed .text {
  color: var(--danger);
  font-weight: 700;
}
.test {
  margin-left: 4px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--line);
  color: var(--mute);
  font-size: 11px;
  font-weight: 700;
}
.retry,
.close {
  min-height: var(--tap);
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  color: var(--ink);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
.retry {
  border-color: var(--danger);
  color: var(--danger);
}
.retry:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
