import { computed, watch } from 'vue'
import { useSearchStore } from '@/stores/search'
import { useUserStore } from '@/stores/user'
import { createAppUpdater, isBusyState } from '@/utils/appUpdate'

const CHECK_INTERVAL_MS = 60 * 1000
const RETRY_INTERVAL_MS = 5 * 1000
const BUSY_LOCK = 'ondongne.busy'

// 열린 창이 있거나 입력 칸을 쓰는 중이면 잠깐 미룬다
function isInteracting() {
  return Boolean(
    document.querySelector('[aria-modal="true"]') ||
    document.activeElement?.matches('input, textarea, select'),
  )
}

// 수색·작성 중인 탭은 잠금을 쥐고 있어 다른 탭이 새 버전을 적용하지 않는다
function createBusyLock() {
  let release = null
  return (busy) => {
    if (!navigator.locks) return
    if (busy && !release) {
      const held = new Promise((resolve) => (release = resolve))
      navigator.locks.request(BUSY_LOCK, { mode: 'shared' }, () => held).catch(() => {})
    } else if (!busy && release) {
      release()
      release = null
    }
  }
}

async function isOtherTabBusy() {
  if (!navigator.locks) return false
  const { held } = await navigator.locks.query()
  return held.some((lock) => lock.name === BUSY_LOCK)
}

// 배포된 새 화면을 사용자가 따로 할 일 없이 적용한다. Pinia와 라우터를 붙인 뒤 한 번만 부른다
export async function startAppUpdate(router) {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return

  const search = useSearchStore()
  const user = useUserStore()
  const busy = computed(() =>
    isBusyState({
      routeName: router.currentRoute.value.name,
      isSearching: search.isSearching,
      hasPendingFinish: search.pendingFinish !== null,
      hasPendingStart: user.pendingStartAlertId !== null,
    }),
  )
  watch(busy, createBusyLock(), { immediate: true })

  let registration
  try {
    registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' })
  } catch {
    return // 등록하지 못해도 화면은 그대로 쓸 수 있다
  }

  const updater = createAppUpdater({
    registration,
    isBusy: () => busy.value || isInteracting(),
    isOtherTabBusy,
    reload: () => window.location.reload(),
  })
  // 통신이 끊겼으면 다음 차례에 다시 확인한다
  const check = () => {
    if (!document.hidden) registration.update().catch(() => {})
  }

  watch(busy, () => updater.tryApply(), { flush: 'post' })
  setInterval(() => updater.tryApply(), RETRY_INTERVAL_MS)
  setInterval(check, CHECK_INTERVAL_MS)
  document.addEventListener('visibilitychange', check)
}
