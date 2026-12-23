<script setup>
import { defineAsyncComponent, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { configureClientHooks } from '@/api/client'
import { useUserStore } from '@/stores/user'
import { useSearchStore } from '@/stores/search'
import { useToastStore } from '@/stores/toast'
import { useSearchTracker } from '@/composables/useSearchTracker'
import { takeStartAfterReload } from '@/utils/pendingAction'
import { usePushAlerts } from '@/composables/usePushAlerts'
import { openFromPush } from '@/utils/navigation'
import ActiveSearchToast from '@/components/common/ActiveSearchToast.vue'
import GlobalToast from '@/components/common/GlobalToast.vue'
import LoginSheet from '@/components/common/LoginSheet.vue'

const PushSetupSheet = defineAsyncComponent(() => import('@/components/push/PushSetupSheet.vue'))
const PushHelpSheet = defineAsyncComponent(() => import('@/components/push/PushHelpSheet.vue'))

const AUTH_RETRY_INTERVAL_MS = 5000

const router = useRouter()
const user = useUserStore()
const search = useSearchStore()
const toast = useToastStore()
const tracker = useSearchTracker()
const { sheet: pushSheet, syncOnOpen, closeAlert } = usePushAlerts()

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
      // 위치를 켜고 새로 고친 뒤 하던 수색 시작을 잇는다
      await router.isReady()
      const alertId = takeStartAfterReload(router.currentRoute.value.fullPath)
      if (alertId) user.pendingStartAlertId = alertId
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

// 007 앱이 열려 있을 때 알림을 누르면 서비스 워커가 알려 준다. 수색 화면은 아래에 그대로 있다
async function onWorkerMessage({ data }) {
  if (data?.type !== 'OPEN_ALERT') return
  await router.isReady()
  await openFromPush(router, data.alertId)
}
function onVisible() {
  if (!document.hidden) syncOnOpen()
}
// 어느 화면에서든 해제를 알게 되면 떠 있던 그 경보의 알림도 닫는다. $onAction은 스토어 안에서 부른 것을 놓친다
watch(
  () => search.releasedAlertIds,
  (ids) => ids.forEach((id) => closeAlert(id).catch(() => {})),
)

onMounted(async () => {
  configureClientHooks({
    onUnauthorized: () => user.clearAuthFor401(),
    onToast: (message, tone) => toast.show(message, tone),
  })
  window.addEventListener('ondongne:alert-released', onAlertReleasedEvent)
  window.addEventListener('online', recoverAuthAndSearch)
  navigator.serviceWorker?.addEventListener('message', onWorkerMessage)
  document.addEventListener('visibilitychange', onVisible)
  syncOnOpen()
  await recoverAuthAndSearch()
})

onBeforeUnmount(() => {
  window.removeEventListener('ondongne:alert-released', onAlertReleasedEvent)
  window.removeEventListener('online', recoverAuthAndSearch)
  navigator.serviceWorker?.removeEventListener('message', onWorkerMessage)
  document.removeEventListener('visibilitychange', onVisible)
  stopAuthRetryTimer()
})
</script>

<template>
  <RouterView />
  <Teleport to="body">
    <ActiveSearchToast />
    <GlobalToast />
    <LoginSheet />
    <PushSetupSheet v-if="pushSheet === 'setup'" />
    <PushHelpSheet v-else-if="pushSheet" />
  </Teleport>
</template>
