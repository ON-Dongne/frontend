// A 소유: 홈·실종자 상세 (MobileLayout 자식 라우트)
export const alertRoutes = [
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
]
