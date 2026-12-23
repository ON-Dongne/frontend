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

// 경보 상세. 해제되었거나 없는 경보(404 ALERT_NOT_FOUND)는 null이다. 그 밖의 실패는 그대로 던진다.
export async function getAlert(alertId, options = {}) {
  try {
    return await request('GET', `/alerts/${alertId}`, {
      ...options,
      mock: () => alertDetailMock(alertId),
    })
  } catch (e) {
    if (e.status === 404 && e.code === 'ALERT_NOT_FOUND') return null
    throw e
  }
}
