import AdminLayout from '@/layouts/AdminLayout.vue'

// A 소유: 관리자 라우트 (/admin/**). 001 US4에서 TestAlertView -> MockAlertView로 옮긴 뒤 admin-test-alert 별칭을 정리한다.
export const adminRoutes = [
  {
    path: '/admin',
    component: AdminLayout,
    meta: { requiresAuth: true, requiresAdmin: true, hideSearchToast: true },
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
      {
        path: 'mock',
        name: 'admin-mock',
        component: () => import('@/views/admin/TestAlertView.vue'),
      },
    ],
  },
]
