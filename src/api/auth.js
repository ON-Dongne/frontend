import { request } from './client'

export const getAuthConfig = () =>
  request('GET', '/auth/config', {
    suppressToast: true,
    mock: { kakaoEnabled: false, kakaoClientId: null, demoLoginEnabled: true },
  })

export const loginKakao = ({ code, redirectUri }) =>
  request('POST', '/auth/kakao', {
    body: { code, redirectUri },
    silentAuth: true,
    mock: {
      accessToken: 'mock-kakao-token',
      expiresIn: 86400,
      user: { userId: 1, nickname: '이웃', role: 'USER' },
    },
  })

export const loginDemo = ({ role, slot = 1 }) =>
  request('POST', '/auth/demo', {
    body: { role, slot },
    mock: () => ({
      accessToken: `mock-demo-${role.toLowerCase()}-${slot}`,
      expiresIn: 86400,
      user:
        role === 'ADMIN'
          ? { userId: 99, nickname: '시험관리자', role: 'ADMIN' }
          : { userId: slot, nickname: `시험시민${slot}`, role: 'USER' },
    }),
  })
