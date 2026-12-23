// B 소유: 수색 현황·수색 진행·제보·마이 (MobileLayout 자식 라우트)
export const searchRoutes = [
  {
    path: 'status',
    name: 'status',
    component: () => import('@/views/StatusView.vue'),
    meta: { tab: true },
  },
  {
    // 폐기된 구역 화면을 참조하는 기존 화면(AlertDetailView 등) 호환용 임시 리다이렉트
    path: 'alerts/:id/zones',
    name: 'zone-map',
    redirect: (to) => ({ name: 'status', query: { alertId: to.params.id } }),
  },
  {
    path: 'alerts/:id/searching',
    name: 'searching',
    component: () => import('@/views/SearchingView.vue'),
    meta: { requiresAuth: true, hideSearchToast: true },
  },
  {
    path: 'alerts/:id/report',
    name: 'report',
    component: () => import('@/views/ReportView.vue'),
    meta: { requiresAuth: true, hideSearchToast: true },
  },
  {
    path: 'my',
    name: 'my',
    component: () => import('@/views/MyView.vue'),
    meta: { tab: true }, // 로그인 전에는 무엇을 볼 수 있는지 소개한다
  },
]
