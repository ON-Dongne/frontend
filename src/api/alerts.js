import { request } from './client'
import { alerts } from '@/mocks/alerts'

export const getAlerts = ({ lat, lng, radius }) =>
  request('GET', '/alerts', { params: { lat, lng, radius }, mock: alerts })

export const getAlert = (alertId) =>
  request('GET', `/alerts/${alertId}`, {
    mock: () => alerts.find((a) => a.alertId === Number(alertId)),
  })
