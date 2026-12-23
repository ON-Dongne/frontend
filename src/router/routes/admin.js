import AdminLayout from '@/layouts/AdminLayout.vue'

// A 소유: 관리자 라우트 (/admin/**).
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
        path: 'mock',
        name: 'admin-mock',
        component: () => import('@/views/admin/MockAlertView.vue'),
      },
      {
        path: 'tools',
        name: 'admin-tools',
        component: () => import('@/views/admin/AdminToolsView.vue'),
      },
    ],
  },
]
