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

// 모의 발령 (001 contracts/admin-alerts.md). 목 모드에서는 만든 경보를 mocks/alerts에 넣어 홈·상세에서도 보이게 한다.
const seedSample = structuredClone(alerts.find((a) => a.alertId === 1))
const MOCK_EXTRACT_MS = 3000

const nextId = () => Math.max(...alerts.map((a) => a.alertId)) + 1
const activeSeed = () =>
  alerts.some((a) => a.status === 'ACTIVE' && a.rawMessage === seedSample.rawMessage)

// 언어 모델 대신, 예시 값 가운데 원문에 그대로 적힌 것만 쓴다
function mockExtract(raw) {
  const cm = raw.match(/(\d{3})\s*cm/)
  const item = (text, colorKey) => (raw.includes(text) ? { text, colorKey } : null)
  return {
    extractStatus: 'SUCCESS',
    heightCm: cm ? Number(cm[1]) : null,
    bodyType: raw.includes('마른') ? { text: '마른', level: 'THIN' } : null,
    top: item('빨간 후드티', 'red') ?? item('검정 반소매', 'black'),
    bottom: item('남색 반바지', 'navy') ?? item('청바지', 'blue'),
    shoes: item('검정 운동화', 'black'),
    features: raw.includes('흰머리') ? '흰머리' : null,
  }
}

function mockIssue(data, photo) {
  const alert = {
    ...data,
    alertId: nextId(),
    source: 'TEST',
    isTest: true,
    sourceLabel: 'TEST · 모의 발령',
    status: 'ACTIVE',
    regionName: data.lastSeenAddr,
    issuedAt: new Date().toISOString(),
    missingPerson: {
      ...data.missingPerson,
      missingAt: data.missingAt,
      photoUrl: photo ? URL.createObjectURL(photo) : null,
    },
    appearance: {
      extractStatus: 'PENDING',
      heightCm: null,
      bodyType: null,
      top: null,
      bottom: null,
      shoes: null,
      features: null,
    },
  }
  alerts.unshift(alert)
  setTimeout(() => {
    if (alert.appearance) alert.appearance = mockExtract(data.rawMessage)
  }, MOCK_EXTRACT_MS)
  return { alertId: alert.alertId, status: 'ACTIVE', isTest: true, extractStatus: 'PENDING' }
}

function mockSeed() {
  const alertId = nextId()
  alerts.unshift({ ...structuredClone(seedSample), alertId, issuedAt: new Date().toISOString() })
  return { alertId, status: 'ACTIVE', isTest: true, extractStatus: 'SUCCESS' }
}

function mockRelease(alertId) {
  const alert = alerts.find((a) => a.alertId === alertId)
  const releasedAt = new Date().toISOString()
  if (alert)
    Object.assign(alert, { status: 'RELEASED', releasedAt, missingPerson: null, appearance: null })
  return { alertId, status: 'RELEASED', releasedAt }
}

// data는 JSON 파트, photo는 선택 파일이다. 사진 업로드가 오래 걸릴 수 있어 제한 시간을 늘린다
export function createMockAlert(data, photo) {
  const form = new FormData()
  form.append('data', new Blob([JSON.stringify(data)], { type: 'application/json' }))
  if (photo) form.append('photo', photo)
  return request('POST', '/admin/alerts/mock', {
    body: form,
    timeoutMs: 30000,
    mock: () => mockIssue(structuredClone(data), photo),
  })
}

// 진행 중인 시드 경보가 있으면 409 SEED_ALREADY_ACTIVE
export const recreateSeed = () =>
  request('POST', '/admin/alerts/mock/seed', {
    mock: mockSeed,
    mockError: activeSeed()
      ? {
          status: 409,
          code: 'SEED_ALREADY_ACTIVE',
          message: '진행 중인 시드 경보가 이미 있습니다.',
        }
      : undefined,
  })

export const releaseAlert = (alertId) =>
  request('PATCH', `/admin/alerts/${alertId}/release`, { mock: () => mockRelease(alertId) })
