import { createRouter, createWebHistory } from 'vue-router'
import MobileLayout from '@/layouts/MobileLayout.vue'
import { alertRoutes } from './routes/alert'
import { adminRoutes } from './routes/admin'
import { publicRoutes, notFoundRoute } from './routes/public'
import { searchRoutes } from './routes/search'
import { useUserStore } from '@/stores/user'
import { savePendingAction } from '@/utils/pendingAction'
import { rememberRoot, takeRootTarget } from '@/utils/navigation'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    ...publicRoutes,
    {
      path: '/',
      component: MobileLayout,
      children: [...alertRoutes, ...searchRoutes],
    },
    ...adminRoutes,
    notFoundRoute,
  ],
})

// Vue Router 5 반환값 기반 가드 (next 콜백 미사용, Pinia 4 스토어는 가드 내부에서 호출)
router.beforeEach(async (to, from) => {
  const rootTarget = takeRootTarget()
  if (rootTarget) return rootTarget

  const user = useUserStore()
  await user.restoreAuth()

  if (to.meta.requiresAuth && !user.isAuthenticated && !user.authPendingOffline) {
    savePendingAction({ type: 'ROUTE', to: to.fullPath })
    user.openLoginSheet('로그인하면 볼 수 있어요')
    return from.matched.length === 0 ? { name: 'home' } : false
  }

  if (to.meta.requiresAdmin && !user.isAdmin) {
    return { name: 'forbidden' }
  }

  return true
})

router.afterEach(rememberRoot)

export default router
