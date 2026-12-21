import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { getAuthConfig } from '@/api/auth'
import { getMe } from '@/api/users'
import { consumePendingAction, clearPendingAction } from '@/utils/pendingAction'
import { useSearchStore } from './search'

export const useUserStore = defineStore('user', () => {
  const me = ref(null)
  const radiusKm = ref(2)
  const authConfig = ref({ kakaoEnabled: false, kakaoClientId: null, demoLoginEnabled: false })
  const authConfigLoaded = ref(false)
  const loginSheetOpen = ref(false)
  const loginReason = ref('')
  const pendingStartAlertId = ref(null)
  const authPendingOffline = ref(false)

  const isAuthenticated = computed(() => me.value !== null)
  const isAdmin = computed(() => me.value?.role === 'ADMIN')

  function setMe(user) {
    if (!user) {
      me.value = null
      return
    }
    me.value = user
    authPendingOffline.value = false
    radiusKm.value = user.alertRadiusKm ?? radiusKm.value ?? 2
  }

  async function loadAuthConfig(force = false) {
    if (authConfigLoaded.value && !force) return authConfig.value
    try {
      authConfig.value = await getAuthConfig()
      authConfigLoaded.value = true
    } catch {
      authConfig.value = { kakaoEnabled: false, kakaoClientId: null, demoLoginEnabled: false }
    }
    return authConfig.value
  }

  function applyAuthResult({ accessToken, user }) {
    if (accessToken) {
      localStorage.setItem('accessToken', accessToken)
    }
    setMe(user)
    authPendingOffline.value = false
    loginSheetOpen.value = false
    loginReason.value = ''
  }

  async function restoreAuth() {
    if (me.value) {
      authPendingOffline.value = false
      return me.value
    }
    const token = localStorage.getItem('accessToken')
    if (!token) {
      authPendingOffline.value = false
      return null
    }
    try {
      const user = await getMe({ silentAuth: true })
      setMe(user)
      return user
    } catch (err) {
      // 401일 때만 토큰을 지운다. 통신 오류, 시간 초과, 5xx면 남겨 다음 호출에서 다시 확인한다
      // (수색 중 통신이 끊긴 채 새로 고쳐도 로그인이 풀리지 않게)
      if (err?.status === 401) {
        localStorage.removeItem('accessToken')
        me.value = null
        authPendingOffline.value = false
      } else {
        authPendingOffline.value = true
      }
      return null
    }
  }

  function openLoginSheet(reason = '') {
    loginReason.value = reason
    loginSheetOpen.value = true
    loadAuthConfig()
  }

  function closeLoginSheet({ keepPending = false } = {}) {
    loginSheetOpen.value = false
    loginReason.value = ''
    if (!keepPending) {
      clearPendingAction()
    }
  }

  async function consumePostLoginNavigation(router, fallbackTo = null) {
    const pending = consumePendingAction()
    if (!pending) {
      if (fallbackTo) await router.replace(fallbackTo)
      return
    }
    if (pending.type === 'START_SEARCH' && pending.alertId) {
      pendingStartAlertId.value = Number(pending.alertId)
      const target = pending.to || `/alerts/${pending.alertId}`
      if (router.currentRoute.value.fullPath !== target) {
        await router.replace(target)
      }
      return
    }
    if (pending.type === 'ROUTE' && pending.to) {
      await router.replace(pending.to)
      return
    }
    if (fallbackTo) {
      await router.replace(fallbackTo)
    }
  }

  function clearAuthFor401() {
    localStorage.removeItem('accessToken')
    me.value = null
    authPendingOffline.value = false
    useSearchStore().abortActiveForAuthLoss()
    openLoginSheet('로그인이 만료되었습니다. 다시 로그인해 주세요.')
  }

  async function logout(router = null) {
    localStorage.removeItem('accessToken')
    clearPendingAction()
    useSearchStore().abortActiveForAuthLoss()
    reset()
    if (router) {
      await router.replace({ name: 'home' })
    }
  }

  function reset() {
    me.value = null
    radiusKm.value = 2
    loginSheetOpen.value = false
    loginReason.value = ''
    pendingStartAlertId.value = null
    authPendingOffline.value = false
  }

  return {
    me,
    radiusKm,
    authConfig,
    authConfigLoaded,
    loginSheetOpen,
    loginReason,
    pendingStartAlertId,
    authPendingOffline,
    isAuthenticated,
    isAdmin,
    setMe,
    loadAuthConfig,
    applyAuthResult,
    restoreAuth,
    openLoginSheet,
    closeLoginSheet,
    consumePostLoginNavigation,
    clearAuthFor401,
    logout,
    reset,
  }
})
