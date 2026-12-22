import { request } from './client'
import { reports } from '@/mocks/reports'

/**
 * 목격 제보 등록 (POST /api/alerts/{alertId}/reports)
 * photoFile이 있으면 multipart/form-data, 없으면 application/json으로 전송한다.
 */
export function createReport(alertId, payload = {}, photoFile = null, options = {}) {
  const numericAlertId = Number(alertId)
  const memo = String(payload.memo ?? payload.description ?? '').trim()
  const lat = Number(payload.lat)
  const lng = Number(payload.lng)
  const seenAt = payload.seenAt ?? new Date().toISOString()

  let body
  if (photoFile) {
    const fd = new FormData()
    fd.append('memo', memo)
    fd.append('lat', String(lat))
    fd.append('lng', String(lng))
    if (seenAt) fd.append('seenAt', seenAt)
    fd.append('photo', photoFile)
    body = fd
  } else {
    body = { memo, lat, lng, seenAt }
  }

  return request('POST', `/alerts/${numericAlertId}/reports`, {
    ...options,
    body,
    mock: () => {
      const reportId = reports.length ? Math.max(...reports.map((r) => r.reportId)) + 1 : 100
      const createdAt = new Date().toISOString()
      reports.unshift({
        reportId,
        alertId: numericAlertId,
        lat,
        lng,
        seenAt,
        memo,
        hasPhoto: Boolean(photoFile),
        photoUrl: photoFile ? `/api/admin/reports/${reportId}/photo` : null,
        status: 'UNHANDLED',
        handledBy: null,
        handledAt: null,
        createdAt,
      })
      return {
        reportId,
        alertId: numericAlertId,
        createdAt,
      }
    },
  })
}
