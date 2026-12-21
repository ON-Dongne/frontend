<script setup>
import { onMounted, onBeforeUnmount } from 'vue'
import { configureClientHooks } from '@/api/client'
import { useUserStore } from '@/stores/user'
import { useSearchStore } from '@/stores/search'
import { useToastStore } from '@/stores/toast'
import ActiveSearchToast from '@/components/common/ActiveSearchToast.vue'
import GlobalToast from '@/components/common/GlobalToast.vue'
import LoginSheet from '@/components/common/LoginSheet.vue'

const user = useUserStore()
const search = useSearchStore()
const toast = useToastStore()

function onAlertReleasedEvent(e) {
  const alertId = e?.detail?.alertId
  if (alertId != null) {
    search.handleAlertReleased(alertId)
  }
}

onMounted(() => {
  configureClientHooks({
    onUnauthorized: () => user.clearAuthFor401(),
    onToast: (message, tone) => toast.show(message, tone),
  })
  user.restoreAuth()
  window.addEventListener('ondongne:alert-released', onAlertReleasedEvent)
})

onBeforeUnmount(() => {
  window.removeEventListener('ondongne:alert-released', onAlertReleasedEvent)
})
</script>

<template>
  <RouterView />
  <Teleport to="body">
    <ActiveSearchToast />
    <GlobalToast />
    <LoginSheet />
  </Teleport>
</template>
