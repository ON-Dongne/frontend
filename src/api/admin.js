import { request } from './client'
import { adminSummary } from '@/mocks/admin'
import { reports } from '@/mocks/reports'
import { alerts } from '@/mocks/alerts'

export const getAdminSummary = () => request('GET', '/admin/summary', { mock: adminSummary })

export const getAdminReports = () => request('GET', '/admin/reports', { mock: reports })

export const updateReportStatus = (reportId, status) =>
  request('PATCH', `/admin/reports/${reportId}`, { body: { status }, mock: { reportId, status } })

// 테스트 경보 (ALT-03). 서버는 실제 경보와 같은 흐름(인상착의 추출 → 구역 생성 → 푸시)을 탄다
// 목 모드에서는 만든 경보를 mocks/alerts에 넣어 홈·상세·수색 지도에서도 보이게 한다
function mockCreate(body) {
  const alertId = Math.max(...alerts.map((a) => a.alertId)) + 1
  alerts.unshift({
    ...body,
    alertId,
    source: 'TEST',
    status: 'ACTIVE',
    regionName: body.lastSeenAddr,
    issuedAt: new Date().toISOString(),
    releasedAt: null,
    distanceKm: 0,
    searcherCount: 0,
    missingPerson: { personId: alertId, photoUrl: null, ...body.missingPerson },
    appearance: alerts.find((a) => a.appearance)?.appearance ?? null, // LLM 추출 대신
  })
  return {
    alertId,
    status: 'ACTIVE',
    extractStatus: 'SUCCESS',
    zoneCount: 36,
    pushedCount: body.sendPush ? 12 : 0,
  }
}

function mockRelease(alertId) {
  const alert = alerts.find((a) => a.alertId === alertId)
  const releasedAt = new Date().toISOString()
  if (alert)
    Object.assign(alert, { status: 'RELEASED', releasedAt, missingPerson: null, appearance: null })
  return { alertId, status: 'RELEASED', releasedAt }
}

export const createTestAlert = (body) =>
  request('POST', '/admin/alerts/test', { body, mock: () => mockCreate(structuredClone(body)) })

export const releaseAlert = (alertId) =>
  request('PATCH', `/admin/alerts/${alertId}/release`, { mock: () => mockRelease(alertId) })
