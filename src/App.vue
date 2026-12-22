<script setup>
import { watch, onMounted, onBeforeUnmount } from 'vue'
import { configureClientHooks } from '@/api/client'
import { useUserStore } from '@/stores/user'
import { useSearchStore } from '@/stores/search'
import { useToastStore } from '@/stores/toast'
import { useSearchTracker } from '@/composables/useSearchTracker'
import ActiveSearchToast from '@/components/common/ActiveSearchToast.vue'
import GlobalToast from '@/components/common/GlobalToast.vue'
import LoginSheet from '@/components/common/LoginSheet.vue'

const AUTH_RETRY_INTERVAL_MS = 5000

const user = useUserStore()
const search = useSearchStore()
const toast = useToastStore()
const tracker = useSearchTracker()

let recovering = false
let retryTimerId = null

function stopAuthRetryTimer() {
  if (retryTimerId !== null) {
    clearInterval(retryTimerId)
    retryTimerId = null
  }
}

async function recoverAuthAndSearch() {
  if (recovering) return
  recovering = true
  try {
    const me = await user.restoreAuth()
    if (me) {
      const active = await search.restoreActiveSession()
      if (active && !search.pendingFinish) {
        await tracker.ensureTracking(active)
      }
    }
  } finally {
    recovering = false
  }
}

watch(
  () => user.authPendingOffline,
  (pending) => {
    if (pending) {
      if (retryTimerId === null) {
        retryTimerId = setInterval(() => {
          recoverAuthAndSearch()
        }, AUTH_RETRY_INTERVAL_MS)
      }
    } else {
      stopAuthRetryTimer()
    }
  },
  { immediate: true },
)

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
  window.addEventListener('online', recoverAuthAndSearch)
  await recoverAuthAndSearch()
})

onBeforeUnmount(() => {
  window.removeEventListener('ondongne:alert-released', onAlertReleasedEvent)
  window.removeEventListener('online', recoverAuthAndSearch)
  stopAuthRetryTimer()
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
