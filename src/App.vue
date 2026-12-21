<script setup>
import { onMounted, onBeforeUnmount } from 'vue'
import { configureClientHooks } from '@/api/client'
import { useUserStore } from '@/stores/user'
import { useSearchStore } from '@/stores/search'
import { useToastStore } from '@/stores/toast'
import { useSearchTracker } from '@/composables/useSearchTracker'
import ActiveSearchToast from '@/components/common/ActiveSearchToast.vue'
import GlobalToast from '@/components/common/GlobalToast.vue'
import LoginSheet from '@/components/common/LoginSheet.vue'

const user = useUserStore()
const search = useSearchStore()
const toast = useToastStore()
const tracker = useSearchTracker()

function onAlertReleasedEvent(e) {
  const alertId = e?.detail?.alertId
  if (alertId != null) {
    search.handleAlertReleased(alertId)
  }
}

onMounted(async () => {
  configureClientHooks({
    onUnauthorized: () => user.clearAuthFor401(),
    onToast: (message, tone) => toast.show(message, tone),
  })
  window.addEventListener('ondongne:alert-released', onAlertReleasedEvent)
  const me = await user.restoreAuth()
  if (me) {
    const active = await search.restoreActiveSession()
    if (active && !search.pendingFinish) {
      await tracker.ensureTracking(active)
    }
  }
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
