import { request } from './client'
import {
  mockActiveSearch,
  mockFinishSearch,
  mockGetSearchSession,
  mockStartOrResume,
  mockTrackBatchResponse,
} from '@/mocks/searches'

export const startOrResumeSearch = (alertId) =>
  request('POST', `/alerts/${alertId}/searches`, {
    mock: () => mockStartOrResume(alertId),
  })

export const getActiveSearch = ({ silentAuth = true } = {}) =>
  request('GET', '/searches/active', {
    silentAuth,
    mock: () => mockActiveSearch(),
  })

export const getSearchSession = (sessionId) =>
  request('GET', `/searches/${sessionId}`, {
    mock: () => mockGetSearchSession(sessionId),
  })

export const sendTracks = (sessionId, points, { signal } = {}) =>
  request('POST', `/searches/${sessionId}/tracks`, {
    body: { points },
    signal,
    suppressToast: true,
    mock: () => mockTrackBatchResponse(sessionId, points),
  })

export const finishSearch = (sessionId, points = [], { signal } = {}) =>
  request('PATCH', `/searches/${sessionId}/finish`, {
    body: { points },
    signal,
    mock: () => mockFinishSearch(sessionId),
  })
