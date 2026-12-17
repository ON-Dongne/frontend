import { createRouter, createWebHistory } from 'vue-router'
import MobileLayout from '@/layouts/MobileLayout.vue'
import AdminLayout from '@/layouts/AdminLayout.vue'

// meta.tab: 하단 탭 표시 여부 (MobileLayout)
const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/onboard', name: 'onboard', component: () => import('@/views/OnboardView.vue') },
    {
      path: '/',
      component: MobileLayout,
      children: [
        {
          path: '',
          name: 'home',
          component: () => import('@/views/HomeView.vue'),
          meta: { tab: true },
        },
        {
          path: 'alerts/:id',
          name: 'alert-detail',
          component: () => import('@/views/AlertDetailView.vue'),
        },
        {
          path: 'alerts/:id/zones',
          name: 'zone-map',
          component: () => import('@/views/ZoneMapView.vue'),
          meta: { tab: true },
        },
        {
          path: 'alerts/:id/searching',
          name: 'searching',
          component: () => import('@/views/SearchingView.vue'),
        },
        {
          path: 'alerts/:id/report',
          name: 'report',
          component: () => import('@/views/ReportView.vue'),
          meta: { tab: true },
        },
        {
          path: 'my',
          name: 'my',
          component: () => import('@/views/MyView.vue'),
          meta: { tab: true },
        },
      ],
    },
    {
      path: '/admin',
      component: AdminLayout,
      children: [
        {
          path: '',
          name: 'admin',
          component: () => import('@/views/admin/AdminDashboardView.vue'),
        },
        {
          path: 'alerts/new',
          name: 'admin-test-alert',
          component: () => import('@/views/admin/TestAlertView.vue'),
        },
      ],
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

export default router
