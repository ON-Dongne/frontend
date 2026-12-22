<script setup>
// 목격 제보로 가는 버튼 (004 FR-010). 로그인하지 않았으면 로그인 뒤 제보 화면으로 한 번만 돌아온다
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useUserStore } from '@/stores/user'
import { savePendingAction } from '@/utils/pendingAction'
import AppButton from '@/components/common/AppButton.vue'

const props = defineProps({ alertId: { type: [Number, String], default: null } })

const router = useRouter()
const user = useUserStore()

const numericId = computed(() => {
  const num = Number(props.alertId)
  return props.alertId != null && Number.isFinite(num) ? num : null
})

function onClick() {
  if (numericId.value == null) return
  if (!user.isAuthenticated) {
    savePendingAction({ type: 'ROUTE', to: `/alerts/${numericId.value}/report` })
    user.openLoginSheet('제보하려면 로그인해 주세요')
    return
  }
  router.push({ name: 'report', params: { id: numericId.value } })
}
</script>

<template>
  <AppButton variant="ghost" :disabled="numericId == null" @click="onClick">
    <slot>비슷한 사람 제보하기</slot>
  </AppButton>
</template>
