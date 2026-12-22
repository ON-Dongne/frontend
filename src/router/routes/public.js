import SoloLayout from '@/layouts/SoloLayout.vue'

// B 소유: 공개, 인증 콜백, 권한 안내 라우트
export const publicRoutes = [
  {
    path: '/auth/kakao/callback',
    component: SoloLayout,
    children: [
      {
        path: '',
        name: 'kakao-callback',
        component: () => import('@/views/KakaoCallbackView.vue'),
        meta: { hideSearchToast: true },
      },
    ],
  },
  {
    path: '/forbidden',
    component: SoloLayout,
    children: [
      {
        path: '',
        name: 'forbidden',
        component: () => import('@/views/ForbiddenView.vue'),
        meta: { hideSearchToast: true },
      },
    ],
  },
  {
    // 폐기된 온보딩 진입을 참조하는 기존 화면 호환용 임시 리다이렉트
    path: '/onboard',
    name: 'onboard',
    redirect: { name: 'home' },
  },
]

export const notFoundRoute = {
  path: '/:pathMatch(.*)*',
  redirect: { name: 'home' },
}
