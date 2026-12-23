<script setup>
// 경보마다 알림을 몇 대에 보냈고 몇 대가 실패했는지 (007 FR-021). 누가 어느 동네인지는 서버도 주지 않는다
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { getPushCounts } from '@/api/push'
import { usePushAlerts } from '@/composables/usePushAlerts'

const REFRESH_MS = 5000 // 서버가 5초마다 보낸다

const props = defineProps({ alertId: { type: Number, required: true } })
const { state } = usePushAlerts()
const counts = ref(null)

const text = computed(() => {
  const { sent, failed, waiting } = counts.value
  return [`알림 ${sent}대 보냄`, failed && `${failed}대 실패`, waiting && `${waiting}대 보내는 중`]
    .filter(Boolean)
    .join(', ')
})

async function load() {
  const id = props.alertId
  try {
    const res = await getPushCounts(id)
    if (id === props.alertId) counts.value = res
  } catch {
    // 보던 수를 그대로 두고 다음 차례에 다시 묻는다
  }
}

watch(
  () => props.alertId,
  () => {
    counts.value = null
    load()
  },
  { immediate: true },
)
const timer = setInterval(() => {
  if (!document.hidden && state.value !== 'HIDDEN') load()
}, REFRESH_MS)
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <span v-if="counts && state !== 'HIDDEN'" class="push-counts">{{ text }}</span>
</template>

<style scoped>
.push-counts {
  color: var(--mute);
  font-size: 15px;
}
</style>
