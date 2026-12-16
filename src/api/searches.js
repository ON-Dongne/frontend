import { request } from './client'

export const sendTrack = (sessionId, { lat, lng }) =>
  request('POST', `/searches/${sessionId}/track`, { body: { lat, lng } })

export const finishSearch = (sessionId) =>
  request('PATCH', `/searches/${sessionId}/finish`, {
    mock: { sessionId, endedAt: new Date().toISOString(), distanceM: 800 },
  })
