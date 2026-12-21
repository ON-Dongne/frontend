import { ApiError, notifyUnauthorized, request } from './client'
import { adminSummary } from '@/mocks/admin'
import { reports } from '@/mocks/reports'
import { alerts } from '@/mocks/alerts'

const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false'
const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api'

export const getAdminSummary = () => request('GET', '/admin/summary', { mock: adminSummary })

export const getAdminReports = () => request('GET', '/admin/reports', { mock: reports })

function mockMetrics(alertId) {
  const numericId = alertId != null ? Number(alertId) : null
  const scoped =
    numericId != null ? reports.filter((r) => Number(r.alertId) === numericId) : reports
  const unhandledReports = scoped.filter((r) => r.status === 'UNHANDLED').length
  return {
    alertId: numericId,
    activeSearchers: adminSummary.searchers ?? 0,
    unhandledReports,
    updatedAt: new Date().toISOString(),
  }
}

function mockAlertReports(alertId) {
  const numericId = Number(alertId)
  const list = reports
    .filter((r) => Number(r.alertId) === numericId)
    .toSorted((a, b) => {
      const timeDiff = new Date(b.createdAt ?? b.seenAt).getTime() - new Date(a.createdAt ?? a.seenAt).getTime()
      if (timeDiff !== 0) return timeDiff
      return Number(b.reportId) - Number(a.reportId)
    })
  const unhandledCount = list.filter((r) => r.status === 'UNHANDLED').length
  return {
    alertId: numericId,
    unhandledCount,
    reports: list,
  }
}

function mockUpdateReportStatus(reportId, status) {
  const target = reports.find((r) => Number(r.reportId) === Number(reportId))
  const handledAt = status === 'UNHANDLED' ? null : new Date().toISOString()
  const handledBy = status === 'UNHANDLED' ? null : 1
  if (target) {
    target.status = status
    target.handledBy = handledBy
    target.handledAt = handledAt
  }
  const alertId = target?.alertId ?? null
  const unhandledReports =
    alertId != null
      ? reports.filter((r) => Number(r.alertId) === Number(alertId) && r.status === 'UNHANDLED').length
      : 0
  return {
    reportId: Number(reportId),
    alertId,
    status,
    handledBy,
    handledAt,
    unhandledReports,
  }
}

export const getAdminMetrics = (alertId = null, options = {}) =>
  request('GET', '/admin/metrics', {
    ...options,
    params: alertId != null && alertId !== '' ? { alertId } : undefined,
    mock: () => mockMetrics(alertId),
  })

export const getAdminAlertReports = (alertId, options = {}) =>
  request('GET', `/admin/alerts/${alertId}/reports`, {
    ...options,
    mock: () => mockAlertReports(alertId),
  })

export const updateReportStatus = (reportId, status, options = {}) =>
  request('PATCH', `/admin/reports/${reportId}/status`, {
    ...options,
    body: { status },
    mock: () => mockUpdateReportStatus(reportId, status),
  })

/**
 * 관리자 전용 제보 사진 조회. URL 쿼리 토큰을 쓰지 않고 Authorization Bearer 헤더로 fetch한다.
 */
export async function fetchReportPhotoBlob(reportId, { signal, timeoutMs = 10000 } = {}) {
  if (USE_MOCK) {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200"><rect width="320" height="200" fill="#e2e8f0"/><text x="160" y="106" font-family="sans-serif" font-size="14" text-anchor="middle" fill="#475569">MOCK PHOTO #' +
      Number(reportId) +
      '</text></svg>'
    return new Blob([svg], { type: 'image/svg+xml' })
  }

  const token = localStorage.getItem('accessToken')
  const controller = new AbortController()
  const onAbort = () => controller.abort()
  signal?.addEventListener('abort', onAbort, { once: true })
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  let res
  try {
    res = await fetch(`${BASE_URL}/admin/reports/${reportId}/photo`, {
      method: 'GET',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      signal: controller.signal,
    })
  } catch {
    throw new ApiError({
      status: 0,
      code: signal?.aborted ? 'ABORTED' : 'TIMEOUT',
      message: signal?.aborted ? '요청이 취소되었습니다.' : '사진 요청 시간이 초과되었습니다.',
    })
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
  if (!res.ok) {
    let payload = null
    try {
      payload = await res.json()
    } catch {
      // 비-JSON 오류 응답 대체
    }
    const err = new ApiError({
      status: payload?.status ?? res.status,
      code: payload?.code ?? (res.status === 401 ? 'UNAUTHORIZED' : 'REPORT_NOT_FOUND'),
      message: payload?.message ?? '사진을 불러오지 못했습니다.',
    })
    if (err.status === 401) {
      notifyUnauthorized(err)
    }
    throw err
  }
  return res.blob()
}

// 테스트 경보 (ALT-03). 서버는 실제 경보와 같은 흐름(인상착의 추출 -> 구역 생성 -> 푸시)을 탄다
// 목 모드에서는 만든 경보를 mocks/alerts에 넣어 홈, 상세, 수색 지도에서도 보이게 한다
function mockCreate(body) {
  const alertId = Math.max(...alerts.map((a) => a.alertId)) + 1
  alerts.unshift({
    ...body,
    alertId,
    source: 'TEST',
    isTest: true,
    sourceLabel: 'TEST 모의 발령',
    status: 'ACTIVE',
    regionName: body.lastSeenAddr,
    issuedAt: new Date().toISOString(),
    releasedAt: null,
    distanceKm: 0,
    searcherCount: 0,
    missingPerson: { personId: alertId, photoUrl: null, ...body.missingPerson },
    appearance: alerts.find((a) => a.appearance)?.appearance ?? null,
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
