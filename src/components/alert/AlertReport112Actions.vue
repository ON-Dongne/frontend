<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useUserStore } from '@/stores/user'
import { savePendingAction } from '@/utils/pendingAction'
import AppButton from '@/components/common/AppButton.vue'
import Safety112Sheet from '@/components/alert/Safety112Sheet.vue'

const props = defineProps({
  alert: { type: Object, default: null },
})

const router = useRouter()
const user = useUserStore()
const sheetOpen = ref(false)

const alertId = computed(() => {
  const num = Number(props.alert?.alertId)
  return Number.isFinite(num) ? num : null
})
const isTest = computed(() => Boolean(props.alert?.isTest || props.alert?.source === 'TEST'))
const sourceLabel = computed(() => props.alert?.sourceLabel ?? '')

function onReportClick() {
  if (alertId.value == null) return
  if (!user.isAuthenticated) {
    savePendingAction({
      type: 'ROUTE',
      to: `/alerts/${alertId.value}/report`,
    })
    user.openLoginSheet('목격 제보를 남기려면 로그인이 필요합니다.')
    return
  }
  router.push({ name: 'report', params: { id: alertId.value } })
}

function onCallClick() {
  sheetOpen.value = true
}
</script>

<template>
  <div class="action-pair">
    <AppButton class="action-btn" :disabled="alertId == null" @click="onReportClick">
      비슷한 사람 제보하기
    </AppButton>
    <AppButton variant="danger" class="action-btn" @click="onCallClick">
      112 신고 연결
    </AppButton>

    <Safety112Sheet
      :open="sheetOpen"
      :is-test="isTest"
      :source-label="sourceLabel"
      @close="sheetOpen = false"
    />
  </div>
</template>

<style scoped>
.action-pair {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 8px;
  width: 100%;
}
.action-btn {
  min-height: var(--tap);
  margin-top: 0;
  padding: 0 12px;
  font-size: 14px;
  text-align: center;
  word-break: keep-all;
}
</style>
