import { minutesAgo } from './time'

export const adminSummary = {
  activeAlerts: 1,
  searchers: 38,
  visitedZones: 17,
  totalZones: 36,
  newReports: 3,
  schedulerOk: true,
  lastCollectedAt: minutesAgo(1),
}

// 003 관제 화면(contracts/admin-sync.md 1절) 출처 상태 목. 긴급재난문자는 아직 검증 전, 안전Dream은 검증됨
export const sourceStates = [
  {
    source: 'DISASTER_SMS',
    verified: false,
    unverifiedReason: 'NO_DATA_YET',
    verifiedAt: null,
    lastCallAt: minutesAgo(1),
    lastResult: 'OK_EMPTY',
    lastSuccessAt: minutesAgo(1),
    consecutiveFailures: 0,
    health: 'OK',
  },
  {
    source: 'SAFE182',
    verified: true,
    unverifiedReason: null,
    verifiedAt: minutesAgo(60 * 5),
    lastCallAt: minutesAgo(4),
    lastResult: 'HTTP_ERROR',
    lastSuccessAt: minutesAgo(14),
    consecutiveFailures: 1,
    health: 'WARN',
  },
]
