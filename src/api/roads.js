import { request } from './client'
import { mockRoads } from '@/mocks/roads'

/** 마지막 목격 지점 둘레의 길 (008 contracts/roads-api.md 1장). 로그인 없이 연다 */
export const getAlertRoads = (alertId, options = {}) =>
  request('GET', `/alerts/${alertId}/roads`, {
    ...options,
    mock: () => mockRoads(alertId),
  })
