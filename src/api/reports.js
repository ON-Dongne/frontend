import { request } from './client'

export const createReport = (alertId, { lat, lng, seenAt, description, photoUrl }) =>
  request('POST', `/alerts/${alertId}/reports`, {
    body: { lat, lng, seenAt, description, photoUrl },
    mock: { reportId: 100, status: 'NEW' },
  })
