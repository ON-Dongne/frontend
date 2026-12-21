import { request } from './client'
import { listAlertsMock, alertDetailMock } from '@/mocks/alerts'

// 001 contracts/alerts.md. 로그인 없이 부른다.

// 진행 중 경보 목록. 위치가 없으면 쿼리를 보내지 않는다(서버가 전체를 최근 발령순으로 준다).
// radiusKm: 1·2·3·5 중 하나, 빼면 서버 기본 2
export function getAlerts({ lat, lng, radiusKm } = {}) {
  const located = lat != null && lng != null
  const params = located ? { lat, lng, ...(radiusKm != null && { radiusKm }) } : undefined
  return request('GET', '/alerts', {
    params,
    mock: () => listAlertsMock(located ? { lat, lng, radiusKm } : {}),
  })
}

export const getAlert = (alertId) =>
  request('GET', `/alerts/${alertId}`, { mock: () => alertDetailMock(alertId) })
