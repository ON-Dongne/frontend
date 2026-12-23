import { ApiError, notifyUnauthorized, request } from './client'
import { adminSummary, sourceStates } from '@/mocks/admin'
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
    bodyType: raw.includes('마른')
      ? { text: '마른', level: 'THIN' }
      : raw.includes('통통한')
        ? { text: '통통한', level: 'HEAVY' }
        : null,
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

// ── 003 관제 API (contracts/admin-sync.md). 목 모드에서는 mocks/alerts의 진행 중 경보와 mocks/admin의 출처 상태로 답한다 ──

const visibilityOf = (a) => a.visibility ?? 'PUBLIC'

const STATUS_LABEL = {
  PENDING_REVIEW: '검증 대기',
  HIDDEN_MISSING: '목록에서 사라짐 · 확인 필요',
  HIDDEN_EXPIRED: '기한 만료 · 확인 필요',
}

function toAdminAlert(a) {
  const visibility = visibilityOf(a)
  const pending = visibility === 'PENDING_REVIEW'
  return {
    alertId: a.alertId,
    source: a.source,
    isTest: a.source === 'TEST',
    visibility,
    statusLabel: STATUS_LABEL[visibility] ?? null,
    incidentId: a.incidentId ?? null,
    coordPrecision: a.coordPrecision ?? 'EXACT',
    regionName: a.regionName,
    lastSeenAddr: a.lastSeenAddr,
    lastSeenLat: a.lastSeenLat,
    lastSeenLng: a.lastSeenLng,
    issuedAt: a.issuedAt,
    missingPerson: a.missingPerson,
    missCount: a.missCount ?? 0,
    lastSeenInSourceAt: a.source === 'TEST' ? null : a.issuedAt,
    expiresAt: null,
    extractStatus: a.appearance?.extractStatus ?? null,
    ...(pending && { rawMessage: a.rawMessage, appearance: a.appearance }),
  }
}

const activeMockAlerts = () => alerts.filter((a) => a.status === 'ACTIVE')

function mockDashboard() {
  const active = activeMockAlerts()
  const collected = active.filter((a) => a.source !== 'TEST')
  const count = (pred) => collected.filter(pred).length
  return {
    activeAlerts: {
      public: count((a) => visibilityOf(a) === 'PUBLIC'),
      pendingReview: count((a) => visibilityOf(a) === 'PENDING_REVIEW'),
      hidden: count((a) => visibilityOf(a).startsWith('HIDDEN_')),
      test: active.length - collected.length,
    },
    sources: sourceStates,
    updatedAt: new Date().toISOString(),
  }
}

/** KPI(경보 수)와 출처별 동기화 상태. 30초마다 다시 부른다(research 7절) */
export const getAdminDashboard = (options = {}) =>
  request('GET', '/admin/dashboard', { ...options, mock: mockDashboard })

/** 관제용 진행 중 경보 전부. visibility로 거른다(PENDING_REVIEW, HIDDEN_MISSING, HIDDEN_EXPIRED) */
export const getAdminAlertList = (visibility = null, options = {}) =>
  request('GET', '/admin/alerts', {
    ...options,
    params: visibility ? { visibility } : undefined,
    mock: () =>
      activeMockAlerts()
        .filter((a) => !visibility || visibilityOf(a) === visibility)
        .map(toAdminAlert),
  })

function mockVerify(source, alertId, result) {
  const state = sourceStates.find((s) => s.source === source)
  if (result === 'CORRECT') {
    Object.assign(state, { verified: true, unverifiedReason: null, verifiedAt: new Date().toISOString() })
    for (const a of activeMockAlerts()) {
      if (a.source === source && visibilityOf(a) === 'PENDING_REVIEW') a.visibility = 'PUBLIC'
    }
  } else {
    state.unverifiedReason = 'MAPPING_WRONG'
  }
  return structuredClone(state)
}

function mockVerifyError(source, alertId, result) {
  if (sourceStates.find((s) => s.source === source)?.verified) {
    return { status: 409, code: 'SOURCE_ALREADY_VERIFIED', message: '이미 검증된 출처입니다.' }
  }
  const alert = activeMockAlerts().find((a) => a.alertId === alertId)
  if (result === 'CORRECT' && alert?.appearance?.extractStatus === 'PENDING') {
    return { status: 409, code: 'EXTRACTION_PENDING', message: '착의 추출이 끝난 뒤 변환을 확인해 주세요.' }
  }
  return undefined
}

/**
 * 변환 확인. result는 CORRECT 또는 WRONG. 이미 검증됐으면 409 SOURCE_ALREADY_VERIFIED, 추출 중 경보의 CORRECT는
 * 409 EXTRACTION_PENDING
 */
export const verifySource = (source, alertId, result) =>
  request('POST', `/admin/sync/sources/${source}/verify`, {
    body: { alertId, result },
    mock: () => mockVerify(source, alertId, result),
    mockError: mockVerifyError(source, alertId, result),
  })

let mockIncidentSeq = 100

function mockLinkError(alertIds) {
  const picked = alertIds.map((id) => activeMockAlerts().find((a) => a.alertId === Number(id)))
  if (picked.length !== 2 || picked.some((a) => !a || a.source === 'TEST') || picked[0].source === picked[1].source) {
    return { status: 400, code: 'INVALID_LINK', message: '출처가 서로 다른 진행 중 수집 경보 두 개만 연결할 수 있습니다.' }
  }
  if (picked.some((a) => a.incidentId != null)) {
    return { status: 409, code: 'ALREADY_LINKED', message: '이미 다른 사건에 연결된 경보입니다.' }
  }
  return undefined
}

/** 출처가 다른 두 수집 경보를 같은 사건으로 연결한다. 201 { incidentId } */
export const linkIncident = (alertIds) =>
  request('POST', '/admin/incidents', {
    body: { alertIds },
    mockError: mockLinkError(alertIds),
    mock: () => {
      const incidentId = ++mockIncidentSeq
      for (const id of alertIds) {
        const a = alerts.find((x) => x.alertId === Number(id))
        if (a) a.incidentId = incidentId
      }
      return { incidentId }
    },
  })

/** 사건 연결을 푼다. 경보와 수색 기록은 그대로다 */
export const unlinkIncident = (incidentId) =>
  request('DELETE', `/admin/incidents/${incidentId}`, {
    mock: () => {
      for (const a of alerts) if (a.incidentId === incidentId) a.incidentId = null
      return null
    },
  })

// 005 공식 해제 (contracts/admin-release.md 1장). 목 모드에서는 같은 사건의 진행 중 경보를 함께 해제하고, 해제 기록을 모아 둔다
const RELEASE_REASONS = ['FOUND', 'SOURCE_CONFIRMED', 'ERROR_OR_TEST']
const PURGE_DOMAINS = ['ALERT', 'SEARCH', 'DENSITY', 'REPORT']
const mockReleases = new Map()
let mockReleaseSeq = 0

function mockReleaseGroup(alertId, alreadyReleased) {
  const first = mockReleases.get(alertId)
  if (!first) return { alreadyReleased, releaseGroupId: null, releasedAt: null, releases: [] }
  const group = [...mockReleases.values()].filter((r) => r.releaseGroupId === first.releaseGroupId)
  group.sort((a, b) => (a.alertId === alertId ? -1 : b.alertId === alertId ? 1 : a.releaseId - b.releaseId))
  return {
    alreadyReleased,
    releaseGroupId: first.releaseGroupId,
    releasedAt: first.releasedAt,
    releases: structuredClone(group.map(({ releasedAt: _releasedAt, ...item }) => item)),
  }
}

function mockRelease(alertId, reason) {
  const target = alerts.find((a) => a.alertId === alertId)
  if (target.status === 'RELEASED') return mockReleaseGroup(alertId, true)
  const linked = target.incidentId == null ? [] : activeMockAlerts().filter((a) => a.incidentId === target.incidentId && a !== target)
  const releasedAt = new Date().toISOString()
  const releaseGroupId = mockReleaseSeq + 1
  for (const a of [target, ...linked]) {
    const releaseId = ++mockReleaseSeq
    Object.assign(a, { status: 'RELEASED', releasedAt, missingPerson: null, appearance: null })
    mockReleases.set(a.alertId, {
      releaseId,
      releaseGroupId,
      releasedAt,
      alertId: a.alertId,
      source: a.source,
      isTest: a.source === 'TEST',
      reason,
      purgeStatus: 'VERIFYING',
      steps: PURGE_DOMAINS.map((domain) => ({ domain, status: 'DONE', deletedCount: 0, attempts: 1 })),
      completedAt: null,
    })
  }
  return mockReleaseGroup(alertId, false)
}

function mockReleaseError(alertId, reason) {
  if (!RELEASE_REASONS.includes(reason)) {
    return { status: 400, code: 'INVALID_INPUT', message: '입력값을 확인해 주세요.' }
  }
  if (!alerts.some((a) => a.alertId === alertId)) {
    return { status: 404, code: 'ALERT_NOT_FOUND', message: '종료되었거나 없는 경보입니다.' }
  }
  return undefined
}

// 005 해제 이력 (contracts/admin-release.md 3장). 목 모드에서는 이 화면에서 해제한 기록을 최근 순으로 돌려준다
const RELEASE_HISTORY_MAX_SIZE = 100
// 서버의 확인 파기 지연(ondongne.release.verify-delay)과 같다
const MOCK_VERIFY_DELAY_MS = 30_000

function mockReleaseHistory(page, size, purgeStatus) {
  for (const r of mockReleases.values()) {
    if (r.purgeStatus === 'VERIFYING' && Date.now() - Date.parse(r.releasedAt) >= MOCK_VERIFY_DELAY_MS) {
      Object.assign(r, { purgeStatus: 'COMPLETED', completedAt: new Date().toISOString() })
    }
  }
  const all = [...mockReleases.values()]
    .filter((r) => !purgeStatus || r.purgeStatus === purgeStatus)
    .toSorted((a, b) => b.releasedAt.localeCompare(a.releasedAt) || b.releaseId - a.releaseId)
  const items = all.slice(page * size, page * size + size).map((r) => ({
    ...structuredClone(r),
    releasedBy: 1,
    steps: r.steps.map((s) => ({ lastAttemptAt: r.releasedAt, lastError: null, ...s })),
  }))
  return { items, page, size, total: all.length }
}

/**
 * 해제 이력. 최근 해제 순이고 page는 0부터, size는 최대 100, purgeStatus를 주면 그 상태만 준다.
 * releasedBy는 관리자 번호뿐이고 이름·원문·장소는 없다
 */
export const listReleases = ({ page = 0, size = 20, purgeStatus = null } = {}, options = {}) =>
  request('GET', '/admin/releases', {
    ...options,
    params: { page, size, ...(purgeStatus && { purgeStatus }) },
    mock: () => mockReleaseHistory(page, size, purgeStatus),
    mockError:
      page < 0 || size < 1 || size > RELEASE_HISTORY_MAX_SIZE
        ? { status: 400, code: 'INVALID_INPUT', message: '입력값을 확인해 주세요.' }
        : undefined,
  })

/**
 * 공식 해제. reason은 FOUND, SOURCE_CONFIRMED, ERROR_OR_TEST. 같은 사건으로 묶인 진행 중 경보도 함께 해제된다.
 * 이미 해제된 경보면 alreadyReleased: true와 묶음의 현재 상태를 돌려준다
 */
export const releaseAlert = (alertId, reason) =>
  request('POST', `/admin/alerts/${alertId}/release`, {
    body: { reason },
    mock: () => mockRelease(alertId, reason),
    mockError: mockReleaseError(alertId, reason),
  })

function findMockRelease(releaseId) {
  return [...mockReleases.values()].find((r) => r.releaseId === releaseId)
}

// 목 모드의 다시 시도: 재시도 필요 → 확인 중 → 완료 순으로 한 단계씩 나아간다
function mockRetry(releaseId) {
  const item = findMockRelease(releaseId)
  if (item.purgeStatus === 'VERIFYING') {
    Object.assign(item, { purgeStatus: 'COMPLETED', completedAt: new Date().toISOString() })
  } else {
    item.purgeStatus = 'VERIFYING'
    for (const step of item.steps) {
      if (step.status !== 'DONE') Object.assign(step, { status: 'DONE', attempts: step.attempts + 1 })
    }
  }
  const { releasedAt: _releasedAt, ...rest } = item
  return structuredClone(rest)
}

function mockRetryError(releaseId) {
  const item = findMockRelease(releaseId)
  if (!item) return { status: 404, code: 'NOT_FOUND', message: '요청한 주소를 찾을 수 없습니다.' }
  if (item.purgeStatus === 'COMPLETED') {
    return { status: 409, code: 'RELEASE_ALREADY_COMPLETED', message: '이미 파기까지 끝난 해제입니다.' }
  }
  return undefined
}

/**
 * 파기 다시 시도 (contracts/admin-release.md 2장). 다음 시도를 지금으로 당겨 바로 한 번 진행하고 해제 한 건의 현재 상태를 돌려준다.
 * 이미 완료됐으면 409 RELEASE_ALREADY_COMPLETED
 */
export const retryRelease = (releaseId) =>
  request('POST', `/admin/releases/${releaseId}/retry`, {
    mock: () => mockRetry(releaseId),
    mockError: mockRetryError(releaseId),
  })

/**
 * 004 관제 지표(수색 중 인원·미처리 제보). 004 서버가 없어 404면 목 값에 isMock: true를 붙여 "목 데이터"로 보여 준다(FR-025)
 */
export async function getAdminMetricsOrMock(alertId = null) {
  try {
    const res = await getAdminMetrics(alertId, { suppressToast: true })
    return { ...res, isMock: USE_MOCK }
  } catch (err) {
    if (err?.status === 404) return { ...mockMetrics(alertId), isMock: true }
    throw err
  }
}
