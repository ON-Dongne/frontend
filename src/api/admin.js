import { request } from './client'
import { adminSummary } from '@/mocks/admin'
import { reports } from '@/mocks/reports'
import { alerts } from '@/mocks/alerts'

export const getAdminSummary = () => request('GET', '/admin/summary', { mock: adminSummary })

export const getAdminReports = () => request('GET', '/admin/reports', { mock: reports })

export const updateReportStatus = (reportId, status) =>
  request('PATCH', `/admin/reports/${reportId}`, { body: { status }, mock: { reportId, status } })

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
