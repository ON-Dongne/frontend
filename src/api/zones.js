import { request } from './client'
import { zones } from '@/mocks/zones'

export const getZones = (alertId) => request('GET', `/alerts/${alertId}/zones`, { mock: zones })

export const joinZone = (zoneId) =>
  request('POST', `/zones/${zoneId}/join`, {
    mock: { sessionId: 100, zoneId: Number(zoneId), startedAt: new Date().toISOString() },
  })
