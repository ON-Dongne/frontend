import { ApiError, request } from './client'
import { pushDeviceMock, pushCountsMock } from '@/mocks/push'

// 007 contracts/push-api.md. 알림 등록 네 가지는 로그인과 관계없어 토큰을 붙이지 않는다.
// 알림 주소는 본문으로만 보내고, 실패는 부르는 쪽이 화면에 맞게 알린다.
const OPEN = { auth: false, silentAuth: true, suppressToast: true }

export const getPushConfig = () =>
  request('GET', '/push/config', { ...OPEN, mock: () => pushDeviceMock.config() })

// 동네 확인이 카카오를 거쳐 조금 더 기다린다
export const putPushSubscription = (body) =>
  request('PUT', '/push/subscription', {
    ...OPEN,
    body,
    timeoutMs: 15000,
    mock: () => pushDeviceMock.save(body),
  })

export const getPushStatus = (endpoint) =>
  request('POST', '/push/subscription/status', {
    ...OPEN,
    body: { endpoint },
    mock: () => pushDeviceMock.status(endpoint),
  })

export const turnOffPush = (endpoint) =>
  request('POST', '/push/subscription/off', {
    ...OPEN,
    body: { endpoint },
    mock: () => pushDeviceMock.off(endpoint),
  })

// 관리자
export const setDemoDevice = (endpoint, demoDevice) =>
  request('PUT', '/admin/push/demo-device', {
    body: { endpoint, demoDevice },
    suppressToast: true,
    mock: () => {
      const saved = pushDeviceMock.demo(endpoint, demoDevice)
      if (!saved) {
        throw new ApiError({
          status: 404,
          code: 'PUSH_DEVICE_NOT_FOUND',
          message: '알림을 켠 휴대폰이 아니에요.',
        })
      }
      return saved
    },
  })

export const getPushCounts = (alertId) =>
  request('GET', `/admin/push/alerts/${alertId}`, {
    suppressToast: true,
    mock: () => pushCountsMock(alertId),
  })
